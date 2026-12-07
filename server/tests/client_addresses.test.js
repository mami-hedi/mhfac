import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, addMember } from './helpers.js';

let app, A, B, readOnly, tax19, cli, cli2, cliB, addr1, addr2;
const c = (...a) => app.call(...a);
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const L = () => ({ description: 'Prestation', quantity: '1', unitPrice: '100', taxRateId: tax19.id });
const mk = (extra = {}) => ({ clientId: cli.id, issueDate: today, lines: [L()], ...extra });
const A_ = (id) => `/clients/${id}/addresses`;

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Adresses A'); B = await registerCompany(app.call, 'Adresses B');
  readOnly = await addMember(app.call, A, 'read_only');
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  cli = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Multi', address: 'Rue Principale 1', governorate: 'Nabeul' } }), 201);
  cli2 = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Autre Client' } }), 201);
  cliB = ok(await c('POST', '/clients', { token: B.token, body: { name: 'Client B' } }), 201);
});
after(() => app.close());

test('adresses : création, adresse par défaut unique, liste avec adresse principale, droits, validation', async () => {
  addr1 = ok(await c('POST', A_(cli.id), { token: A.token, body: { label: 'Dépôt Sousse', recipientName: 'M. Ali', phone: '98 000 000', address: 'Zone industrielle', governorate: 'Sousse', instructions: 'Livrer avant 10h', isDefault: true } }), 201);
  addr2 = ok(await c('POST', A_(cli.id), { token: A.token, body: { label: 'Chantier Tunis', address: 'Avenue 14 Janvier', isDefault: true } }), 201);
  const list = ok(await c('GET', A_(cli.id), { token: A.token }));
  assert.equal(list.principal.address, 'Rue Principale 1'); assert.equal(list.addresses.length, 2);
  assert.deepEqual(list.addresses.filter((a) => a.isDefault).map((a) => a.label), ['Chantier Tunis'], 'une seule adresse par défaut');
  assert.equal((await c('GET', A_(cli.id), { token: readOnly.token })).status, 200);
  assert.equal((await c('POST', A_(cli.id), { token: readOnly.token, body: { label: 'X', address: 'Adresse X' } })).status, 403);
  assert.equal((await c('POST', A_(cli.id), { token: A.token, body: { label: '', address: 'Adresse X' } })).status, 400);
  assert.equal((await c('POST', A_(cli.id), { token: A.token, body: { label: 'X' } })).status, 400);
});

test('adresses : isolation entre entreprises et entre clients', async () => {
  assert.equal((await c('GET', A_(cli.id), { token: B.token })).status, 404);
  assert.equal((await c('POST', A_(cli.id), { token: B.token, body: { label: 'X', address: 'Adresse X' } })).status, 404);
  assert.equal((await c('PATCH', `${A_(cli.id)}/${addr1.id}`, { token: B.token, body: { label: 'Piraté' } })).status, 404);
  assert.equal((await c('PATCH', `${A_(cli2.id)}/${addr1.id}`, { token: A.token, body: { label: 'Autre client' } })).status, 404, 'adresse d\'un autre client');
  assert.equal((await c('DELETE', `${A_(cli.id)}/${addr1.id}`, { token: B.token })).status, 404);
});

