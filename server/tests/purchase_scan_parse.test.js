import { test } from 'node:test';
import assert from 'node:assert/strict';
import PDFDocument from 'pdfkit';
import { parseInvoiceText } from '../src/modules/purchase-scan/parse.js';
import { normalize } from '../src/modules/purchase-scan/normalize.js';
import { LocalExtractor } from '../src/modules/purchase-scan/extractor.js';

// Textes tels que les rendent l'extraction PDF ou l'OCR : colonnes séparées par de grands espaces.
const FACTURE_A = `STE ELECTRO PLUS SARL                                  FACTURE
Rue de la République, 4000 Sousse
Tél : 73 123 456
MF : 1234567/A/M/000                                   Facture N° FA-2026-0412
Date : 12/11/2026
Échéance : 12/12/2026
Client : MH DIGITAL SOLUTION
Désignation                                  Qté        PU.HT

TVA        Total HT
Câble électrique 2.5mm rouleau 100m      5     85,500     19%     427,500
Disjoncteur 20A bipolaire               12     14,750     19%     177,000
Boîtier encastrable 3 modules           30      1,200     19%      36,000
Total HT                                  640,500
TVA 19%                                   121,695
Timbre fiscal                               1,000
Net à payer TTC                           763,195`;

test('le fournisseur est lu même quand il partage sa ligne avec le mot « FACTURE » ; en-tête de tableau coupé sur deux lignes', () => {
  const r = parseInvoiceText(FACTURE_A);
  assert.equal(r.supplier.name, 'STE ELECTRO PLUS SARL');
  assert.equal(r.supplier.taxId, '1234567/A'); assert.equal(r.documentNumber, 'FA-2026-0412');
  assert.equal(r.issueDate, '2026-11-12'); assert.equal(r.dueDate, '2026-12-12');
  assert.equal(r.lines.length, 3); assert.deepEqual(r.lines.map((l) => [l.quantity, l.unitPriceExclTax, l.taxRatePct]), [[5, 85.5, 19], [12, 14.75, 19], [30, 1.2, 19]]);
  assert.deepEqual([r.totals.totalExclTax, r.totals.totalTax, r.totals.totalInclTax, r.totals.stampDuty], [640.5, 121.695, 763.195, 1]);
});

test('colonne « Remise % » : quantité × prix × (1 − remise) = total ; jamais « 4118 × 5 »', () => {
  const r = parseInvoiceText(`Quincaillerie Ben Salah & Fils
Facture N° 2026/883
Date : 03-11-2026
Réf   Désignation   Qté   PU HT   Rem %   TVA   Montant HT
R100  Peinture acrylique blanc 20kg   4   118,000   5   19%   448,400
R220  Rouleau peinture 25cm   10   6,500   0   19%   65,000
Total HT   513,400
TVA 19%   97,546
Net à payer   611,946`);
  assert.equal(r.lines.length, 2);
  assert.deepEqual([r.lines[0].quantity, r.lines[0].unitPriceExclTax, r.lines[0].discountPct], [4, 118, 5]);
  assert.deepEqual([r.lines[1].quantity, r.lines[1].unitPriceExclTax, r.lines[1].discountPct], [10, 6.5, 0]);
});

test('date en toutes lettres, montants suivis de « DT », unité dans la désignation, nom contenant « rc »', () => {
  const r = parseInvoiceText(`SOCIETE MARCO TRADING
Zone industrielle Ben Arous
M.F. : 1234567 A
Facture n° 0012/2026
Sousse, le 12 novembre 2026
Désignation   Qté   P.U. HT   TVA   Montant HT
Fer à béton 8mm 25 kg   3,200   19%   80,000 DT
Ciment CPJ45 sac 50kg   200   14,500   19%   2 900,000 DT
Total HT   2 980,000 DT
TVA 19%   566,200 DT
Net à payer   3 547,200 DT`);
  assert.equal(r.supplier.name, 'SOCIETE MARCO TRADING'); assert.equal(r.issueDate, '2026-11-12'); assert.equal(r.documentNumber, '0012/2026');
  assert.deepEqual(r.lines.map((l) => [l.quantity, l.unitPriceExclTax]), [[25, 3.2], [200, 14.5]]);
  assert.equal(r.totals.totalExclTax, 2980);
});

