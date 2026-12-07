const { assert } = require('chai');
require('cassproject');

// An object is stored under its GUID as well as under the id its write used. A write of an object
// with the same type and GUID as a stored one, but with another host in its @id and another owner,
// must not replace the stored object.
describe('Writing an object that shares its GUID with another owner\'s object', function () {
    this.timeout(60000);
    const loopback = process.env.CASS_LOOPBACK || 'http://localhost/api/';

    let repo;
    let ownerA;
    let ownerB;
    let original;

    const identityManager = () => {
        const eim = new EcIdentityManager();
        const identity = new EcIdentity();
        identity.ppk = EcPpk.generateKey();
        identity.displayName = 'Test owner';
        eim.addIdentity(identity);
        return eim;
    };

    // A copy of the original under another host, owned by B, with a newer version.
    const copyUnderOtherHost = (name) => {
        const copy = new EcRemoteLinkedData(original.context, original.type);
        copy.copyFrom(JSON.parse(original.toJson()));
        copy.id = original.shortId().replace(/^https?:\/\/[^/]+\//, 'https://other-cass.example.org/') + '/' + (Date.now() + 60000);
        copy.name = name;
        delete copy.signature;
        copy.owner = [ownerB.ids[0].ppk.toPk().toPem()];
        return copy;
    };

    const stored = async () => {
        const res = await fetch(original.shortId(), { headers: { Accept: 'application/json' } });
        assert.equal(res.status, 200);
        return await res.json();
    };

    before(async function () {
        if (process.env.NODEV != null) this.skip();
        repo = new EcRepository();
        await repo.init(loopback);
        ownerA = identityManager();
        ownerB = identityManager();
        original = new EcRemoteLinkedData('https://schema.org/', 'Thing');
        original.generateId(repo.selectedServer);
        original.name = 'Original';
        original.addOwner(ownerA.ids[0].ppk.toPk());
        await repo.saveTo(original, null, null, ownerA);
        assert.equal((await stored()).name, 'Original');
    });

    it('multiPut does not replace it', async () => {
        try {
            await repo.multiput([copyUnderOtherHost('Copy by multiPut')], null, null, ownerB);
        } catch (e) {
            // Refusing the write is fine; replacing the original is not.
        }
        assert.equal((await stored()).name, 'Original');
    });

    it('put does not replace it', async () => {
        try {
            await repo.saveTo(copyUnderOtherHost('Copy by put'), null, null, ownerB);
        } catch (e) {
            // Refusing the write is fine; replacing the original is not.
        }
        assert.equal((await stored()).name, 'Original');
    });

    it('the owner can still change it with multiPut', async () => {
        const update = new EcRemoteLinkedData(original.context, original.type);
        update.copyFrom(JSON.parse(original.toJson()));
        update.name = 'Changed by owner';
        await repo.multiput([update], null, null, ownerA);
        assert.equal((await stored()).name, 'Changed by owner');
    });
});
