// Cas réels de lecture (texte brut → champs) trouvés avec le banc d'essai de factures fictives : voir docs/phase-9AT-lecture-factures.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInvoiceText } from '../src/modules/purchase-scan/parse.js';
import { scoreReading } from '../src/modules/purchase-scan/ocr.js';
import { normalize } from '../src/modules/purchase-scan/normalize.js';

const head = 'STE EXEMPLE SARL\nRue de la Gare, Nabeul\nMF : 1049283/B/A/M/000\nFACTURE N° FA2026/0345\nDate : 12/03/2026\n';

test('la phrase « voir total TTC … 30 jours » n\'est pas prise pour le total', () => {
  const o = parseInvoiceText(`${head}Désignation Qté Prix unitaire Montant\nStylo bleu 10 2,000 20,000\nTotal H.T 20,000 DT\nT.V.A 19% 3,800 DT\nTimbre 1,000 DT\nTotal T.T.C 24,800 DT\nArrêtée la présente facture à la somme de : (voir total TTC). Conditions de règlement : 30 jours.\n`);
  assert.equal(o.totals.totalInclTax, 24.8);
});

test('nombres à espace de milliers voisins d\'une quantité : « 25 245,000 6 125,000 »', () => {
  const o = parseInvoiceText(`${head}Désignation Qté Prix unitaire Montant\nCâble réseau RJ45 25 245,000 6 125,000\nTotal HT 6 125,000\nTVA 19% 1 163,750\nTimbre fiscal 1,000\nTotal TTC 7 289,750\n`);
  assert.deepEqual([o.lines[0].quantity, o.lines[0].unitPriceExclTax], [25, 245]);
  assert.equal(o.totals.totalInclTax, 7289.75);
});

test('remise puis TVA (« 5 % 19 % ») : les deux pourcentages sont distingués', () => {
  const o = parseInvoiceText(`${head}Réf Désignation Qté P.U. HT Remise TVA Total HT\nR820 Gel hydroalcoolique 1,5 10,780 5 % 19 % 15,362\nTotal HT 15,362\nTVA 19 % 2,919\nTotal TTC 19,281\n`);
  assert.equal(o.lines[0].discountPct, 5); assert.equal(o.lines[0].taxRatePct, 19); assert.equal(o.lines[0].description.startsWith('R820'), false);
});

test('ticket : désignation puis « 5 x 1,850  9,250 » sur la ligne suivante', () => {
  const o = parseInvoiceText(`${head}----------------\nStylo bille (boîte de 50)\n5 x 18,000   90,000\nTOTAL HT 90,000\nTVA 19% 17,100\nNET A PAYER 108,100\n`);
  assert.equal(o.lines.length, 1); assert.deepEqual([o.lines[0].quantity, o.lines[0].unitPriceExclTax], [5, 18]);
});

test('bruit OCR : « 7,900) 10%, 19% », « | », virgule décimale perdue (« 15, 12870 »)', () => {
  const o = parseInvoiceText(`${head}Réf | Désignation Qté P.U. HT Remise TVA Total HT\nR247 | Vis à bois (boîte 200)   4   7,900) 10%, 19%   28,440\nR588 | Filtre à huile   15, 12870, 10%), 19%) 17,375\nTotal HT 45,815\nTVA 19 % 8,705\nTotal TTC 54,520\n`);
  assert.deepEqual([o.lines[0].quantity, o.lines[0].unitPriceExclTax, o.lines[0].discountPct], [4, 7.9, 10]);
  assert.deepEqual([o.lines[1].quantity, o.lines[1].unitPriceExclTax, o.lines[1].discountPct], [1.5, 12.87, 10]);
  assert.ok(o.warnings.some((w) => /Chiffres corrigés/.test(w)), 'la ligne reconstruite doit être signalée à l\'utilisateur');
});

test('récapitulatif de TVA par taux : ses lignes ne deviennent pas des articles', () => {
  const o = parseInvoiceText(`${head}Code Libellé Qté Prix U. HT Rem. TVA Montant HT\nR1 Gants 10 4,200 0 % 7% 42,000\nR2 Câble 1 245,000 0 % 19% 245,000\nBase HT Taux Montant TVA\n42,000 7 % 2,940\n245,000 19 % 46,550\nTotal HT 287,000\nTotal TVA 49,490\nTimbre fiscal 1,000\nNet à payer TTC 337,490\n`);
  assert.equal(o.lines.length, 2);
});

