const { assert } = require('chai');

// The adapter signs, reads and decrypts with its own identity manager. Handling a request must
// leave EcIdentityManager.default, which the rest of the server falls back to, without the
// adapter's key.
describe('Adapter identities: SKOS', function () {
    this.timeout(120000);
    const loopback = process.env.CASS_LOOPBACK || 'http://localhost/api/';
    const ctdlasnContext = 'https://credreg.net/ctdlasn/schema/context/json';
    let repo;

    const adapterPk = (name) => EcPpk.fromPem(keyFor(name)).toPk();
    const assertNotInDefault = (name) => {
        const pem = adapterPk(name).toPem();
        const found = EcIdentityManager.default.ids.filter((i) => i.ppk.toPk().toPem() === pem);
        assert.lengthOf(found, 0, name + ' key is in EcIdentityManager.default');
    };

    before(async function () {
        if (process.env.NODEV != null) this.skip();
        let ready = false;
        global.events.server.ready.subscribe((isReady) => { if (isReady) ready = true; });
        while (!ready) await new Promise((resolve) => setTimeout(resolve, 100));
        repo = new EcRepository();
        await repo.init(loopback);
    });

    const base = 'https://ce.example.org/identities/' + Date.now() + '/';
    const importGraph = async (graph) => {
        const form = new FormData();
        form.append('data', JSON.stringify(graph));
        const res = await fetch(loopback + 'ctdlasn', { method: 'POST', body: form });
        const text = await res.text();
        assert.strictEqual(res.status, 200, text);
        return text;
    };

    // CTDL-ASN imports a concept scheme through the SKOS adapter's importJsonLdGraph.
    it('a concept scheme is owned by the SKOS adapter, without adding its key to the default identity manager', async () => {
        const schemeId = base + 'scheme';
        const conceptId = base + 'concept';
        await importGraph({
            '@context': ctdlasnContext,
            '@id': base + 'graph3',
            '@graph': [
                { '@id': schemeId, '@type': 'skos:ConceptScheme', 'ceasn:name': { 'en-US': 'Identities Scheme' }, 'skos:hasTopConcept': [conceptId] },
                { '@id': conceptId, '@type': 'skos:Concept', 'skos:prefLabel': { 'en-US': 'Identities concept' }, 'skos:inScheme': schemeId, 'skos:topConceptOf': schemeId }
            ]
        });
        const scheme = await EcConceptScheme.get(schemeId, null, null, repo);
        assert.isNotNull(scheme);
        assert.isTrue(scheme.hasOwner(adapterPk('adapter.skos.private')));
        assertNotInDefault('adapter.skos.private');
    });
});
