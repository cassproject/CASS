let loopback = require('../../shims/cassproject.js');
const { skyrepoGet } = require('../../skyRepo/get');
const { skyrepoSearch } = require('../../skyRepo/search');

// The CASE endpoints take the identifier as a path segment (/CFDocuments/{id}) or as ?id=.
const caseQuery = function () {
    if (this.params.urlRemainder != null && this.params.urlRemainder !== '' && this.params.urlRemainder !== '/')
        return queryParse.call(this);
    return { id: this.params.id };
};
// A value as a quoted term in a search query, with quotes and backslashes in it escaped.
const quoted = function (value) {
    return '"' + String(value).replace(/[\\"]/g, '\\$&') + '"';
};
// The CaSS-to-CASE property names. Callers inside a package pass them in; the endpoints fetch them.
const caseTerms = async function () {
    return JSON.parse(JSON.stringify(await httpGet("https://schema.cassproject.org/0.4/jsonld1.1/cass2caseTerms"), true));
};
const cfError = function (code, codeMajor, severity, description, codeMinor, codeMinorValue) {
    global.auditLogger.report(global.auditLogger.LogCategory.NETWORK, global.auditLogger.Severity.ERROR, 'CaseAdapterError', {
        "imsx_codeMajor": codeMajor,
        "imsx_severity": severity,
        "imsx_description": description,
        "imsx_codeMinor": {
            "imsx_codeMinorField": [
                {
                    "imsx_codeMinorFieldName": codeMinor,
                    "imsx_codeMinorFieldValue": codeMinorValue
                }
            ]
        }
    }, code);
    error(JSON.stringify({
        "imsx_codeMajor": codeMajor,
        "imsx_severity": severity,
        "imsx_description": description,
        "imsx_codeMinor": {
            "imsx_codeMinorField": [
                {
                    "imsx_codeMinorFieldName": codeMinor,
                    "imsx_codeMinorFieldValue": codeMinorValue
                }
            ]
        }
    }), code);
}

const cfGetFramework = async function (f) {
    var query = caseQuery.call(this);
    if (f == null || f === undefined || !EcObject.isObject(f)) {
        if (f == null)
            f = await skyrepoGet.call(this, query);
        if (!f?.["@type"]?.contains("ramework"))
            f = null;
        if (f == null && this.params.id != null)
            f = await loopback.frameworkGet(decodeURIComponent(this.params.id)).catch(() => null);
        if (f == null && query.id != null)
            f = await loopback.frameworkGet(query.id).catch(() => null);
        if (f == null) {
            var result = await loopback.frameworkSearch(global.repo, "@id:" + quoted(query.id)).catch(() => null);
            if (result && result.length > 0) {
                f = new EcFramework();
                f.copyFrom(result[0]);
            }
        }
    }
    if (f == null)
        cfError(404, "failure", "error", "Framework not found.", "uuid", "unknownobject");
    var result = new EcFramework();
    result.copyFrom(f);
    return result;
};
var cfGetContext = function () {
    if (this.cfContext == null)
        this.cfContext = JSON.stringify(httpGet("https://schema.cassproject.org/imscasev1p0_context_v1p0.jsonld"));
    return this.cfContext;
}
const cfGetCompetency = async function (c) {
    var cache = JSON.stringify(c)
    if (this[cache] != null)
        return this[cache];
    this[cache] = null;
    var query = caseQuery.call(this);
    var url = null;
    if (!EcObject.isObject(c)) {
        url = c;
        c = null;
    }
    if (c == null || c === undefined) {
        var competency = null;
        if (competency == null)
            competency = await skyrepoGet.call(this, query);
        if (!competency?.["@type"]?.contains("ompetency"))
            competency = null;
        if (competency == null && url != null)
            competency = await loopback.competencyGet(url).catch(() => null);
        if (competency == null && url != null)
            competency = await loopback.competencyGet(global.repo.selectedServer + "data/" + EcCrypto.md5(url)).catch(() => null);
        if (competency == null) {
            var result = await EcCompetency.search(global.repo, "@id:" + quoted(query.id)).catch(() => null);
            if (result && result.length > 0) {
                competency = new EcCompetency();
                competency.copyFrom(result[0]);
            }
        }
        if (competency == null) {
            cfError(404, "failure", "error", "Competency not found.", "uuid", "unknownobject");
        }
        var c = new EcCompetency();
        c.copyFrom(competency);
    } else {
        // Copy: callers pass shared EcRepository.cache instances, and cfItems mutates the result.
        var copy = new EcCompetency();
        copy.copyFrom(c);
        c = copy;
    }
    this[cache] = c;
    return c;
};
const cfGetAlignment = async function (c) {
    var query = caseQuery.call(this);
    var url = null;
    if (!EcObject.isObject(c)) {
        url = c;
        c = null;
    }
    if (c == null || c === undefined) {
        var competency = null;
        if (competency == null)
            competency = await skyrepoGet.call(this, query);
        if (!competency?.["@type"]?.contains("Relation"))
            competency = null;
        if (competency == null && url != null)
            competency = await loopback.alignmentGet(url).catch(() => null);
        if (competency == null && url != null)
            competency = await loopback.alignmentGet(global.repo.selectedServer + "data/" + EcCrypto.md5(url)).catch(() => null);
        c = null;
        if (competency != null) {
            try {
                c = new EcAlignment();
                c.copyFrom(competency);
            } catch (e) {
                // Not a relation.
                c = null;
            }
        }
        if (c == null)
            cfError(404, "failure", "error", "Alignment not found.", "uuid", "unknownobject");
    } else {
        // Copy: callers pass shared EcRepository.cache instances, and cfAssociation renames and deletes fields on the result.
        var copy = new EcAlignment();
        copy.copyFrom(c);
        c = copy;
    }
    return c;
};
const cfClean = function (o) {
    o = JSON.parse(JSON.stringify(o));
    for (var key in o) {
        if (key.contains("/"))
            delete o[key];
        if (key.contains("cass:")) {
            delete o[key];
        }
        if (key.contains("case:")) {
            o[key.replace("case:", "")] = o[key];
            delete o[key];
        }
    }

    var ordered = {};
    Object.keys(o).sort().forEach(function (key) { // NOSONAR - Programmatic sort is necessary
        ordered[key] = o[key];
        delete o[key];
    });
    Object.keys(ordered).forEach(function (key) {
        o[key] = ordered[key];
    });
    return o;
}

/*Errors:
    400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
    401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
    403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
    404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
    429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
    500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
const cfDocuments = async function (f, terms) {
    if (terms == null)
        terms = await caseTerms();
    if (f == null && caseQuery.call(this).id == null) {
        var aggResults = [];
        let frameworks = await loopback.frameworkSearch(global.repo, "*", { size: 5000 });
        if (frameworks == null)
            error("Could not reach repository", 500);
        for (const framework of frameworks) {
            var fw = await cfDocuments.call(this, framework, terms);
            if (fw != null)
                aggResults.push(JSON.parse(fw));
        }
        return JSON.stringify({ CFDocuments: aggResults }, null, 2);
    }
    f = await cfGetFramework.call(this, f);
    var name = f.getName();
    if (f.id == null) return null;
    var guid = f.getGuid();
    if (guid.startsWith("ce-"))
        guid = guid.substring(3);
    if (f["schema:identifier"] == null)
        f["schema:identifier"] = guid;
    for (let each in f) {
        if (terms[each]) {
            f[terms[each]] = f[each];
            delete f[each];
        }
        if (each === "type" || each === "@type") {
            f[each] = "case:CFDocument";
        }
    }
    let f2 = cfClean(f);
    f2["@context"] = "http://purl.imsglobal.org/spec/case/v1p0/context/imscasev1p0_context_v1p0.jsonld"; // NOSONAR -- the context IRI the CASE 1.0 specification defines
    f2.subjectURI = [];
    if (f2.subject != null && !EcArray.isArray(f2.subject)) f2.subject = [f2.subject];
    f2.uri = global.repo.selectedServer + "ims/case/v1p0/CFDocuments/" + guid;
    f2.CFPackageURI = {
        title: name,
        identifier: guid,
        uri: global.repo.selectedServer + "ims/case/v1p0/CFPackages/" + guid
    };
    return JSON.stringify(f2, null, 2);
}
/*Errors:
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
const cfAssociations = async function () {
    return await cfAssociation.call(this);
}
/*Errors:
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
const cfAssociationGroupings = async function () {
    error("Not yet implemented.", 501)
}
/*Errors:
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
const cfConcepts = async function () {
    error("Not yet implemented.", 501)
}
/*
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
const cfItems = async function (f, fw, terms) {
    if (terms == null)
        terms = await caseTerms();
    f = await cfGetCompetency.call(this, f);
    var shortId = f.shortId();
    var guid = f.getGuid();
    if (guid.startsWith("ce-"))
        guid = guid.substring(3);
    if (f["schema:identifier"] == null)
        f["schema:identifier"] = guid;
    if (f.toJson != null)
        f = f.toJson();
    try {
        f = JSON.parse(f);
    } catch (e) {
        global.auditLogger.report(global.auditLogger.LogCategory.ADAPTER, global.auditLogger.Severity.ERROR, "CaseCfItemsParseError", e);
    }
    for (let each in f) {
        if (terms[each]) {
            f[terms[each]] = f[each];
            delete f[each];
        }
        if (each === "type" || each === "@type") {
            f[each] = "case:CFItem";
        }
    }
    let f2 = cfClean(f);
    f2["@context"] = "http://purl.imsglobal.org/spec/case/v1p0/context/imscasev1p0_context_v1p0.jsonld"; // NOSONAR -- the context IRI the CASE 1.0 specification defines
    if (f2.subject != null && !EcArray.isArray(f2.subject)) f2.subject = [f2.subject];
    if (f2.title != null)
        f2.fullStatement = f2.title;
    delete f2.title;
    if (f2.description != null)
        f2.notes = f2.description;
    delete f2.description;
    if (f2.CFItemType == null) {
        f2.CFItemType = null;
        f2.CFItemTypeURI = null;
    }
    f2.uri = global.repo.selectedServer + "ims/case/v1p0/CFItems/" + guid;
    f2.CFDocumentURI = {};
    if (fw == null) {
        var parent = await skyrepoSearch.call(this, [f2.uri, shortId, guid, EcCrypto.md5(f2.uri)].map((x) => "competency:" + quoted(x)).join(" OR "));
        if (parent.length == 0)
            cfError(404, "failure", "error", "Could not find CFDocument for this CFItem.", "sourcedId", "unknownobject");
        const t = parent[0];
        parent[0] = new EcFramework();
        parent[0].copyFrom(t);
    }
    else
        parent = [fw];
    f2.CFDocumentURI.uri = JSON.parse(await cfDocuments.call(this, parent[0], terms)).uri;
    f2.CFDocumentURI.title = parent[0].name;
    f2.CFDocumentURI.identifier = JSON.parse(await cfDocuments.call(this, parent[0], terms)).identifier;
    f2 = cfClean(f2);
    return JSON.stringify(f2, null, 2);
}
/*
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
const cfAssociation = async function (f, fw, terms) {
    if (terms == null)
        terms = await caseTerms();
    f = await cfGetAlignment.call(this, f);
    var timestamp = f.getTimestamp();
    var guid = f.getGuid();
    var shortId = f.shortId();
    for (let each in f) {
        if (terms[each]) {
            f[terms[each]] = f[each];
            delete f[each];
        }
        if (each === "type" || each === "@type") {
            f[each] = "case:CFAssociation";
        }
    }
    let f2 = f;
    f2.uri = global.repo.selectedServer + "ims/case/v1p0/CFAssociations/" + guid;
    if (fw == null) {
        var parent = await skyrepoSearch.call(this, [f2.uri, shortId, guid, EcCrypto.md5(f2.uri)].map((x) => "relation:" + quoted(x)).join(" OR "));
        if (parent.length == 0)
            cfError(404, "failure", "error", "Could not find CFDocument for this CFAssociation.", "sourcedId", "unknownobject");
        const t = parent[0];
        fw = new EcFramework();
        fw.copyFrom(t);
        parent[0] = fw;
    }
    else
        parent = [fw];
    f2["@context"] = "http://purl.imsglobal.org/spec/case/v1p0/context/imscasev1p0_context_v1p0.jsonld"; // NOSONAR -- the context IRI the CASE 1.0 specification defines
    f2.associationType = { "isEquivalentTo": "exactMatchOf", "narrows": "isChildOf" }[f2["case:relationType"]];
    delete f2["case:relationType"];
    if (f2["case:destinationNodeURI"] == null) return null;
    if (f2["case:originNodeURI"] == null) return null;
    if (f2["case:destinationNodeURI"] == fw.id)
        return null;
    var destNode = await cfGetCompetency.call(this, f2["case:destinationNodeURI"]);
    var sourceNode = await cfGetCompetency.call(this, f2["case:originNodeURI"]);
    if (destNode == null) return null;
    if (sourceNode == null) return null;
    delete f2["case:destinationNodeURI"];
    delete f2["case:originNodeURI"];
    f2.destinationNodeURI = {};
    f2.destinationNodeURI.title = destNode.name;
    f2.destinationNodeURI.uri = JSON.parse(await cfItems.call(this, destNode, fw, terms)).uri;
    f2.destinationNodeURI.identifier = JSON.parse(await cfItems.call(this, destNode, fw, terms)).identifier;
    f2.originNodeURI = {};
    f2.originNodeURI.title = sourceNode.name;
    f2.originNodeURI.uri = JSON.parse(await cfItems.call(this, sourceNode, fw, terms)).uri;
    f2.originNodeURI.identifier = JSON.parse(await cfItems.call(this, sourceNode, fw, terms)).identifier;
    f2.CFDocumentURI = {};
    f2.CFDocumentURI.uri = JSON.parse(await cfDocuments.call(this, parent[0], terms)).uri;
    f2.CFDocumentURI.title = parent[0].name;
    f2.CFDocumentURI.identifier = JSON.parse(await cfDocuments.call(this, parent[0], terms)).identifier;
    f2.lastChangeDateTime = new Date(timestamp).toISOString();
    f2.identifier = guid;
    f2 = cfClean(f2);
    return JSON.stringify(f2, null, 2);
}
/*
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
// The associations of one CFItem, where it is the origin or the destination, as a CFAssociationSet.
const cfItemAssociationSet = async function () {
    const terms = await caseTerms();
    const competency = await cfGetCompetency.call(this, null);
    const item = JSON.parse(await cfItems.call(this, competency, null, terms));
    delete item["@context"];
    const ids = [competency.shortId(), competency.id];
    const relations = await skyrepoSearch.call(this, "@type:Relation AND (" + ids.flatMap((x) => ["source:" + quoted(x), "target:" + quoted(x)]).join(" OR ") + ")");
    const associations = [];
    for (const relation of relations || []) {
        let a = null;
        try {
            a = JSON.parse(await cfAssociation.call(this, relation, null, terms));
        } catch (e) {
            // In no document, or not a relation CASE can express.
            a = null;
        }
        if (a != null) {
            delete a["@context"];
            associations.push(a);
        }
    }
    return JSON.stringify({
        "@context": "http://purl.imsglobal.org/spec/case/v1p0/context/imscasev1p0_context_v1p0.jsonld", // NOSONAR -- the context IRI the CASE 1.0 specification defines
        CFItem: item,
        CFAssociations: associations
    }, null, 2);
};
const cfItemTypes = async function () {
    error("Not yet implemented.", 501)
}
/*
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
const cfLicenses = async function () {
    error("Not yet implemented.", 501)
}
/*
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
var repo;
const cfPackages = async function (f) {
    if (repo == null)
        repo = new EcRepository();
    repo.selectedServer = global.repo.selectedServer;

    EcRepository.clearCache();
    var result = {};
    f = await cfGetFramework.call(this, f);
    var toPrecache = [];
    if (f.competency) {
        toPrecache = toPrecache.concat(f.competency);
    }
    if (f.relation) {
        toPrecache = toPrecache.concat(f.relation);
    }
    repo.precache(toPrecache, function (results) { });
    const terms = JSON.parse(JSON.stringify((await httpGet("https://schema.cassproject.org/0.4/jsonld1.1/cass2caseTerms")), true));

    result["@context"] = "http://purl.imsglobal.org/spec/case/v1p0/context/imscasev1p0_context_v1p0.jsonld"; // NOSONAR -- the context IRI the CASE 1.0 specification defines
    result.CFDocument = JSON.parse(await cfDocuments.call(this, f, terms));
    delete result.CFDocument["@context"];
    result.CFItems = [];
    if (f.competency != null)
        for (const competencyId of f.competency) {
            var c = await loopback.competencyGet(competencyId);
            if (c != null)
                c = JSON.parse(await cfItems.call(this, c, f, terms));
            if (c != null) {
                delete c["@context"];
                result.CFItems.push(c);
            }
        }
    result.CFAssociations = [];
    if (f.relation != null)
        for (const relationId of f.relation) {
            var a = await loopback.alignmentGet(relationId);
            if (a != null)
                a = JSON.parse(await cfAssociation.call(this, a, f, terms));
            if (a != null) {
                delete a["@context"];
                result.CFAssociations.push(a);
            }
        }
    result.CFDefinitions = { CFConcepts: [], CFSubject: [], CFLicenses: [], CFItemTypes: [], CFAssociationGroupings: [] };
    delete result["@context"];
    return JSON.stringify(result, null, 2);
}
/*
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
const cfRubrics = async function () {
    error("Not yet implemented.", 501)
}
/*
400 - An invalid selection field was supplied and data filtering on the selection criteria was not possible i.e. 'invalid_selection_field'. This is accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
401 - The request was not correctly authorised i.e. 'unauthorisedrequest'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
403 - This is used to indicate that the server can be reached and process the request but refuses to take any further action i.e. 'forbidden'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
404 - Either the supplied identifier is unknown in the Service Provider and so the object could not be changed or an invalid UUID has been supplied. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The statement 'Unknown Object' of 'Invalid UUID' should also be presented. The payload structure is defined by the structure imsx_StatusInfo.Type.
429 - The server is receiving too many requests i.e. 'server_busy'. Retry at a later time. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
500 - This code should be used only if there is catastrophic error and there is not a more appropriate code i.e. 'internal_server_error'. This would be accompanied by the 'codeMajor/severity' values of 'failure/error'. The payload structure is defined by the structure imsx_StatusInfo.Type.
*/
const cfSubjects = async function () {
    error("Not yet implemented.", 501)
}

if (!global.disabledAdapters['case']) {
    /**
     * @openapi
     * /api/ims/case/v1p0/CFDocuments:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get CF Documents
     *     description: |
     *       Returns all Competency Framework documents, or a single document
     *       when an ID is provided in the URL path. Conforms to IMS CASE v1p0
     *       `CFDocumentSet` / `CFDocument` response shapes.
     *     parameters:
     *       - in: query
     *         name: id
     *         schema:
     *           type: string
     *         description: Optional CF Document identifier to retrieve a single document.
     *     responses:
     *       200:
     *         description: CFDocumentSet or a single CFDocument JSON.
     *         content:
     *           application/json:
     *             schema:
     *               type: object
     */
    bindWebService("/ims/case/v1p0/CFDocuments", cfDocuments);
    bindWebService("/ims/case/v1p0/CFDocuments/*", cfDocuments);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFAssociations:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get a CF Association by ID
     *     description: |
     *       Retrieves a single CFAssociation by its identifier, converted from
     *       a CaSS relation. Conforms to IMS CASE v1p0 response shape.
     *     parameters:
     *       - in: query
     *         name: id
     *         required: true
     *         schema:
     *           type: string
     *         description: CFAssociation identifier (GUID).
     *     responses:
     *       200:
     *         description: CFAssociation JSON.
     *         content:
     *           application/json:
     *             schema:
     *               type: object
     */
    bindWebService("/ims/case/v1p0/CFAssociations", cfAssociations);
    bindWebService("/ims/case/v1p0/CFAssociations/*", cfAssociations);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFAssociationGroupings:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get CF Association Groupings (not implemented)
     *     description: This endpoint is not yet implemented and returns 501.
     *     responses:
     *       501:
     *         description: Not Yet Implemented.
     */
    bindWebService("/ims/case/v1p0/CFAssociationGroupings", cfAssociationGroupings);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFConcepts:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get CF Concepts (not implemented)
     *     description: This endpoint is not yet implemented and returns 501.
     *     responses:
     *       501:
     *         description: Not Yet Implemented.
     */
    bindWebService("/ims/case/v1p0/CFConcepts", cfConcepts);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFItems:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get a CF Item by ID
     *     description: |
     *       Retrieves a single CFItem by its identifier, converted from a
     *       CaSS competency.
     *     parameters:
     *       - in: query
     *         name: id
     *         required: true
     *         schema:
     *           type: string
     *         description: CFItem identifier (GUID).
     *     responses:
     *       200:
     *         description: CFItem JSON.
     *         content:
     *           application/json:
     *             schema:
     *               type: object
     */
    bindWebService("/ims/case/v1p0/CFItems", cfItems);
    bindWebService("/ims/case/v1p0/CFItems/*", cfItems);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFItemAssociations:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get CF Associations for a CF Item
     *     description: |
     *       Retrieves all CFAssociations where the given item is either the
     *       origin or destination. Returns a CFAssociationSet.
     *     parameters:
     *       - in: query
     *         name: id
     *         required: true
     *         schema:
     *           type: string
     *         description: CFItem identifier whose associations to retrieve.
     *     responses:
     *       200:
     *         description: A CFAssociationSet, with the CFItem and its CFAssociations.
     *         content:
     *           application/json:
     *             schema:
     *               type: object
     *       404:
     *         description: The item is unknown, or is in no CFDocument.
     */
    bindWebService("/ims/case/v1p0/CFItemAssociations", cfItemAssociationSet);
    bindWebService("/ims/case/v1p0/CFItemAssociations/*", cfItemAssociationSet);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFItemTypes:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get CF Item Types (not implemented)
     *     description: This endpoint is not yet implemented and returns 501.
     *     responses:
     *       501:
     *         description: Not Yet Implemented.
     */
    bindWebService("/ims/case/v1p0/CFItemTypes", cfItemTypes);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFLicenses:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get CF Licenses (not implemented)
     *     description: This endpoint is not yet implemented and returns 501.
     *     responses:
     *       501:
     *         description: Not Yet Implemented.
     */
    bindWebService("/ims/case/v1p0/CFLicenses", cfLicenses);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFPackages/{id}:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get a full CF Package
     *     description: |
     *       Retrieves a full CFPackage for a framework, including the
     *       CFDocument, all CFItems, and all CFAssociations.
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema:
     *           type: string
     *         description: Framework identifier (GUID or full URL).
     *     responses:
     *       200:
     *         description: CFPackage JSON containing CFDocument, CFItems, and CFAssociations.
     *         content:
     *           application/json:
     *             schema:
     *               type: object
     *       404:
     *         description: Framework not found.
     */
    bindWebService("/ims/case/v1p0/CFPackages/*", cfPackages);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFRubrics:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get CF Rubrics (not implemented)
     *     description: This endpoint is not yet implemented and returns 501.
     *     responses:
     *       501:
     *         description: Not Yet Implemented.
     */
    bindWebService("/ims/case/v1p0/CFRubrics", cfRubrics);

    /**
     * @openapi
     * /api/ims/case/v1p0/CFSubjects:
     *   get:
     *     x-mcp-ignore: true
     *     tags:
     *       - IMS CASE v1p0
     *     summary: Get CF Subjects (not implemented)
     *     description: This endpoint is not yet implemented and returns 501.
     *     responses:
     *       501:
     *         description: Not Yet Implemented.
     */
    bindWebService("/ims/case/v1p0/CFSubjects", cfSubjects);
}
