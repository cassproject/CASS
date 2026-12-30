const EcRepository = require("cassproject/src/org/cassproject/ebac/repository/EcRepository");
const { assert } = require('chai');

let hrtime = function () {
    try {
        return [Math.round(performance.now() / 1000), performance.now() * 1000];
    } catch (e) {
        // Eat quietly.
    }
    return process.hrtime();
};


describe("CEASN Adapter", function () {
    this.timeout(30000);

    before(async function () {
        if (process.env.NODEV != null) return;
        let ready = false;
        global.events.server.ready.subscribe(function (isReady) {
            if (!isReady) {
                console.log('Server not ready. Skipping tests.');
                return;
            }
            ready = true;
        });
        while (!ready) { await new Promise((resolve) => setTimeout(resolve, 100)); }
    });
    before(async () => {
        // Import the O*NET framework the conversion test reads, unless an earlier run left it behind.
        const loopback = process.env.CASS_LOOPBACK || "http://localhost/api/";
        const existing = await fetch(`${loopback}data/70d27b782c062d1280b240890141dcf6`);
        if (!existing.ok) {
            let onet = await (await fetch("https://www.onetcenter.org/ctdlasn/graph/ce-07c25f74-9119-11e8-b852-782bcb5df6ac")).json();
            const formData = new FormData();
            formData.append('data', JSON.stringify(onet));
            await fetch(`${loopback}ctdlasn`, { method: 'POST', body: formData });
        }
    });

    it('conversion to CEASN', async () => {
        const res = await fetch(`${process.env.CASS_LOOPBACK || "http://localhost/api/"}ceasn/70d27b782c062d1280b240890141dcf6`);
        assert.strictEqual(res.status, 200);
        assert.isArray((await res.json())['@graph']);
    }).timeout(30000);

    it('conversion from CEASN', async () => {
        let repo = new EcRepository();
        repo.selectedServer = process.env.CASS_LOOPBACK || "http://localhost/api/";
        let onet = await (await fetch("https://www.onetcenter.org/ctdlasn/graph/ce-07c264d7-9119-11e8-b852-782bcb5df6ac")).json();
        const formData = new FormData();
        formData.append('data', JSON.stringify(onet));
        await fetch(`${process.env.CASS_LOOPBACK || "http://localhost/api/"}ctdlasn`, { method: 'POST', body: formData });
        let framework = await EcRepository.get("https://www.onetcenter.org/ctdlasn/resources/ce-07c264d7-9119-11e8-b852-782bcb5df6ac");
        assert(framework != null, "Framework saved to CaSS.");
    }).timeout(30000);

    it('repeated conversion to CEASN is stable', async () => {
        const frameworkId = "https://www.onetcenter.org/ctdlasn/resources/ce-07c264d7-9119-11e8-b852-782bcb5df6ac";
        const guid = require("crypto").createHash("md5").update(frameworkId).digest("hex");
        const exportCeasn = async () => {
            const response = await fetch(`${process.env.CASS_LOOPBACK || "http://localhost/api/"}ctdlasn/${guid}`);
            assert.equal(response.status, 200, "CEASN export succeeds.");
            return await response.text();
        };
        const first = await exportCeasn();
        const graph = JSON.parse(first)["@graph"];
        assert(graph.some((node) => node["@id"] === frameworkId && node["@type"] === "ceasn:CompetencyFramework"), "Export contains the framework.");
        assert.equal(await exportCeasn(), first, "Repeated exports are identical.");
    }).timeout(60000);

    it('conversion from CEASN (Technology Skills)', async () => {
        let repo = new EcRepository();
        repo.selectedServer = process.env.CASS_LOOPBACK || "http://localhost/api/";
        let onet = await (await fetch("https://www.onetcenter.org/ctdlasn/graph/ce-9fab4187-d8e7-11e9-8250-782bcb5df6ac")).json();
        const formData = new FormData();
        formData.append('data', JSON.stringify(onet));
        await fetch(`${process.env.CASS_LOOPBACK || "http://localhost/api/"}ctdlasn`, { method: 'POST', body: formData });
        let framework = await EcRepository.get("https://www.onetcenter.org/ctdlasn/resources/ce-9fab4187-d8e7-11e9-8250-782bcb5df6ac");
        assert(framework != null, "Framework saved to CaSS.");
    }).timeout(300000);

    it('exports CTDL properties whose values are URLs (ceterms:recognizedForIndustry)', async () => {
        const server = process.env.CASS_LOOPBACK || "http://localhost/api/";
        const repo = new EcRepository();
        repo.selectedServer = server;
        const framework = new EcFramework();
        framework.generateId(server);
        framework.setName("Recognized for industry");
        const competency = new EcCompetency();
        competency.generateId(server);
        competency.setName("Recognized competency");
        framework.addCompetency(competency.shortId());
        // As the editor saves them: compact IRIs with plain string values.
        framework["ceterms:recognizedForIndustry"] = "https://www.naics.com/naics-code-description/?code=54";
        competency["ceterms:recognizedForIndustry"] = ["https://www.naics.com/naics-code-description/?code=5415", "https://www.naics.com/naics-code-description/?code=5416"];
        await repo.multiput([competency, framework]);

        const guid = framework.getGuid();
        const response = await fetch(`${server}ceasn/${guid}`);
        assert.equal(response.status, 200, "CEASN export succeeds.");
        const graph = JSON.parse(await response.text())["@graph"];
        const exportedFramework = graph.find((node) => node["@type"] === "ceasn:CompetencyFramework");
        const exportedCompetency = graph.find((node) => node["@type"] === "ceasn:Competency");
        assert.deepEqual([].concat(exportedFramework["ceterms:recognizedForIndustry"]), ["https://www.naics.com/naics-code-description/?code=54"]);
        assert.deepEqual([].concat(exportedCompetency["ceterms:recognizedForIndustry"]).sort(), [
            "https://www.naics.com/naics-code-description/?code=5415",
            "https://www.naics.com/naics-code-description/?code=5416"
        ]);
        assert(!Object.keys(exportedCompetency).some((k) => k.startsWith("https://purl.org/ctdl")), "No uncompacted CTDL IRIs.");
    }).timeout(60000);

    it('exports skos:notation stored as a value object on concepts (cass-editor#1421)', async () => {
        const server = process.env.CASS_LOOPBACK || "http://localhost/api/";
        const repo = new EcRepository();
        repo.selectedServer = server;
        const scheme = new EcConceptScheme();
        scheme.generateId(server);
        scheme["dcterms:title"] = { "@language": "en", "@value": "Notation value objects" };
        const concepts = [{ "@value": "A1" }, { "@language": "en", "@value": "A2" }].map((notation) => {
            const concept = new EcConcept();
            concept.generateId(server);
            concept["skos:prefLabel"] = { "@language": "en", "@value": "Concept " + notation["@value"] };
            concept["skos:notation"] = notation;
            concept["skos:topConceptOf"] = scheme.shortId();
            return concept;
        });
        scheme["skos:hasTopConcept"] = concepts.map((concept) => concept.shortId());
        await repo.multiput([...concepts, scheme]);
        try {
            const response = await fetch(`${server}ceasn/${scheme.getGuid()}`);
            assert.equal(response.status, 200, "CEASN export succeeds.");
            const graph = JSON.parse(await response.text())["@graph"];
            const exportedConcepts = graph.filter((node) => node["@type"] === "skos:Concept");
            assert.equal(exportedConcepts.length, concepts.length, "Every concept is exported.");
            assert.sameMembers(exportedConcepts.map((concept) => concept["skos:notation"]), ["A1", "A2"]);
            for (const concept of exportedConcepts)
                assert(!Object.keys(concept).some((k) => k.startsWith("http://www.w3.org/2004/02/skos/core#")), "No uncompacted SKOS IRIs.");
        } finally {
            for (const each of [...concepts, scheme])
                try {
                    await EcRepository._delete(await EcRepository.get(each.shortId()));
                } catch (e) {
                    // Leave test data behind rather than fail the suite on cleanup.
                }
        }
    }).timeout(60000);

    // it('Reimport after delete', async () => {
    //     let repo = new EcRepository();
    //     repo.selectedServer = "http://localhost/api/";
    //     // identity needed to delete
    //     var ceasnIdentity = new EcIdentity();
    //     let key = (fs.readFileSync("etc/adapter.ceasn.private.pem")) + "";
    //     ceasnIdentity.ppk = EcPpk.fromPem(key);
    //     ceasnIdentity.displayName = "CEASN Server Identity";
    //     EcIdentityManager.default.addIdentity(ceasnIdentity);

    //     let id = "https://www.onetcenter.org/ctdlasn/resources/ce-07c264d7-9119-11e8-b852-782bcb5df6ac"
    //     let hashId = EcCrypto.md5(id);
    //     var microSearchUrl = "http://localhost:9200/_search?version&q=@id:\"" + id + "\" OR @id:\"" + hashId + "\"";
    //     let microSearch = (await axios.get(microSearchUrl)).data;
    //     let version = null;
    //     let version2 = null;
    //     for (let each of microSearch.hits.hits) {
    //         if (each["_id"] === hashId) {
    //             version = each["_source"]["@version"];
    //             break;
    //         }
    //     }
    //     await repo.deleteRegistered(await EcRepository.get(id));
    //     let onet = (await axios.get("https://www.onetcenter.org/ctdlasn/graph/ce-07c264d7-9119-11e8-b852-782bcb5df6ac",{httpsAgent: new require("https").Agent({ rejectUnauthorized: false })})).data;
    //     const formData = new FormData();
    //     formData.append('data',JSON.stringify(onet));
    //     await axios.post("http://localhost/api/ctdlasn",formData,{headers:formData.getHeaders()});
    //     microSearch = (await axios.get(microSearchUrl)).data;
    //     for (let each of microSearch.hits.hits) {
    //         if (each["_id"] === hashId) {
    //             version2 = each["_source"]["@version"];
    //             break;
    //         }
    //     }
    //     assert(version < version2, 'Version was incremented after delete and reimport.');
    // }).timeout(30000);
});