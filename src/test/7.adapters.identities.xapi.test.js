const { assert } = require('chai');

// The adapter signs, reads and decrypts with its own identity manager. Handling a request must
// leave EcIdentityManager.default, which the rest of the server falls back to, without the
// adapter's key.
describe('Adapter identities: xAPI', function () {
    this.timeout(120000);
    const loopback = process.env.CASS_LOOPBACK || 'http://localhost/api/';
    let repo;
    let owner;

    const adapterPk = (name) => EcPpk.fromPem(keyFor(name)).toPk();
    const assertNotInDefault = (name) => {
        const pem = adapterPk(name).toPem();
        const found = EcIdentityManager.default.ids.filter((i) => i.ppk.toPk().toPem() === pem);
        assert.lengthOf(found, 0, name + ' key is in EcIdentityManager.default');
    };
    // An identity kept out of EcIdentityManager.default, so that the server cannot read with it.
    const privateIdentity = (name) => {
        const i = new EcIdentity();
        i.ppk = EcPpk.generateKey();
        i.displayName = name;
        const im = new EcIdentityManager();
        im.addIdentity(i);
        return { identity: i, im };
    };

    before(async function () {
        if (process.env.NODEV != null) this.skip();
        let ready = false;
        global.events.server.ready.subscribe((isReady) => { if (isReady) ready = true; });
        while (!ready) await new Promise((resolve) => setTimeout(resolve, 100));
        repo = new EcRepository();
        await repo.init(loopback);
        owner = new EcIdentity();
        owner.ppk = EcPpk.generateKey();
        owner.displayName = 'Adapter identities owner';
        EcIdentityManager.default.addIdentity(owner);
    });

    it('the adapter key is not in the default identity manager after a statement', async () => {
        const res = await fetch(loopback + 'xapi/statement', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id: EcCrypto.generateUUID(),
                actor: { objectType: 'Agent', mbox: 'mailto:identities-' + Date.now() + '@example.com' },
                verb: { id: 'http://adlnet.gov/expapi/verbs/completed' },
                object: { id: 'https://example.com/activities/identities-' + Date.now(), objectType: 'Activity' },
                result: { success: true },
                timestamp: new Date().toISOString()
            })
        });
        assert.strictEqual(res.status, 200, await res.text());
        assertNotInDefault('xapiAdapter');
    });

    it('getSubjects reads several subjects with the identity manager it is given', async () => {
        const one = privateIdentity('Subject one');
        const two = privateIdentity('Subject two');
        const a = new EcAssertion();
        a.generateId(repo.selectedServer);
        a.addOwner(owner.ppk.toPk());
        await global.setSubjects.call(a, [one.identity.ppk.toPk(), two.identity.ppk.toPk()]);
        const subjects = await global.getSubjects.call(a, one.im);
        assert.sameMembers(subjects.map((pk) => pk.toPem()), [one.identity.ppk.toPk().toPem(), two.identity.ppk.toPk().toPem()]);
    });

    it('getSubjects falls back to the default identity manager', async () => {
        const one = privateIdentity('Subject one');
        const two = privateIdentity('Subject two');
        const a = new EcAssertion();
        a.generateId(repo.selectedServer);
        a.addOwner(owner.ppk.toPk());
        await global.setSubjects.call(a, [one.identity.ppk.toPk(), two.identity.ppk.toPk()]);
        const subjects = await global.getSubjects.call(a);
        assert.lengthOf(subjects, 2);
        assert.isNull(await global.getSubjects.call(a, new EcIdentityManager()), 'no key, no subjects');
    });
});
