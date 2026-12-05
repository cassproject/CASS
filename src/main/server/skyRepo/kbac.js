/* -
 * --BEGIN_LICENSE--
 * Competency and Skills System
 * -----
 * Copyright (C) 2015 - 2026 Eduworks Corporation and other contributing parties.
 * -----
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 * --END_LICENSE--
 */
const { skyrepoGetInternal } = require('./get');
const { skyrepoManyGetInternal, skyrepoManyGetPermanent } = require('./multiget');
const { objectIds } = require('./common');
const objectNotFoundError = 'Object not found or you did not supply sufficient permissions to access the object.';

const signatureSheetEach = async function (obj) {
    const signature = new EbacSignature();
    signature.copyFrom(obj);

    let owner = signature.owner || signature["@owner"];
    signature['@owner'] = owner;
    delete signature.owner;

    const ownerPk = EcPk.fromPem(owner);
    global.auditLogger.report(global.auditLogger.LogCategory.SECURITY, global.auditLogger.Severity.NETWORK, 'CassIdentity', ownerPk.fingerprint());

    const validTypes = signature.getTypes();
    // Check if the signature type is valid
    if (!validTypes.some(validType => validType == getTypeFromObject(obj))) {
        error('Invalid Signature Version.', 422);
    }
    if (signature.expiry == null) {
        error('Missing expiry date.', 422);
    }
    const now = Date.now();
    if (signature.expiry < now) {
        // Used to replay replication / database log files without "just jamming the data in"
        if (process.env.ALLOW_SANCTIONED_REPLAY != 'true' || this.ctx.sanctionedReplay != true) {
            error('A Signature is Expired. My time is ' + now + ' and the signature expires at ' + signature.expiry, 419);
        }
    }
    let signBytes = signature.signature || signature['@signature'];
    let signBytesSha256 = signature.signatureSha256 || signature['@signatureSha256'];
    let realSignature = signature.toJson();
    signature.signature = (signature)['@signature'] = signature.signatureSha256 = (signature)['@signatureSha256'] = null;
    if (process.env.REJECT_SHA1) {
        if (signBytes != null && signBytesSha256 == null) {
            warn('SHA1 Signature Detected. Rejecting: ' + realSignature);
            error('SHA1 Signature is not supported. Invalid Signature Detected: ' + realSignature, 451);
        } else if (!(await EcRsaOaepAsync.verifySha256(ownerPk, signature.toJson(), signBytesSha256))) {
            error('Invalid Signature Detected: ' + realSignature, 451);
        }
    } else {
        if (signBytes == null && signBytesSha256 == null) {
            error('No Signature Detected: ' + realSignature, 451);
        }
        if (signBytesSha256 != null) {
            if (!(await EcRsaOaepAsync.verifySha256(ownerPk, signature.toJson(), signBytesSha256))) {
                error('Invalid Signature Detected: ' + realSignature, 451);
            }
        }
        if (signBytes != null) {
            if (!(await EcRsaOaepAsync.verify(ownerPk, signature.toJson(), signBytes))) {
                error('Invalid Signature Detected: ' + realSignature, 451);
            }
        }
    }
    signature.owner = signature['@owner'];
    return signature;
};
global.signatureSheet = async function () {
    let sigSheet = this.ctx.get('signatureSheet');
    if (sigSheet != null)
        return sigSheet;
    sigSheet = [];

    const fromDatastream = (fileFromDatastream).call(this, 'signatureSheet', null);
    const stringFromDatastream = fileToString(fromDatastream);
    if (stringFromDatastream != null)
        try {
            sigSheet = sigSheet.concat(JSON.parse(stringFromDatastream));
        } catch {
            error('Missing or Malformed Signature.', 496);
        }

    const hdrs = headers.call(this);
    if (hdrs.signatureSheet != null || hdrs.signaturesheet != null) {
        sigSheet = sigSheet.concat(JSON.parse(hdrs.signatureSheet || hdrs.signaturesheet));
    }

    sigSheet = await Promise.all(sigSheet.map(async (sig) => {
        return await signatureSheetEach.call(this, sig);
    }));

    this.ctx.put('signatureSheet', sigSheet);
    return sigSheet;
};
// NO_PUBLIC=true: write endpoints refuse requests that carry no signature sheet, i.e. anonymous or
// unauthenticated callers. Server-side processes (adapters, migrations) write without a request
// and are unaffected.
global.requireSignedWrite = async function () {
    if (process.env.NO_PUBLIC !== 'true') return;
    const signatures = await (signatureSheet).call(this);
    if (signatures == null || signatures.length === 0) {
        error('This server does not accept changes from anonymous requests. Sign in and try again.', 401);
    }
};
const eevPrototype = new EcEncryptedValue();
global.filterResults = async function (o, dontDecryptInSso) {
    if (o == null)
        return o;
    if (EcArray.isArray(o)) {
        return (await Promise.all(o.map(async (x) => {
            try {
                return await filterResults.call(this, x, dontDecryptInSso);
            } catch (ex) {
                if (ex?.toString().includes(objectNotFoundError) === false) {
                    throw ex;
                }
                return null;
            }
        }))).filter(Boolean);
    } else if (EcObject.isObject(o)) {
        delete o.decryptedSecret;
        const rld = new EcRemoteLinkedData().copyFrom(o);
        if ((rld.reader != null && rld.reader.length != 0) || rld.isAny(eevPrototype.getTypes())) {
            const signatures = await (signatureSheet).call(this);
            let foundSignature = false;
            // Both are the same for every signature, so they are worked out once, and only if needed.
            let text = null;
            let adminPk = null;
            for (let signature of signatures) {
                text ??= JSON.stringify(o);
                if (text.includes(signature.owner)) {
                    foundSignature = true;
                    break;
                }
                adminPk ??= EcPk.fromPem(skyrepoAdminPk());
                if (adminPk.equals(EcPk.fromPem(signature.owner))) {
                    global.auditLogger.report(global.auditLogger.LogCategory.SECURITY, global.auditLogger.Severity.INFO, 'SkyrepoAdminKeyUseDetected', 'Admin override detected in filterResults.');
                    foundSignature = true;
                    break;
                }
            }
            if (!foundSignature) {
                throw new Error(objectNotFoundError);
            }
            // Securing Proxy: Decrypt data that is being passed back via SSO.
            if (this.ctx.req.eim != null && dontDecryptInSso == null) {
                try {
                    let eev = new EcEncryptedValue();
                    eev.copyFrom(o);
                    o.decryptedSecret = await eev.decryptSecret(this.ctx.req.eim);
                } catch (error_) {
                    global.auditLogger.report(global.auditLogger.LogCategory.STORAGE, global.auditLogger.Severity.WARNING, 'CassDecryptError', 'We couldn\'t decrypt it, hope the client has better luck! -- ' + error_);
                }
            }
        }
        await Promise.all(EcObject.keys(o).map(async (key) => {
            try {
                o[key] = await filterResults.call(this, o[key], dontDecryptInSso);
            } catch (ex) {
                if (ex != null && ex.toString().indexOf(objectNotFoundError) == -1) {
                    throw ex;
                }
                delete o[key];
            }
            if (o[key] == null)
                delete o[key];
        }));
        return o;
    } else {
        return o;
    }
};

