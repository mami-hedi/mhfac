// Lecture locale et GRATUITE d'un document : aucun service externe, rien ne quitte le serveur.
//  - PDF avec couche texte (la plupart des factures numériques) : texte extrait directement avec pdf.js (fiable).
//  - PDF scanné ou image : OCR avec Tesseract (tesseract.js, langue française embarquée, fonctionne hors ligne).
import { createRequire } from 'node:module';
import path from 'node:path';
import { createWorker } from 'tesseract.js';
import { preparePhoto } from './imageprep.js';
import { parseInvoiceText } from './parse.js';
import { HttpError } from '../../utils/httpError.js';

const require = createRequire(import.meta.url);
const LANG_PATH = path.dirname(require.resolve('@tesseract.js-data/fra/package.json')).replace(/fra$/, '');
const MAX_PAGES = 3;
const OCR_TIMEOUT_MS = 75000; // reste sous le délai maximal des hébergeurs (~100 s) : l'utilisateur reçoit une erreur claire plutôt qu'une coupure

let workerPromise = null; // un seul worker réutilisé (chargement des langues coûteux) ; les OCR sont sérialisés
let queue = Promise.resolve();
async function getWorker() {
  workerPromise ??= createWorker('fra', 1, {
    langPath: path.join(path.dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0'), gzip: true, cachePath: undefined,
  }).then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1' }); return w; }) // 4 = colonne unique de tailles variables : garde les colonnes du tableau
    .catch((e) => { workerPromise = null; throw e; });
  return workerPromise;
}
export async function shutdownOcr() { if (workerPromise) { const w = await workerPromise.catch(() => null); workerPromise = null; await w?.terminate(); } }

// Préparation d'une image avant lecture. Deux variantes, choisies par MESURE (banc de factures de test, voir docs/phase-9AT-lecture-factures.md) :
//  - 'scale' : mise à l'échelle seulement (agrandir le petit texte aide ; retoucher un scan propre le dégrade) ;
//  - 'photo' : cadrage, redressement, suppression des ombres et netteté, pour les photos de téléphone (imageprep.js).
// Au-delà de ~2400 px la mémoire grimpe sans gain (hébergement gratuit : 512 Mo). Si l'image ne peut pas être décodée, on lit l'original.
async function prepareImage(buf, variant = 'scale') {
  if (variant === 'photo') { try { return (await preparePhoto(buf, { sharpen: 1 })).png; } catch { /* repli ci-dessous */ } }
  try {
    const { createCanvas, loadImage } = await import('@napi-rs/canvas');
    const img = await loadImage(buf);
    const scale = img.width < 1350 ? 1800 / img.width : img.width > 2400 ? 2400 / img.width : 1;
    if (scale === 1) return buf;
    const w = Math.round(img.width * scale); const h = Math.round(img.height * scale);
    const canvas = createCanvas(w, h); const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
    return canvas.toBuffer('image/png');
  } catch { return buf; }
}

// Plusieurs lectures successives, on garde la plus COHÉRENTE : la somme des lignes doit retrouver le total HT, et HT + TVA + timbre le TTC.
// On s'arrête dès qu'une lecture est cohérente (la plupart des documents : une seule passe). Au-delà de ~35 s on ne relance plus (délai de l'hébergeur).
const ATTEMPTS = [{ prep: 'scale', psm: '4' }, { prep: 'photo', psm: '6' }, { prep: 'photo', psm: '4' }];
const ATTEMPTS_BUDGET_MS = 35000;
export function scoreReading(text) {
  let out; try { out = parseInvoiceText(text); } catch { return 0; }
  const items = out.lines ?? []; const t = out.totals ?? {}; let score = Math.min(items.length, 10);
  if (out.documentNumber) score += 8; if (out.issueDate) score += 8; if (out.supplier?.taxId) score += 8; if (out.supplier?.name) score += 4;
  if (items.length && t.totalExclTax != null) {
    const sum = items.reduce((a, l) => a + (l.quantity ?? 0) * (l.unitPriceExclTax ?? 0) * (1 - (l.discountPct ?? 0) / 100), 0);
    if (Math.abs(sum - t.totalExclTax) <= 0.011 * items.length + 0.011) score += 100;
  }
  if (t.totalExclTax != null && t.totalInclTax != null && t.totalTax != null && Math.abs(t.totalExclTax + t.totalTax + (t.stampDuty ?? 0) - t.totalInclTax) <= 0.011) score += 50;
  return score;
}
async function readImages(getImages) { // getImages() -> Buffer[] (une page = une image) ; renvoie le meilleur texte
  const t0 = Date.now(); let best = null;
  for (const at of ATTEMPTS) {
    if (best && Date.now() - t0 > ATTEMPTS_BUDGET_MS) break;
    let text = '';
    for (const img of await getImages()) text += `${await ocrImage(await prepareImage(img, at.prep), at.psm)}\n`;
    const score = scoreReading(text); if (!best || score > best.score) best = { text, score };
    if (best.score >= 150) break;
  }
  return best.text;
}

async function ocrImage(png, psm = '4') {
  const run = async () => {
    const w = await getWorker(); await w.setParameters({ tessedit_pageseg_mode: psm });
    let timer;
    try { return (await Promise.race([w.recognize(png), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), OCR_TIMEOUT_MS); })])).data.text; }
    finally { clearTimeout(timer); }
  };
  const p = queue.then(run, run); queue = p.catch(() => {});
  try { return await p; } catch (e) { await shutdownOcr(); throw new HttpError(502, 'EXTRACTION_FAILED', e.message === 'timeout' ? 'La lecture du document a pris trop de temps' : 'La lecture du document a échoué'); }
}

