const { assert } = require('chai');
const http = require('http');

// The adapter signs, reads and decrypts with its own identity manager. Handling a request must
// leave EcIdentityManager.default, which the rest of the server falls back to, without the
// adapter's key.
describe('Adapter identities: CASE harvest', function () {
    this.timeout(120000);
    const loopback = process.env.CASS_LOOPBACK || 'http://localhost/api/';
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

    let provider;
    let providerUrl;
    const docId = 'abcdef00-0000-4000-8000-' + Date.now().toString().padStart(12, '0').slice(-12);

    before(async () => {
        const base = () => providerUrl + '/ims/case/v1p0/';
        const document = () => ({
            identifier: docId,
            uri: base() + 'CFDocuments/' + docId,
            title: 'Identities Document',
            creator: 'Identities',
            CFPackageURI: { title: 'Identities Document', identifier: docId, uri: base() + 'CFPackages/' + docId }
        });
        provider = http.createServer((req, res) => {
            let body = null;
            if (req.url === '/ims/case/v1p0/CFDocuments/' + docId) body = document();
            else if (req.url === '/ims/case/v1p0/CFPackages/' + docId) body = { CFDocument: document(), CFItems: [], CFAssociations: [] };
            res.writeHead(body ? 200 : 404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(body || { error: 'not found' }));
        });
        await new Promise((resolve) => provider.listen(0, '127.0.0.1', resolve));
        providerUrl = 'http://127.0.0.1:' + provider.address().port;
    });

    after(() => provider && provider.close());

    it('saves the framework owned by the adapter, without adding its key to the default identity manager', async () => {
        const form = new FormData();
        form.append('signatureSheet', await EcIdentityManager.default.signatureSheet(60000, repo.selectedServer));
        const res = await fetch(loopback + 'ims/case/harvest?caseEndpoint=' + encodeURIComponent(providerUrl + '/') + '&dId=' + docId, { method: 'POST', body: form });
        assert.strictEqual(res.status, 200, await res.text());
        const f = await EcFramework.get(providerUrl + '/ims/case/v1p0/CFDocuments/' + docId, null, null, repo);
        assert.isNotNull(f);
        assert.isTrue(f.hasOwner(adapterPk('adapter.case.private')));
        assertNotInDefault('adapter.case.private');
    });
});
