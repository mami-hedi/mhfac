// Relevé de compte (client ou fournisseur) en PDF et Excel. Les montants viennent tels quels de statement() (calculés côté serveur,
// DECIMAL) : ici on ne fait que les mettre en forme. Document de gestion, sans valeur de relevé comptable certifié.
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { fileURLToPath } from 'node:url';
import { pool } from '../../config/db.js';
import { getSettings } from '../companies/settings.js';
import { Painter } from '../sales/pdf.js';
import { drawHeader, drawFooter } from '../sales/pdf-frame.js';

const FONT_DIR = fileURLToPath(new URL('../../../assets/fonts/', import.meta.url));
const AR = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const HEX = /^#[0-9a-fA-F]{6}$/;
const TYPE = { invoice: 'Facture', credit_note: 'Avoir', payment: 'Règlement' };
const nf = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
// Séparateur de milliers : espace insécable fine de fr-FR remplacée par une espace simple (Helvetica l'affiche mal).
const fmt = (v) => nf.format(Number(v)).replace(/[\u202f\u00a0]/g, ' ');
const dateFr = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
export const NOTE = 'Relevé de gestion établi par MHFac à partir des factures, avoirs et règlements enregistrés. Il ne constitue pas une pièce comptable certifiée.';

const periodLabel = (from, to) => (from || to ? `Période : ${from ? dateFr(from) : 'début'} au ${to ? dateFr(to) : 'ce jour'}` : 'Période : toutes les opérations');
const safeCell = (v) => { const s = String(v ?? ''); return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; };

async function context(companyId) {
  const [[c]] = await pool.query('SELECT * FROM companies WHERE id = ?', [companyId]);
  const settings = await getSettings(companyId);
  return { c, settings, seller: { name: c.name, legalName: c.legal_name, taxId: c.tax_id, ...settings.identity } };
}

