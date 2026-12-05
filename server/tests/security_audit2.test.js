import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany } from './helpers.js';
import { pool } from '../src/config/db.js';
import { redactUrl } from '../src/app.js';
import { orderBy } from '../src/core/list.js';
import { sendMail, sentMails } from '../src/core/mailer.js';

let app, A;
const c = (...a) => app.call(...a);
before(async () => { app = await startApp(); A = await registerCompany(app.call, 'Audit Deux SARL'); });
after(() => app.close());

test('tri : « constructor », « __proto__ », « toString »… ne finissent jamais dans le SQL', () => {
  const allowed = { date: 'd.issue_date', id: 'd.id' };
  for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'date; DROP TABLE x', undefined, 42])
    assert.match(orderBy(bad, 'asc', allowed, 'date'), /^d\.issue_date ASC, d\.id ASC$/, String(bad));
});

test('listes : paramètres de tri/pagination hostiles → jamais 500', async () => {
  for (const path of ['/invoices', '/clients', '/products', '/quotes', '/purchase-invoices', '/suppliers']) {
    for (const qs of ['sort=constructor', 'sort=__proto__&order=desc', 'sort=toString', "sort=id';--", 'limit=999999999', 'page=-5', 'page=abc&limit=0', 'q=%27%20OR%201%3D1%20--', 'q=' + 'a'.repeat(5000)]) {
      const r = await c('GET', `${path}?${qs}`, { token: A.token });
      assert.ok([200, 400].includes(r.status), `${path}?${qs.slice(0, 40)} → ${r.status}`);
    }
  }
});

test('journaux : le jeton d\'un lien public et les paramètres sensibles sont masqués', () => {
  assert.equal(redactUrl('/api/v1/public/documents/AbC123_-xyz?x=1'), '/api/v1/public/documents/[jeton]?x=1');
  assert.equal(redactUrl('/api/v1/auth/x?token=SECRET&a=1&password=pw'), '/api/v1/auth/x?token=[masqué]&a=1&password=[masqué]');
});

test('e-mails : un saut de ligne dans l\'objet (nom de société, etc.) ne peut pas injecter d\'en-tête', async () => {
  await sendMail({ to: 'x@y.test', subject: 'Rappel\r\nBcc: pirate@evil.test\nX-A: 1', text: 't' });
  const m = sentMails.at(-1); assert.doesNotMatch(m.subject, /[\r\n]/); assert.match(m.subject, /^Rappel Bcc/);
});

test('lien public : cesse de fonctionner si la société est désactivée', async () => {
  const cl = (await c('POST', '/clients', { token: A.token, body: { name: 'Cli', type: 'company' } })).body.data;
  const tax = (await c('GET', '/tax-rates', { token: A.token })).body.data.find((t) => t.rate === '19.00');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
  const inv = (await c('POST', '/invoices', { token: A.token, body: { clientId: cl.id, issueDate: today, dueDate: today, lines: [{ description: 'S', quantity: 1, unitPrice: '10', taxRateId: tax.id }] } })).body.data;
  await c('POST', `/invoices/${inv.id}/issue`, { token: A.token });
  const l = (await c('POST', `/invoices/${inv.id}/share-link`, { token: A.token, body: {} })).body.data;
  assert.equal((await fetch(l.url)).status, 200);
  await pool.query("UPDATE companies SET status = 'suspended' WHERE id = (SELECT company_id FROM invoices WHERE public_id = ?)", [inv.id]);
  assert.equal((await fetch(l.url)).status, 404);
  await pool.query("UPDATE companies SET status = 'active' WHERE id = (SELECT company_id FROM invoices WHERE public_id = ?)", [inv.id]);
});
