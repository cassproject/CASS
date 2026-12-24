const { assert } = require('chai');

// The adapters' contexts and term maps come from schema.cassproject.org, with bundled copies for
// servers that cannot reach it.
describe('Adapter context documents', function () {
    const modulePath = require.resolve('../main/server/shims/util/contextDocuments');
    const base = 'https://schema.cassproject.org/0.4/jsonld1.1/';
    let realFetch;
    let realLoader;
    let realModule;
    let getContextDocument;

    before(function () {
        if (process.env.NODEV != null) this.skip();
        realFetch = global.fetch;
        realLoader = jsonld.documentLoader;
        realModule = require.cache[modulePath];
    });
    beforeEach(() => {
        // Loaded again for each test, so that nothing is cached yet.
        delete require.cache[modulePath];
        ({ getContextDocument } = require(modulePath));
    });
    afterEach(() => {
        global.fetch = realFetch;
        jsonld.documentLoader = realLoader;
        if (realModule === undefined) delete require.cache[modulePath];
        else require.cache[modulePath] = realModule;
    });
    const unreachable = async () => { throw new TypeError('fetch failed'); };

    for (const name of ['cass2caseTerms', 'case2cassTerms', 'cass2asnTerms', 'ceasn2cassConceptsTerms', 'cass2ceasnTerms']) {
        it(`${name} is a map of names when the site cannot be reached`, async () => {
            global.fetch = unreachable;
            const terms = await getContextDocument(base + name);
            assert.isNotEmpty(terms);
            for (const term in terms) assert.isString(terms[term], term);
        });
    }

    for (const name of ['cass2asn.json', 'ceasn2cassConcepts.json']) {
        it(`JSON-LD processing finds ${name} when the site cannot be reached`, async () => {
            global.fetch = unreachable;
            const { document } = await jsonld.documentLoader(base + name, {});
            assert.isObject(document['@context']);
        });
    }

    it('uses the copy on the site when it can be reached, and fetches it once', async () => {
        let fetches = 0;
        global.fetch = async () => { fetches++; return new Response('{"name":"fromTheSite"}'); };
        assert.deepStrictEqual(await getContextDocument(base + 'cass2caseTerms'), { name: 'fromTheSite' });
        await getContextDocument(base + 'cass2caseTerms');
        assert.strictEqual(fetches, 1);
    });

    it('changing a returned document does not change what the next caller gets', async () => {
        global.fetch = unreachable;
        const first = await getContextDocument(base + 'cass2caseTerms');
        const expected = JSON.stringify(first);
        first.added = 'x';
        assert.strictEqual(JSON.stringify(await getContextDocument(base + 'cass2caseTerms')), expected);
    });

    it('fails for an unknown document when the site cannot be reached', async () => {
        global.fetch = unreachable;
        const error = await getContextDocument('https://schema.cassproject.org/unknown').then(() => null, (e) => e);
        assert.instanceOf(error, TypeError);
    });
});