// Reconstitue des lignes de texte à partir des fragments pdf.js (regroupés par ordonnée).
function pageToLines(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str?.trim()) continue; const y = Math.round(it.transform[5]); const x = it.transform[4];
    let row = rows.find((r) => Math.abs(r.y - y) <= 3); if (!row) { row = { y, parts: [] }; rows.push(row); }
    row.parts.push({ x, s: it.str, w: it.width });
  }
  return rows.sort((a, b) => b.y - a.y).map((r) => {
    const parts = r.parts.sort((a, b) => a.x - b.x); let line = ''; let end = null;
    for (const p of parts) { line += (end != null && p.x - end > 6 ? '  ' : end != null && p.x - end > 0.5 ? ' ' : '') + p.s; end = p.x + p.w; }
    return line;
  }).join('\n');
}

// Un seul document à la fois, et le moteur OCR est libéré après chacun (la mémoire de Tesseract ne redescend pas seule : sur un hébergement à 512 Mo,
// elle s'accumulerait scan après scan). Coût : ~1 s de rechargement du moteur au scan suivant.
let docQueue = Promise.resolve();
export function readDocument(args) {
  const run = async () => { try { return await readDocumentNow(args); } finally { await shutdownOcr(); } };
  const p = docQueue.then(run, run); docQueue = p.catch(() => {}); return p;
}

async function readDocumentNow({ buffer, mime }) {
  if (mime !== 'application/pdf') return { text: await readImages(async () => [buffer]), method: 'ocr' };
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  let doc; let loadingTask;
  try { loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 }); doc = await loadingTask.promise; }
  catch { throw new HttpError(422, 'UNREADABLE_FILE', 'Ce PDF est illisible ou protégé par mot de passe'); }
  const n = Math.min(doc.numPages, MAX_PAGES); let text = '';
  for (let i = 1; i <= n; i += 1) { const page = await doc.getPage(i); text += `${pageToLines((await page.getTextContent()).items)}\n`; }
  if (text.replace(/\s/g, '').length >= 40) { await loadingTask.destroy(); return { text, method: 'pdf-text' }; }
  // PDF scanné : on rend chaque page en image (une seule fois), puis lecture (voir readImages)
  const { createCanvas } = await import('@napi-rs/canvas'); const pages = [];
  for (let i = 1; i <= n; i += 1) {
    const page = await doc.getPage(i); const vp = page.getViewport({ scale: 2.2 }); const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, canvas }).promise; pages.push(canvas.toBuffer('image/png'));
  }
  const ocr = await readImages(async () => pages);
  await loadingTask.destroy(); return { text: ocr, method: 'pdf-ocr' };
}
