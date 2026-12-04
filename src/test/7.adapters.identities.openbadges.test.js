const { assert } = require('chai');

// The adapter signs, reads and decrypts with its own identity manager. Handling a request must
// leave EcIdentityManager.default, which the rest of the server falls back to, without the
// adapter's key.
describe('Adapter identities: OpenBadges', function () {
    this.timeout(120000);
    const loopback = process.env.CASS_LOOPBACK || 'http://localhost/api/';
    let repo;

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
    });

    it('describes an issuer whose profile only the adapter can read, without adding its key to the default identity manager', async () => {
        const issuer = privateIdentity('Encrypted issuer');
        const fingerprint = issuer.identity.ppk.toPk().fingerprint();
        const person = new EcPerson();
        person.assignId(repo.selectedServer, fingerprint);
        person.addOwner(issuer.identity.ppk.toPk());
        person.addReader(adapterPk('adapter.openbadges.private'));
        person.name = 'Encrypted Issuer';
        person.email = 'encrypted.issuer@example.com';
        const encrypted = await EcEncryptedValue.toEncryptedValue(person, false);
        await repo.saveTo(encrypted, null, null, issuer.im);

        const res = await fetch(loopback + 'badge/profile/' + fingerprint, { headers: { Accept: 'application/json' } });
        const text = await res.text();
        assert.strictEqual(res.status, 200, text);
        const profile = JSON.parse(text);
        assert.strictEqual(profile.name, 'Encrypted Issuer');
        assert.strictEqual(profile.email, 'encrypted.issuer@example.com');
        assertNotInDefault('adapter.openbadges.private');
    });
});