test('jamais de nom inventé : en-tête de tableau ou adresse ne deviennent pas le fournisseur ; avertissements honnêtes', () => {
  const r = parseInvoiceText(`FACTURE
Facture N° 55
Date : 01/10/2026
Désignation   Qté   PU HT   Montant HT
Service   1   100,000   100,000
Total HT   100,000`);
  assert.equal(r.supplier.name, null);
  const n = normalize(r);
  assert.ok(n.warnings.includes('Fournisseur non identifié'));
  const t = normalize(parseInvoiceText('SOCIETE X SARL\nMF : 123456 B\nFacture N° 1\nDate : 01/10/2026\nDésignation Qté PU HT Montant HT\nAchat 1 10,000 10,000\nTotal HT 10,000'));
  assert.ok(t.warnings.some((w) => /longueur inhabituelle/.test(w)), 'matricule à 6 chiffres signalé');
  const noMf = normalize(parseInvoiceText('SOCIETE Y SARL\nFacture N° 1\nDate : 01/10/2026\nDésignation Qté PU HT Montant HT\nAchat 1 10,000 10,000\nTotal HT 10,000'));
  assert.ok(noMf.warnings.some((w) => /Matricule fiscal du fournisseur non lu/.test(w)));
});

test('PDF numérique réel (pdfkit) : lecture complète par l\'extracteur local', async () => {
  const doc = new PDFDocument({ size: 'A4', margin: 40 }); const chunks = []; doc.on('data', (d) => chunks.push(d));
  doc.fontSize(16).text('MEDITERRANEE BOIS SA', 40, 40); doc.fontSize(20).text('FACTURE', 380, 40, { align: 'right', width: 175 });
  doc.fontSize(9).text('Zone industrielle Soliman', 40, 62).text('MF : 1112223/C/A/000', 40, 74);
  doc.fontSize(10).text('Facture N° FAC-000731', 380, 75, { align: 'right', width: 175 }).text('Date : 28/10/2026', 380, 90, { align: 'right', width: 175 });
  const row = (y, c) => [40, 300, 345, 420, 480].forEach((x, i) => doc.fontSize(9).text(c[i], x, y, { width: [255, 40, 72, 55, 75][i], align: i ? 'right' : 'left' }));
  row(190, ['Désignation', 'Qté', 'Prix unitaire HT', 'TVA', 'Total HT']);
  row(215, ['Panneau MDF 18mm 244x122', '40', '52,400', '19%', '2 096,000']); row(235, ['Plinthe chêne 2.4m', '120', '3,850', '19%', '462,000']);
  doc.fontSize(10).text('Total HT', 340, 280).text('2 558,000', 460, 280, { width: 95, align: 'right' }).text('TVA 19%', 340, 296).text('485,020', 460, 296, { width: 95, align: 'right' }).text('Net à payer TTC', 340, 312).text('3 044,020', 460, 312, { width: 95, align: 'right' });
  doc.end(); await new Promise((r) => doc.on('end', r));
  const out = normalize(await new LocalExtractor().extract({ buffer: Buffer.concat(chunks), mime: 'application/pdf' }));
  assert.equal(out.supplier.name, 'MEDITERRANEE BOIS SA'); assert.equal(out.supplier.taxId, '1112223/C'); assert.equal(out.documentNumber, 'FAC-000731');
  assert.equal(out.lines.length, 2); assert.deepEqual([out.totals.totalExclTax, out.totals.totalTax, out.totals.totalInclTax], [2558, 485.02, 3044.02]);
});
