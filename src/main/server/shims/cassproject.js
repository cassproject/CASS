let frameworkGet = async function (id, eim) {
    return new Promise(
        function (resolve, reject) {
            return EcFramework.get(
                id,
                function (f) {
                    resolve(f);
                },
                function (error) {
                    reject(error); // NOSONAR - We support non-Error strings.
                },
                repo,
                eim
            );
        }
    );
};
let frameworkSearch = async function (repo, query, params, eim) {
    return new Promise(
        function (resolve, reject) {
            return EcFramework.search(
                repo,
                query,
                function (fs) {
                    resolve(fs)
                },
                function (error) {
                    reject(error); // NOSONAR - We support non-Error strings.
                },
                params,
                eim
            );
        }
    );
};
let competencyGet = async function (id, eim) {
    return new Promise(
        function (resolve, reject) {
            return EcCompetency.get(
                id,
                function (f) {
                    resolve(f);
                },
                function (error) {
                    reject(error); // NOSONAR - We support non-Error strings.
                },
                repo,
                eim
            );
        }
    );
};
let repositoryGet = async function (id, eim) {
    return new Promise(
        function (resolve, reject) {
            return EcRepository.get(
                id,
                function (f) {
                    resolve(f);
                },
                function (error) {
                    reject(error); // NOSONAR - We support non-Error strings.
                },
                repo,
                eim
            );
        }
    );
};
let repositorySearch = async function (repo, query, params, eim) {
    return new Promise(
        function (resolve, reject) {
            return repo.searchWithParams(
                query,
                params,
                function (f) { },
                function (fs) {
                    resolve(fs)
                },
                function (error) {
                    reject(error); // NOSONAR - We support non-Error strings.
                },
                eim
            );
        }
    );
};
let alignmentGet = async function (id, eim) {
    return new Promise(
        function (resolve, reject) {
            return EcAlignment.get(
                id,
                function (f) {
                    resolve(f);
                },
                function (error) {
                    reject(error); // NOSONAR - We support non-Error strings.
                },
                repo,
                eim
            );
        }
    );
};

let conceptGet = async function (id, eim) {
    return new Promise(
        function (resolve, reject) {
            return EcConcept.get(
                id,
                function (f) {
                    resolve(f);
                },
                function (error) {
                    reject(error); // NOSONAR - We support non-Error strings.
                },
                repo,
                eim
            );
        }
    );
};

let multiput = async function (repo, ary, eim) {
    return new Promise(
        function (resolve, reject) {
            return repo.multiput(
                ary,
                function (f) {
                    resolve(f);
                },
                function (error) {
                    reject(error); // NOSONAR - We support non-Error strings.
                },
                eim
            );
        }
    );
};

module.exports = {
    frameworkGet,
    frameworkSearch,
    competencyGet,
    repositoryGet,
    repositorySearch,
    alignmentGet,
    conceptGet,
    multiput
}