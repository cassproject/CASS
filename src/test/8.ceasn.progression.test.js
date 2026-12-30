require("cassproject");
const { assert } = require('chai');


// Regression tests for cass-editor#1427: a Progression Model (ConceptScheme
// with subType "Progression") exported through /api/ceasn/<id> must emit
// ceasn:publisher as an array even when only a single publisher is present,
// matching the Competency Framework export behavior.
describe("CEASN Progression Model export", function () {
    this.timeout(60000);

    const loopback = process.env.CASS_LOOPBACK || "http://localhost/api/";
    let repo = new EcRepository();
    let identity = null;
    let scheme = null;
    let levels = [];
    const publisherUrl = "https://credentialengineregistry.org/resources/ce-11111111-2222-3333-4444-555555555555";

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

    it('create progression model with a single publisher', async () => {
        await repo.init(loopback);
        // Sign in with a key of its own: identities left by earlier test files may have no private key
        // (EcPpkFacade, from the SSO tests), and objects they own cannot be changed or deleted afterwards.
        identity = new EcIdentity();
        identity.ppk = EcPpk.generateKey();
        EcIdentityManager.default.addIdentity(identity);
        scheme = new EcConceptScheme();
        scheme.generateId(repo.selectedServer);
        scheme.addOwner(identity.ppk.toPk());
        scheme["dcterms:title"] = {"@language": "en", "@value": "Issue 1427 Progression Model"};
        scheme["dcterms:publisher"] = publisherUrl;
        scheme.subType = "Progression";
        await repo.saveTo(scheme);
        let readBack = await EcRepository.get(scheme.shortId());
        assert(readBack != null, "Progression model saved to CaSS.");
    }).timeout(30000);

    it('exports ceasn:publisher as an array even with a single value (#1427)', async () => {
        let guid = scheme.getGuid();
        let response = await fetch(`${loopback}ceasn/${guid}`);
        assert.equal(response.status, 200, "ceasn export endpoint returned OK");
        let exported = await response.json();
        assert(exported["@graph"] != null && exported["@graph"].length > 0, "export has an @graph");
        let model = exported["@graph"][0];
        assert.equal(model["@type"], "asn:ProgressionModel", "exported node is a progression model");
        assert.isArray(model["ceasn:publisher"], "ceasn:publisher must be an array (cass-editor#1427)");
        assert.equal(model["ceasn:publisher"].length, 1, "single publisher exported as one-element array");
        assert.equal(model["ceasn:publisher"][0], publisherUrl, "publisher value preserved");
    }).timeout(30000);

    // Regression test for cass-editor#1421: skos:notation is typed xsd:string in the CTDL-ASN context, so a
    // notation stored as a value object ({"@value": ...}, with or without "@language") must still export as
    // skos:notation rather than http://www.w3.org/2004/02/skos/core#notation.
    it('exports skos:notation stored as a value object as skos:notation (#1421)', async () => {
        const notations = [{"@value": "TK"}, {"@language": "en", "@value": "TK2"}];
        for (const notation of notations) {
            const level = new EcConcept();
            level.generateId(repo.selectedServer);
            level.addOwner(identity.ppk.toPk());
            level["skos:prefLabel"] = {"@language": "en", "@value": "Level " + notation["@value"]};
            level["skos:notation"] = notation;
            level["skos:topConceptOf"] = scheme.shortId();
            await repo.saveTo(level);
            levels.push(level);
        }
        scheme["skos:hasTopConcept"] = levels.map((level) => level.shortId());
        await repo.saveTo(scheme);

        let response = await fetch(`${loopback}ceasn/${scheme.getGuid()}`);
        assert.equal(response.status, 200, "ceasn export endpoint returned OK");
        let graph = (await response.json())["@graph"];
        let exportedLevels = graph.filter((node) => node["@type"] === "asn:ProgressionLevel");
        assert.equal(exportedLevels.length, notations.length, "every progression level is exported");
        assert.sameMembers(exportedLevels.map((level) => level["skos:notation"]), ["TK", "TK2"], "skos:notation exported as plain strings");
        for (const level of exportedLevels)
            assert(!Object.keys(level).some((k) => k.startsWith("http://www.w3.org/2004/02/skos/core#")), "No uncompacted SKOS IRIs (cass-editor#1421).");
    }).timeout(30000);

    after(async () => {
        for (const level of levels) {
            try {
                await EcRepository._delete(await EcRepository.get(level.shortId()));
            } catch (e) {
                // Leave test data behind rather than fail the suite on cleanup.
            }
        }
        if (scheme != null) {
            try {
                let toDelete = await EcRepository.get(scheme.shortId());
                await EcRepository._delete(toDelete);
            } catch (e) {
                // Leave test data behind rather than fail the suite on cleanup.
            }
        }
        EcIdentityManager.default.ids = EcIdentityManager.default.ids.filter((i) => i !== identity);
    });
});
