const { assert } = require('chai');

// The adapter signs, reads and decrypts with its own identity manager. Handling a request must
// leave EcIdentityManager.default, which the rest of the server falls back to, without the
// adapter's key.
describe('Adapter identities: CTDL-ASN import', function () {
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

    it('a framework is owned by the adapter, without adding its key to the default identity manager', async () => {
        const fwId = base + 'framework';
        const compId = base + 'competency';
        await importGraph({
            '@context': ctdlasnContext,
            '@id': base + 'graph',
            '@graph': [
                { '@id': fwId, '@type': 'ceasn:CompetencyFramework', 'ceasn:name': { 'en-US': 'Identities Framework' }, 'ceasn:hasTopChild': [compId] },
                { '@id': compId, '@type': 'ceasn:Competency', 'ceasn:competencyText': { 'en-US': 'Identities competency' }, 'ceasn:isPartOf': fwId, 'ceasn:isTopChildOf': fwId }
            ]
        });
        const f = await EcFramework.get(fwId, null, null, repo);
        assert.isNotNull(f);
        assert.isTrue(f.hasOwner(adapterPk('adapter.ceasn.private')));
        assertNotInDefault('adapter.ceasn.private');
    });

    it('a collection is owned by the adapter, without adding its key to the default identity manager', async () => {
        const collId = base + 'collection';
        const memberId = base + 'member';
        await importGraph({
            '@context': ctdlasnContext,
            '@id': base + 'graph2',
            '@graph': [
                { '@id': collId, '@type': 'ceterms:Collection', 'ceterms:name': { 'en-US': 'Identities Collection' }, 'ceterms:hasMember': [memberId] },
                { '@id': memberId, '@type': 'ceasn:Competency', 'ceasn:competencyText': { 'en-US': 'Identities member' } }
            ]
        });
        const f = await EcFramework.get(collId, null, null, repo);
        assert.isNotNull(f);
        assert.isTrue(f.hasOwner(adapterPk('adapter.ceasn.private')));
        assertNotInDefault('adapter.ceasn.private');
    });
});
