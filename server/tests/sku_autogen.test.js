import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany } from './helpers.js';

let app, A, tax;
const c = (...a) => app.call(...a);
before(async () => { app = await startApp(); A = await registerCompany(app.call, 'Sku A'); tax = (await c('GET', '/tax-rates', { token: A.token })).body.data.find((t) => t.rate === '19.00'); });
after(() => app.close());

test('création rapide d\'article (sans SKU) : jamais « SKU existe déjà » même si ART-00001/2 sont déjà pris', async () => {
  const mk = (body) => c('POST', '/products', { token: A.token, body: { salePrice: '10', taxRateId: tax.id, ...body } });
  assert.equal((await mk({ name: 'Manuel un', sku: 'ART-00001' })).status, 201);
  assert.equal((await mk({ name: 'Manuel deux', sku: 'ART-00002' })).status, 201);
  const a = await mk({ name: 'Rapide un' }); assert.equal(a.status, 201, a.raw); assert.equal(a.body.data.sku, 'ART-00003');
  const b = await mk({ name: 'Rapide deux' }); assert.equal(b.status, 201, b.raw); assert.equal(b.body.data.sku, 'ART-00004');
  assert.equal((await mk({ name: 'Doublon manuel', sku: 'ART-00003' })).status, 409, 'un SKU saisi en doublon reste refusé');
});