// Whether one of the signatures belongs to an owner of the object, or to the server admin (who may
// change anything, which is logged).
const signedByOwnerOrAdmin = function (obj, signatures, logCategory, logMessage) {
    let adminPk = null;
    for (const signature of signatures) {
        const owner = signature.owner == null ? signature['@owner'] : signature.owner;
        if (obj.hasOwner(EcPk.fromPem(owner))) {
            return true;
        }
        adminPk ??= EcPk.fromPem(skyrepoAdminPk());
        if (adminPk.equals(EcPk.fromPem(owner))) {
            global.auditLogger.report(logCategory, global.auditLogger.Severity.INFO, 'SkyrepoAdminKeyUseDetected', logMessage);
            return true;
        }
    }
    return false;
};

const hasOwner = function (obj) {
    return obj.owner != null && obj.owner.length > 0;
};

// Returns the stored object, or null when there is none. Fails when it has owners and the request
// is signed by none of them.
global.validateSignatures = async function (id, version, type, errorMessage) {
    const oldGet = await (skyrepoGetInternal).call(this, id, version, type);
    if (oldGet == null) {
        return null;
    }
    const oldObj = new EcRemoteLinkedData(null, null);
    oldObj.copyFrom(oldGet);
    if (hasOwner(oldObj)) {
        const signatures = await ((signatureSheet).call(this));
        if (!signedByOwnerOrAdmin(oldObj, signatures, global.auditLogger.LogCategory.SECURITY, 'Admin override detected.')) {
            error(errorMessage, 401);
        }
    }
    return oldObj;
};