export async function renderStatementXlsx({ companyId, side, party, st, from, to, today }) {
  const { seller } = await context(companyId);
  const wb = new ExcelJS.Workbook(); wb.creator = 'MHFac'; wb.created = new Date();
  const ws = wb.addWorksheet('Relevé', { views: [{ state: 'frozen', ySplit: 6 }] });
  ws.addRow([safeCell(seller.legalName || seller.name)]).font = { bold: true, size: 14 };
  ws.addRow([`Relevé de compte ${side === 'client' ? 'client' : 'fournisseur'} — ${safeCell(party.name)} — devise ${st.currency}`]).font = { bold: true };
  ws.addRow([`${periodLabel(from, to)} · édité le ${dateFr(today)}`]);
  ws.addRow([NOTE]).font = { italic: true, size: 9, color: { argb: 'FF666666' } };
  ws.addRow([]);
  const head = ws.addRow(['Date', 'Type', 'Pièce', 'Réf. externe', 'Augmente la dette', 'Diminue la dette', 'Solde cumulé']);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }; });
  const open = ws.addRow(['', 'Solde initial', '', '', null, null, Number(st.opening)]); open.font = { bold: true };
  for (const l of st.lines) ws.addRow([new Date(`${l.date}T00:00:00Z`), TYPE[l.type], safeCell(l.ref), safeCell(l.supplierRef ?? ''), Number(l.charge), Number(l.settlement), Number(l.balance)]);
  const sum = (k) => st.lines.reduce((s, l) => s + Math.round(Number(l[k]) * 1000), 0) / 1000;
  const tot = ws.addRow(['', 'Totaux de la période', '', '', sum('charge'), sum('settlement'), null]); tot.font = { bold: true };
  const close = ws.addRow(['', 'Solde final', '', '', null, null, Number(st.closing)]); close.font = { bold: true };
  close.eachCell((c) => { c.border = { top: { style: 'thin' } }; });
  [12, 22, 18, 18, 18, 18, 18].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.getColumn(1).numFmt = 'dd/mm/yyyy';
  for (const i of [5, 6, 7]) { ws.getColumn(i).numFmt = '#,##0.000'; ws.getColumn(i).alignment = { horizontal: 'right' }; }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function renderStatementPdf({ companyId, side, party, st, from, to, today }) {
  const { settings, seller } = await context(companyId);
  const accent = HEX.test(settings.branding.accentColor ?? '') ? settings.branding.accentColor : '#1d4ed8';
  const title = `RELEVÉ ${side === 'client' ? 'CLIENT' : 'FOURNISSEUR'}`;
  const pdf = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true, info: { Title: `${title} ${party.name}`, Producer: 'MHFac' } });
  pdf.registerFont('Cairo', `${FONT_DIR}Cairo_400Regular.ttf`); pdf.registerFont('Cairo-Bold', `${FONT_DIR}Cairo_700Bold.ttf`);
  const chunks = []; pdf.on('data', (d) => chunks.push(d));
  const done = new Promise((resolve) => pdf.on('end', () => resolve(Buffer.concat(chunks))));
  const L = 40; const R = 555; const W = R - L; const BOTTOM = 745; const GREY = '#6b7280'; const INK = '#111827';
  const fontFor = (t, bold) => (AR.test(String(t)) ? (bold ? 'Cairo-Bold' : 'Cairo') : (bold ? 'Helvetica-Bold' : 'Helvetica'));
  const text = (t, x, y, o = {}) => { const s = String(t ?? ''); pdf.font(fontFor(s, o.bold)).fontSize(o.size ?? 9).fillColor(o.color ?? INK).text(s, x, y, { width: o.width, align: o.align, lineBreak: o.lineBreak ?? true }); };
  const hOf = (t, w, size, bold) => { const s = String(t ?? ''); pdf.font(fontFor(s, bold)).fontSize(size); return pdf.heightOfString(s, { width: w }); };

  const sellerName = seller.legalName || seller.name || '';
  const P = new Painter(pdf, 'fr'); const bx = (x) => x; const put = (str, x, y, w, o = {}) => P.text(str, x, y, { width: w, ...o });
  const sellerLines = [[seller.address, [seller.postalCode, seller.governorate].filter(Boolean).join(' ')].filter(Boolean).join(', '), [seller.phone && `Tél : ${seller.phone}`, seller.email].filter(Boolean).join(' · '), seller.taxId && `MF : ${seller.taxId}`].filter(Boolean).join('\n');
  const frame = { pdf, P, put, bx, L, R, W, branding: { ...settings.branding, accentColor: accent }, accent, GREY, INK, docTitle: title, numberText: `Édité le ${dateFr(today)}`, seller, sellerName, sellerLines, T: { page: 'Page', mf: 'MF', rc: 'RC', tel: 'Tél' } };
  let y = drawHeader(frame);

  // Tiers, devise, période
  const [[p]] = await pool.query(`SELECT * FROM ${side === 'client' ? 'clients' : 'suppliers'} WHERE id = ?`, [party.id]);
  text(side === 'client' ? 'CLIENT' : 'FOURNISSEUR', L, y, { size: 7.5, bold: true, color: GREY, width: 250 });
  text(party.name, L, y + 11, { size: 11, bold: true, width: 300 });
  const sub = [p?.address, p?.tax_id && `MF : ${p.tax_id}`].filter(Boolean).join('\n'); if (sub) text(sub, L, y + 26, { size: 8.5, color: '#374151', width: 300 });
  text('DEVISE', R - 200, y, { size: 7.5, bold: true, color: GREY, width: 200, align: 'right' }); text(st.currency, R - 200, y + 11, { size: 11, bold: true, width: 200, align: 'right' });
  text(periodLabel(from, to), R - 250, y + 28, { size: 8.5, color: '#374151', width: 250, align: 'right' });
  y += 62;

  const cols = [{ k: 'd', t: 'Date', x: L, w: 58 }, { k: 't', t: 'Type', x: L + 58, w: 62 }, { k: 'p', t: 'Pièce', x: L + 120, w: 110 }, { k: 'c', t: 'Augmente', x: L + 230, w: 95, r: true }, { k: 's', t: 'Diminue', x: L + 325, w: 95, r: true }, { k: 'b', t: 'Solde', x: L + 420, w: 95, r: true }];
  const head = () => { pdf.rect(L, y, W, 20).fill('#f3f4f6'); for (const c of cols) text(c.t.toUpperCase(), c.x + 4, y + 6, { size: 7.5, bold: true, color: GREY, width: c.w - 8, align: c.r ? 'right' : 'left' }); y += 24; };
  head();
  const row = (v, { bold = false, fill = null } = {}) => {
    const piece = hOf(v.p, cols[2].w - 8, 8.5, bold); const h = Math.max(piece, 11) + 8;
    if (y + h > BOTTOM - 70) { pdf.addPage(); y = 40; head(); }
    if (fill) pdf.rect(L, y, W, h).fill(fill);
    for (const c of cols) text(v[c.k], c.x + 4, y + 4, { size: 8.5, bold, width: c.w - 8, align: c.r ? 'right' : 'left' });
    y += h; pdf.moveTo(L, y).lineTo(R, y).lineWidth(0.5).strokeColor('#e5e7eb').stroke();
  };
  row({ d: '', t: 'Solde initial', p: '', c: '', s: '', b: fmt(st.opening) }, { bold: true, fill: '#f9fafb' });
  for (const l of st.lines) row({ d: dateFr(l.date), t: TYPE[l.type], p: l.supplierRef ? `${l.ref} (${l.supplierRef})` : l.ref, c: Number(l.charge) ? fmt(l.charge) : '', s: Number(l.settlement) ? fmt(l.settlement) : '', b: fmt(l.balance) });
  if (!st.lines.length) { y += 6; text('Aucune opération sur cette période.', L, y, { size: 9, color: GREY, width: W }); y += 18; }
  const sum = (k) => st.lines.reduce((s, l) => s + Math.round(Number(l[k]) * 1000), 0) / 1000;
  row({ d: '', t: 'Totaux', p: '', c: fmt(sum('charge')), s: fmt(sum('settlement')), b: '' }, { bold: true, fill: '#f3f4f6' });
  if (y + 60 > BOTTOM) { pdf.addPage(); y = 40; }
  y += 10;
  const due = Number(st.closing); const label = side === 'client' ? (due > 0 ? 'Le client nous doit' : due < 0 ? 'Nous devons au client' : 'Compte soldé') : (due > 0 ? 'Nous devons au fournisseur' : due < 0 ? 'Le fournisseur nous doit' : 'Compte soldé');
  pdf.roundedRect(R - 260, y, 260, 40, 5).fill(accent);
  text(label.toUpperCase(), R - 250, y + 7, { size: 7.5, bold: true, color: '#ffffff', width: 240 }); text(`${fmt(Math.abs(due))} ${st.currency}`, R - 250, y + 19, { size: 13, bold: true, color: '#ffffff', width: 240, align: 'right' });
  y += 54; text(NOTE, L, y, { size: 7.5, color: GREY, width: W });

  const range = pdf.bufferedPageRange();
  for (let i = 0; i < range.count; i++) { pdf.switchToPage(range.start + i); drawFooter(frame, i, range.count); }
  pdf.end();
  return done;
}
