// Bundled copies of remote JSON-LD documents, used when the live fetch fails
// (credreg.net refuses server-side clients behind a Cloudflare bot challenge; schema.cassproject.org can be down).
const bundledContexts = {
    "https://credreg.net/ctdlasn/schema/context/json": require('../../cartridge/adapter/contexts/credreg.net/ctdlasn.context.json'),
    "https://credreg.net/ctdl/schema/context/json": require('../../cartridge/adapter/contexts/credreg.net/ctdl.context.json'),
    "https://schema.cassproject.org/0.4": require('../../cartridge/adapter/contexts/schema.cassproject.org/0.4/context.json'),
    "https://schema.cassproject.org/0.4/": require('../../cartridge/adapter/contexts/schema.cassproject.org/0.4/context.json'),
    "https://schema.cassproject.org/0.4/skos": require('../../cartridge/adapter/contexts/schema.cassproject.org/0.4/skos/context.json'),
    "https://schema.cassproject.org/0.4/skos/": require('../../cartridge/adapter/contexts/schema.cassproject.org/0.4/skos/context.json')
};
for (const name of ["case2cassTerms", "cass2asn.json", "cass2asnTerms", "cass2caseTerms", "cass2ceasn.json", "cass2ceasnConcepts.json", "cass2ceasnConceptsTerms", "cass2ceasnProgressions.json", "cass2ceasnProgressionsTerms", "cass2ceasnTerms", "cass2ceasncollection.json", "cass2ceasncollectionTerms", "ceasn2cass.json", "ceasn2cassConcepts.json", "ceasn2cassConceptsTerms", "ceasn2cassTerms"])
    bundledContexts["https://schema.cassproject.org/0.4/jsonld1.1/" + name] = require('../../cartridge/adapter/contexts/schema.cassproject.org/0.4/jsonld1.1/' + name.replace(/\.json$/, "") + '.json');
const contextCacheTtl = 24 * 60 * 60 * 1000;
const contextCache = {};

async function fetchContextDocument(url) {
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
        if (!response.ok)
            throw new Error("HTTP " + response.status);
        const doc = JSON.parse(await response.text());
        if (doc == null || typeof doc !== "object")
            throw new Error("Not a JSON object");
        return doc;
    } catch (err) {
        global.auditLogger.report(global.auditLogger.LogCategory.NETWORK, global.auditLogger.Severity.ERROR, "ContextFetch", url, err.message || err);
        if (bundledContexts[url] != null)
            return bundledContexts[url];
        throw err;
    }
}

// Fetches a JSON-LD context or terms document once per TTL, falling back to a bundled copy when available.
async function getContextDocument(url) {
    let entry = contextCache[url];
    if (entry == null || Date.now() - entry.time > contextCacheTtl) {
        entry = contextCache[url] = { time: Date.now(), promise: fetchContextDocument(url) };
        entry.promise.catch(() => delete contextCache[url]);
    }
    return JSON.parse(JSON.stringify(await entry.promise));
}

// Resolve known contexts through the cache so jsonld expansion and compaction keep working when the hosts are unreachable.
const nodeDocumentLoader = jsonld.documentLoaders.node();
jsonld.documentLoader = async (url, options) => {
    if (bundledContexts[url] != null)
        return { contextUrl: null, document: await getContextDocument(url), documentUrl: url };
    return await nodeDocumentLoader(url, options);
};

module.exports = { getContextDocument };
