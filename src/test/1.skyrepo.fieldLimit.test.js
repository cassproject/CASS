const { assert } = require('chai');

// Configurations add a field per custom property, so their index gets a higher field limit at
// startup. On a new installation that index does not exist yet when the server starts.
describe('Raising an index\'s total field limit', function () {
    this.timeout(60000);
    const index = 'cass-test-field-limit-' + Date.now();
    const esHeaders = () => {
        const headers = { 'Content-Type': 'application/json' };
        if (process.env.ELASTICSEARCH_AUTHORIZATION != null) headers.Authorization = process.env.ELASTICSEARCH_AUTHORIZATION.trim();
        return headers;
    };
    const limitOf = async () => {
        const res = await fetch(global.elasticEndpoint + '/' + index + '/_settings', { headers: esHeaders() });
        const settings = await res.json();
        return settings[index]?.settings?.index?.mapping?.total_fields?.limit;
    };

    before(async function () {
        if (process.env.NODEV != null) this.skip();
        while (global.setTotalFieldLimit == null || global.elasticEndpoint == null) await new Promise((resolve) => setTimeout(resolve, 100));
    });
    after(async function () {
        if (global.elasticEndpoint != null) await fetch(global.elasticEndpoint + '/' + index, { method: 'DELETE', headers: esHeaders() });
    });

    it('creates the index with the limit when it does not exist', async () => {
        await global.setTotalFieldLimit(index, 10000);
        assert.equal(await limitOf(), '10000');
    });

    it('raises the limit on an index that exists', async () => {
        await global.setTotalFieldLimit(index, 12000);
        assert.equal(await limitOf(), '12000');
    });

    it('the configuration index has the raised limit', async () => {
        const res = await fetch(global.elasticEndpoint + '/schema.cassproject.org.0.4.configuration/_settings', { headers: esHeaders() });
        const settings = await res.json();
        assert.equal(settings['schema.cassproject.org.0.4.configuration']?.settings?.index?.mapping?.total_fields?.limit, '10000');
    });
});
