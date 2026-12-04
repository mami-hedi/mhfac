import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, addMember } from './helpers.js';

let app, A, B, ro;
const c = (...a) => app.call(...a);
const imp = (kind, csv, body = {}, who = A) => c('POST', `/${kind}/import`, { token: who.token, body: { csv, ...body } });
const count = async (kind, q, who = A) => (await c('GET', `/${kind}?q=${encodeURIComponent(q)}&limit=100`, { token: who.token })).body.meta.total;

before(async () => { app = await startApp(); A = await registerCompany(app.call, 'Import A'); B = await registerCompany(app.call, 'Import B'); ro = await addMember(app.call, A, 'read_only'); });
after(() => app.close());

const P = 'SKU;Code-barres;Nom;Prix de vente HT;TVA\r\n';
test('articles : exemple réel — 2 existants + 3 nouveaux : les 3 nouveaux sont importés, rien n\'est annulé', async () => {
  const first = await imp('products', `${P}E-1;;Existant un;10;19%\r\nE-2;;Existant deux;20;19%\r\n`); assert.equal(first.status, 201, first.raw); assert.equal(first.body.data.created, 2);
  const csv = `${P}E-1;;Existant un;10;19%\r\nE-2;;Existant deux;20;19%\r\nN-1;;Nouveau un;5;19%\r\nN-2;;Nouveau deux;6;19%\r\nN-3;;Nouveau trois;7;19%\r\n`;
  const dry = (await imp('products', csv, { dryRun: true })).body.data;
  assert.equal(dry.total, 5); assert.equal(dry.newCount, 3); assert.equal(dry.duplicateCount, 2); assert.equal(dry.errorCount, 0);
  const r = await imp('products', csv); assert.equal(r.status, 201, r.raw);
  assert.equal(r.body.data.created, 3); assert.equal(r.body.data.ignored, 2); assert.equal(r.body.data.rejected, 0);
  assert.equal(await count('products', 'Nouveau'), 3);
});

test('articles : uniquement des doublons → rien de créé ; ré-import du même fichier → aucune duplication', async () => {
  const csv = `${P}N-1;;Nouveau un;5;19%\r\nN-2;;Nouveau deux;6;19%\r\n`;
  const r = await imp('products', csv); assert.equal(r.body.data.created, 0); assert.equal(r.body.data.ignored, 2);
  const again = await imp('products', `${P}R-1;;Rep;1;19%\r\n`); assert.equal(again.body.data.created, 1);
  const again2 = await imp('products', `${P}R-1;;Rep;1;19%\r\n`); assert.equal(again2.body.data.created, 0);
  assert.equal(await count('products', 'Rep'), 1);
});

test('articles : lignes valides + incorrectes ; doublons internes ; même nom ≠ même article ; code-barres ; conflit SKU/code-barres', async () => {
  const csv = `${P}V-1;;Valide;5;19%\r\nV-2;;Mauvaise TVA;5;42%\r\nV-1;;Valide encore;5;19%\r\nV-3;;Existant un;8;19%\r\nV-4;3000001;Avec code;9;19%\r\n`;
  const r = await imp('products', csv); assert.equal(r.status, 201, r.raw);
  assert.equal(r.body.data.created, 3, 'V-1, V-3 (même nom que E-1 mais SKU différent), V-4');
  assert.equal(r.body.data.rejected, 1); assert.equal(r.body.data.errors[0].line, 3);
  assert.equal(r.body.data.duplicates.length, 1); assert.equal(r.body.data.duplicates[0].kind, 'file');
  assert.equal(await count('products', 'Existant un'), 2, 'deux articles de même nom coexistent');
  const byBc = await imp('products', `${P}V-9;3000001;Autre SKU même code;1;19%\r\n`); assert.equal(byBc.body.data.created, 0); assert.equal(byBc.body.data.duplicates[0].kind, 'existing');
  const conflict = await imp('products', `${P}V-1;3000001;Conflit;1;19%\r\n`); assert.equal(conflict.body.data.created, 0); assert.equal(conflict.body.data.errors.length, 1);
});