test('scoreReading : une lecture cohérente (lignes = total HT, HT + TVA + timbre = TTC) bat une lecture incohérente', () => {
  const bon = `${head}Désignation Qté Prix unitaire Montant\nStylo bleu 10 2,000 20,000\nTotal HT 20,000\nTVA 19% 3,800\nTimbre 1,000\nTotal TTC 24,800\n`;
  const mauvais = bon.replace('Total HT 20,000', 'Total HT 70,000').replace('24,800', '94,800');
  assert.ok(scoreReading(bon) > scoreReading(mauvais) + 100);
});

test('ligne illisible : listée (jamais perdue en silence) ; somme des lignes ≠ total HT : avertissement explicite', async () => {
  const { normalize } = await import('../src/modules/purchase-scan/normalize.js');
  const o = normalize(parseInvoiceText(`${head}Désignation Qté Prix unitaire Montant\nStylo bleu 10 2,000 20,000\nCartouche encre ### 85!000 ???\nTotal HT 105,000\nTVA 19% 19,950\nTotal TTC 125,950\n`));
  assert.equal(o.lines.length, 1);
  assert.ok(o.unreadLines.some((t) => /Cartouche/.test(t)), 'la ligne non lue doit être restituée');
  assert.ok(o.warnings.some((w) => /Somme des lignes lues 20\.000 ≠ total HT du document 105\.000/.test(w)));
  assert.ok(o.rawText === null || typeof o.rawText === 'string');
});

test('ligne dont quantité × prix ≠ montant lu : marquée « consistent: false »', async () => {
  const { normalize } = await import('../src/modules/purchase-scan/normalize.js');
  const o = normalize(parseInvoiceText(`${head}Désignation Qté Prix unitaire Montant\nClasseur 3 6,750 25,000\nTotal HT 25,000\nTotal TTC 29,750\n`));
  assert.equal(o.lines[0].consistent, false);
});

// Facture fictive à tableau quadrillé (colonne Référence, montants suivis de « DT »), telle que lue par l'OCR : valeurs perdues par la reconnaissance.
const GRILLE = `MH FAC / ENTREPRISE CLIENTE                                                                                    FACTURE
45 Rue de l'Innovation, Les Berges du Lac 1, 1053 Tunis, Tunisie                                                   FA-2026-0842
Matricule Fiscal : 1745982/C/A/000
Registre du Commerce : B0124892021
Réf. Bon de Commande : BC-2026-0418
Date de livraison : 10/12/2026
Référence | Désignation                                    Qté | Prix Unitaire HT | Remise      Total HT (DT)
MAT-2041       Serveur Rack 2U Pro Intel Xeon     8 500,000 DT
CON-4510 | Commutateur Switch 24 Ports PoE                |         850,000 DT     3230,000 DT
CAB-0128 | Câbles Ethernet Cat6 RJ45 3m (Lot de 50)        3 |          125,000 DT  | 0 |        375,000 DT
LP 2 de STG-8812       Disque Dur SSD Enterprise 2TB                     8 |          580,000 DT  | |     4 640,000 DT
PRE-0024       Prestation Installation & Configuration réseau     |          950,000 DT        950,000 DT
TotalHT: | 17695,000DT
TVA (19%) :         3 362,050 DT
re Fiscal :               1,000 DT
TOTAL TIC :      21 058.050 DT
`;
test('tableau quadrillé : références, quantité/remise déduites du montant, pied de page jamais pris pour des articles, aucun montant inventé', () => {
  const r = parseInvoiceText(GRILLE); const n = normalize(r);
  assert.equal(n.lines.length, 5, JSON.stringify(n.lines.map((l) => l.description)));
  assert.deepEqual(n.lines.map((l) => l.reference), ['MAT-2041', 'CON-4510', 'CAB-0128', 'STG-8812', 'PRE-0024']);
  assert.deepEqual([n.lines[1].quantity, n.lines[1].unitPriceExclTax, n.lines[1].discountPct], [4, 850, 5]);
  assert.deepEqual([n.lines[3].quantity, n.lines[3].unitPriceExclTax], [8, 580]);
  assert.equal(n.lines[3].description, 'Disque Dur SSD Enterprise 2TB');
  assert.equal(n.lines[0].unitPriceExclTax, 8500, '« 8 500,000 » = un montant, pas 8 × 62,5');
  assert.equal(n.lines[0].consistent, false, 'ligne incomplète signalée');
  assert.ok(n.lines.every((l) => !/TVA|fiscal/i.test(l.description)));
  assert.equal(n.totals.totalExclTax, 17695); assert.equal(n.documentNumber, 'FA-2026-0842'); assert.equal(n.references.order, 'BC-2026-0418');
});