// The same check for many objects. The stored objects the request may change are returned in
// succeeded: those it is signed by an owner of, and those with no owner. Objects it may not change
// are removed from map and listed in failed, by GUID and by the MD5 of their URL. Expects the
// signature sheet to have been read already.
global.validateSignaturesBulk = async function (map, errorMessage) {
    const failed = {};
    const succeeded = [];
    const oldGets = await skyrepoManyGetInternal.call(this, Object.values(map));
    const signatures = this.ctx.get('signatureSheet') || [];
    for (let oldGet of oldGets) {
        if (oldGet) {
            const oldObj = new EcRemoteLinkedData(null, null);
            oldObj.copyFrom(oldGet);
            try {
                if (hasOwner(oldObj) && !signedByOwnerOrAdmin(oldObj, signatures, global.auditLogger.LogCategory.STORAGE, 'Admin override detected to validate bulk signatures.')) {
                    throw new Error(errorMessage);
                }
                succeeded.push(oldObj);
            } catch (e) {
                let id = oldObj.getGuid();
                failed[id] = true;
                delete map[id];
                id = EcCrypto.md5(oldObj.shortId());
                failed[id] = true;
                delete map[id];
            }
        }
    }
    return { succeeded, failed };
};

// Besides the id it is written under, an object is stored in permanent under its GUID and the MD5
// of its URL (see objectIds). Given entries { id, object }, returns the ids of the entries for which
// one of those other ids holds an object with owners, none of whom signed the request.
global.otherIdsNotChangeable = async function (entries) {
    const refused = new Set();
    const lookups = [];
    for (const x of entries) {
        const ld = new EcRemoteLinkedData(null, null);
        ld.copyFrom(x.object);
        const guid = ld.getGuid();
        for (const otherId of objectIds(ld)) {
            // Every object is also stored under its GUID, so when the write's id is the GUID, what
            // is stored under the MD5 of the same URL has the owners checked there already.
            if (otherId !== x.id && x.id !== guid) {
                lookups.push({ id: otherId, version: null, entryId: x.id });
            }
        }
    }
    if (lookups.length === 0) {
        return refused;
    }
    const response = await skyrepoManyGetPermanent(lookups);
    const signatures = await ((signatureSheet).call(this));
    (response?.docs || []).forEach((doc, i) => {
        if (doc?.found !== true) {
            return;
        }
        const oldObj = new EcRemoteLinkedData(null, null);
        oldObj.copyFrom(JSON.parse(doc._source.data));
        if (hasOwner(oldObj) && !signedByOwnerOrAdmin(oldObj, signatures, global.auditLogger.LogCategory.SECURITY, 'Admin override detected.')) {
            refused.add(lookups[i].entryId);
        }
    });
    return refused;
};

module.exports = {
    objectNotFoundError
};