test('articles : option de mise à jour (explicite) ; sans option, les existants ne sont jamais modifiés', async () => {
  await imp('products', `${P}U-1;;Prix ancien;10;19%\r\n`);
  const row = async () => (await c('GET', '/products?q=U-1', { token: A.token })).body.data[0];
  await imp('products', `${P}U-1;;Prix nouveau;99;19%\r\n`); const a = await row(); assert.equal(a.salePrice, '10.000'); assert.equal(a.name, 'Prix ancien');
  const up = await imp('products', `${P}U-1;;Prix nouveau;99;19%\r\n`, { updateExisting: true }); assert.equal(up.body.data.updated, 1); assert.equal(up.body.data.created, 0);
  const b = await row(); assert.equal(b.salePrice, '99.000'); assert.equal(b.name, 'Prix nouveau');
});

test('clients : doublons par matricule fiscal ; nom seul ≠ doublon ; nom+téléphone sans matricule ; mise à jour', async () => {
  const H = 'Nom;Matricule fiscal;Téléphone;E-mail\r\n';
  assert.equal((await imp('clients', `${H}Alpha;1111111/A/A/000;71000001;\r\n`)).body.data.created, 1);
  const csv = `${H}Alpha bis;1111111/A/A/000;;\r\nAlpha;2222222/A/A/000;;\r\nSans MF;;71000002;\r\nSans MF;;71000002;\r\nBad;;;pas-email\r\n`;
  const dry = (await imp('clients', csv, { dryRun: true })).body.data;
  assert.deepEqual([dry.newCount, dry.duplicateCount, dry.errorCount], [2, 2, 1]);
  const r = await imp('clients', csv); assert.equal(r.body.data.created, 2); assert.equal(await count('clients', 'Alpha'), 2, 'même nom, matricule différent → deux clients');
  assert.equal((await imp('clients', `${H}Sans MF;;71000002;\r\n`)).body.data.created, 0, 'nom+tél sans matricule');
  const up = await imp('clients', `${H}Alpha renommé;1111111/A/A/000;71000009;nouveau@x.tn\r\n`, { updateExisting: true });
  assert.equal(up.body.data.updated, 1); assert.equal((await c('GET', '/clients?q=renomm', { token: A.token })).body.data[0].email, 'nouveau@x.tn');
  const keep = await imp('clients', `${H}Autre nom;1111111/A/A/000;;\r\n`); assert.equal(keep.body.data.updated, 0);
  assert.equal((await c('GET', '/clients?q=Autre', { token: A.token })).body.meta.total, 0, 'jamais écrasé par défaut');
});

test('fournisseurs : mêmes règles ; isolation multi-entreprises ; droits', async () => {
  const H = 'Nom;Matricule fiscal\r\n';
  assert.equal((await imp('suppliers', `${H}Four A;3333333/A/A/000\r\n`)).body.data.created, 1);
  assert.equal((await imp('suppliers', `${H}Four A;3333333/A/A/000\r\nFour B;4444444/A/A/000\r\n`)).body.data.created, 1);
  // l'entreprise B peut importer le même matricule : les doublons ne traversent jamais les entreprises
  const b = await imp('suppliers', `${H}Four A;3333333/A/A/000\r\n`, {}, B); assert.equal(b.body.data.created, 1); assert.equal(b.body.data.duplicateCount, 0);
  assert.equal(await count('suppliers', 'Four', B), 1);
  assert.equal(await count('suppliers', 'Four', A), 2);
  assert.equal((await imp('suppliers', `${H}X;5555555/A/A/000\r\n`, {}, ro)).status, 403);
});

test('imports simultanés du même fichier : aucun doublon créé', async () => {
  const csv = `${P}C-1;;Concurrent un;1;19%\r\nC-2;;Concurrent deux;1;19%\r\n`;
  const rs = await Promise.all([imp('products', csv), imp('products', csv), imp('products', csv)]);
  rs.forEach((r) => assert.equal(r.status, 201, r.raw));
  assert.equal(rs.reduce((a, r) => a + r.body.data.created, 0), 2);
  assert.equal(await count('products', 'Concurrent'), 2);
});