test('documents : adresse choisie figée, refus des adresses étrangères ou archivées, BL qui hérite', async () => {
  // refus : adresse d'un autre client, inconnue
  assert.equal((await c('POST', '/quotes', { token: A.token, body: mk({ clientId: cli2.id, deliveryAddressId: addr1.id }) })).status, 422);
  assert.equal((await c('POST', '/quotes', { token: A.token, body: mk({ deliveryAddressId: '11111111-1111-4111-8111-111111111111' }) })).status, 422);
  const q = ok(await c('POST', '/quotes', { token: A.token, body: mk({ deliveryAddressId: addr1.id }) }), 201);
  assert.equal(q.deliveryAddressId, addr1.id); assert.equal(q.deliveryAddress.label, 'Dépôt Sousse'); assert.equal(q.deliveryAddress.instructions, 'Livrer avant 10h');
  assert.equal(ok(await c('POST', '/quotes', { token: A.token, body: mk() }), 201).deliveryAddress, null, 'sans choix = adresse principale');

  // modifier l'adresse ensuite ne change pas le document déjà établi
  ok(await c('PATCH', `${A_(cli.id)}/${addr1.id}`, { token: A.token, body: { address: 'Nouvelle adresse 99' } }));
  assert.equal(ok(await c('GET', `/quotes/${q.id}`, { token: A.token })).deliveryAddress.address, 'Zone industrielle');

  // devis -> commande -> BL : l'adresse suit
  ok(await c('POST', `/quotes/${q.id}/status`, { token: A.token, body: { status: 'sent' } })); ok(await c('POST', `/quotes/${q.id}/status`, { token: A.token, body: { status: 'accepted' } }));
  const o = ok(await c('POST', `/orders/from-quote/${q.id}`, { token: A.token }), 201);
  assert.equal(o.deliveryAddressId, addr1.id);
  const co = ok(await c('POST', `/orders/${o.id}/confirm`, { token: A.token }));
  const bl = ok(await c('POST', '/delivery-notes', { token: A.token, body: { orderId: co.id, deliveryDate: today, lines: [{ orderLineId: co.lines[0].id, quantity: 1 }] } }), 201);
  assert.equal(bl.deliveryAddressId, addr1.id); assert.match(bl.deliveryAddress, /Zone industrielle/); assert.equal(bl.deliveryContact.recipientName, 'M. Ali');
  // changement d'adresse sur le brouillon de BL, puis retour à l'adresse principale
  const bl2 = ok(await c('PUT', `/delivery-notes/${bl.id}`, { token: A.token, body: { deliveryDate: today, deliveryAddressId: addr2.id, lines: [{ orderLineId: co.lines[0].id, quantity: 1 }] } }));
  assert.equal(bl2.deliveryAddressId, addr2.id);
  const bl3 = ok(await c('PUT', `/delivery-notes/${bl.id}`, { token: A.token, body: { deliveryDate: today, lines: [{ orderLineId: co.lines[0].id, quantity: 1 }] } }));
  assert.equal(bl3.deliveryAddressId, null);

  // devis -> facture : copie
  const q2 = ok(await c('POST', '/quotes', { token: A.token, body: mk({ deliveryAddressId: addr2.id }) }), 201);
  ok(await c('POST', `/quotes/${q2.id}/status`, { token: A.token, body: { status: 'sent' } })); ok(await c('POST', `/quotes/${q2.id}/status`, { token: A.token, body: { status: 'accepted' } }));
  const conv = ok(await c('POST', `/quotes/${q2.id}/convert`, { token: A.token }), 201);
  assert.equal(ok(await c('GET', `/invoices/${conv.invoiceId}`, { token: A.token })).deliveryAddressId, addr2.id);
  // facture directe avec adresse, puis PDF
  const inv = ok(await c('POST', '/invoices', { token: A.token, body: mk({ deliveryAddressId: addr1.id }) }), 201);
  assert.equal(inv.deliveryAddress.label, 'Dépôt Sousse');
  const pdf = await fetch(`${app.base}/invoices/${inv.id}/pdf`, { headers: { authorization: `Bearer ${A.token}` } });
  assert.equal(pdf.status, 200); assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
});

test('adresses : suppression refusée si utilisée, archivage, restauration, adresse archivée refusée', async () => {
  assert.equal((await c('DELETE', `${A_(cli.id)}/${addr1.id}`, { token: A.token })).status, 409);
  const arch = ok(await c('POST', `${A_(cli.id)}/${addr1.id}/archive`, { token: A.token }));
  assert.equal(arch.status, 'archived'); assert.equal(arch.isDefault, false);
  assert.equal(ok(await c('GET', A_(cli.id), { token: A.token })).addresses.some((a) => a.id === addr1.id), false);
  assert.equal(ok(await c('GET', `${A_(cli.id)}?includeArchived=true`, { token: A.token })).addresses.some((a) => a.id === addr1.id), true);
  assert.equal((await c('POST', '/quotes', { token: A.token, body: mk({ deliveryAddressId: addr1.id }) })).status, 422);
  // le document existant garde sa copie
  const invs = ok(await c('GET', '/invoices', { token: A.token }));
  assert.ok(invs.length >= 1);
  assert.equal(ok(await c('POST', `${A_(cli.id)}/${addr1.id}/restore`, { token: A.token })).status, 'active');
  const tmp = ok(await c('POST', A_(cli.id), { token: A.token, body: { label: 'Temporaire', address: 'Adresse temporaire' } }), 201);
  assert.equal((await c('DELETE', `${A_(cli.id)}/${tmp.id}`, { token: A.token })).status, 204);
  const actions = new Set(ok(await c('GET', '/audit-logs?module=clients&limit=100', { token: A.token })).map((e) => e.action));
  for (const a of ['client.address_created', 'client.address_updated', 'client.address_archived', 'client.address_restored', 'client.address_deleted']) assert.ok(actions.has(a), `${a} tracée`);
});
