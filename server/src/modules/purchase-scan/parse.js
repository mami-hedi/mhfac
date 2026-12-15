// Analyse du TEXTE d'une facture fournisseur (issu du PDF ou de l'OCR) par règles : retrouve fournisseur, n°, dates, lignes, totaux.
// C'est une aide à la saisie : le résultat est toujours relu par l'utilisateur et revalidé par normalize().
const AMT = String.raw`-?\d{1,3}(?:[ . ]\d{3})+(?:[.,]\d{1,3})?|-?\d+(?:[.,]\d{1,3})?`;
const AMT_RE = new RegExp(`(?<![\\w/])(${AMT})(?![\\w/])`, 'g');

export function toNumber(s) {
  let t = String(s).replace(/[\s ]/g, '');
  const dots = (t.match(/\./g) ?? []).length; const commas = (t.match(/,/g) ?? []).length;
  if (dots && commas) { const dec = t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.'; t = t.split(dec === ',' ? '.' : ',').join('').replace(dec, '.'); }
  else if (commas > 1 || dots > 1) t = t.replace(/[.,]/g, '');
  else t = t.replace(',', '.');
  const n = Number(t); return Number.isFinite(n) ? n : null;
}
const amountsIn = (line) => [...line.matchAll(AMT_RE)].map((m) => toNumber(m[1])).filter((n) => n != null);
// Montant situé juste après un libellé (« Total TTC : 1 168,197 DT ») ; une phrase qui contient le libellé (« voir total TTC … 30 jours ») n'est pas une ligne de total.
const amountAfter = (line, re) => { const m = line.match(re); if (!m) return null; const rest = line.slice(m.index + m[0].length).replace(/\b(?:DT|TND|TTC|HT|T\.?T\.?C|H\.?T|dinars?)\b\.?/gi, ' '); if (m.index > 25) return null; return lastAmount(rest); }; // le libellé doit être en tête de ligne : « …(voir total TTC)… règlement : 30 jours » n'est pas un total
const lastAmount = (line) => { const a = amountsIn(line.replace(/\d+(?:[.,]\d+)?\s*%/g, ' ')); return a.length ? a[a.length - 1] : null; };

const MONTHS = { janv: 1, janvier: 1, fevr: 2, fevrier: 2, mars: 3, avr: 4, avril: 4, mai: 5, juin: 6, juil: 7, juillet: 7, aout: 8, sept: 9, septembre: 9, oct: 10, octobre: 10, nov: 11, novembre: 11, dec: 12, decembre: 12 };
const MONTH_DATE = String.raw`\d{1,2}(?:er)?\s+(?:janv(?:ier)?|f[ée]vr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?)\.?\s+\d{4}`;
function parseDate(s) {
  const w = s.match(new RegExp(`(\\d{1,2})(?:er)?\\s+([A-Za-zéèûÉ]+)\\.?\\s+(\\d{4})`, 'i'));
  if (w && MONTHS[w[2].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()]) s = `${w[1]}/${MONTHS[w[2].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()]}/${w[3]}`;
  let m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); let y; let mo; let d;
  if (m) [, y, mo, d] = m; else { m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/); if (!m) return null; [, d, mo, y] = m; if (y.length === 2) y = `20${y}`; }
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; const dt = new Date(`${iso}T00:00:00Z`);
  return Number(y) >= 1990 && Number(y) <= 2100 && dt.getUTCMonth() + 1 === Number(mo) && dt.getUTCDate() === Number(d) ? iso : null;
}
const DATE_RE = new RegExp(`\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}|${MONTH_DATE}`, 'i');

const NOT_NAME = /facture|devis|\bavoir\b|bon\s+de|^date|\bpage\b|^t[ée]l|\bfax\b|\bmf\b|matricule|^rue|^avenue|\bbd\b|boulevard|adresse|e-?mail|www\.|\br\.?c\.?\b|original|duplicata|\bclient\b|d[ée]signation|^r[ée]f\b|\bqt[ée]\b|quantit|prix|montant|total/i;
// Fin du tableau : une vraie ligne de total (avec un montant). Une suite d'en-tête coupée par l'OCR (« TVA  Total HT » sans montant) n'en est pas une.
const TOTAL_LINE = /^\W{0,3}(?:sous[- ])?total(?=\b|h\.?t|t\.?t\.?c)|^montant\s*(?:total\s*)?h\.?t|^net\s*h\.?t|^base\s*h\.?t/i;

const KEEP_SHORT = /^(?:ht|dt|tt|tn|n°|no|de|du|le|la|à|a|en|et|au|mf|m\.f\.?|tva|tél|tel|ttc|rc|id|ref|réf|bl|bc|fa|qt|qté|pu|ex|nb|cp)$/i;
// Jetons parasites de 1-2 caractères en début de ligne (bordure du tableau lue « E », « NE y », « : », « É- ») : retirés pour que « TVA (19%) » ou « EL-04512 … » soient reconnus.
const stripLeadJunk = (l) => {
  const toks = l.split(' '); let k = 0;
  while (k < 4 && k < toks.length - 1 && /^[^\s\d°]{1,2}[-;:|\]]?$/.test(toks[k]) && !KEEP_SHORT.test(toks[k].replace(/[-;:|\]]$/, ''))) k += 1;
  return k > 0 && (toks[k] ?? '').length >= 3 ? toks.slice(k).join(' ') : l;
};

export function parseInvoiceText(text, opts = {}) {
  // « 125, 538 » (espace parasite de l'OCR après la virgule) → « 125,538 »
  const lines = String(text).split(/\r?\n/).map((l) => stripLeadJunk(l.replace(/[ \t\u00a0]+/g, ' ').replace(/(\d[,.]) (\d{3})(?!\d)/g, '$1$2').trim())).filter(Boolean);
  const rawLines = String(text).split(/\r?\n/).map((l) => l.replace(/[\t ]+$/g, '').replace(/^[\t ]+/, '')).filter(Boolean); // grands espaces conservés : ils séparent les colonnes d'une même ligne
  const all = lines.join('\n'); const hints = [];

  const head = lines.slice(0, 40).join(' ');
  const isCredit = /\bavoir\b/i.test(head) && !/\bfacture\s+(?:n|d)/i.test(head.replace(/facture d'avoir/i, ''));
  const documentType = isCredit ? 'credit_note' : /facture|invoice/i.test(all) ? 'invoice' : 'unknown';

  // n° du document
  let documentNumber = null;
  for (const l of lines.slice(0, 60)) {
    const m = l.match(/(?:facture|invoice|fact\.?|avoir)\s*(?:n[°ºo]\.?|num[ée]ro|#|:)?\s*:?\s*([A-Z0-9][A-Z0-9\-/_.]{1,30})/i);
    if (m && /\d/.test(m[1]) && !/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(m[1])) { documentNumber = m[1].replace(/[.,;]$/, ''); break; }
  }
  documentNumber ??= all.match(/\bn[°ºo]\s*:?\s*([A-Z0-9][A-Z0-9\-/_.]{2,30})/i)?.[1] ?? null;
  // numéro imprimé seul en en-tête (près d'un code-barres, sans « N° ») : forme FA-2026-0842, hors références de commande/livraison
  documentNumber ??= lines.slice(0, 12).join('\n').match(/(?<![A-Z-])((?!BC|BL|CMD|PO)[A-Z]{1,4}-(?:19|20)\d\d-\d{3,6})\b/)?.[1] ?? null;

  // dates
  let issueDate = null; let dueDate = null;
  for (const l of lines) {
    const d = DATE_RE.test(l) ? parseDate(l.match(DATE_RE)[0]) : null; if (!d) continue;
    if (/[ée]ch[ée]ance|due|r[èe]glement avant|payable/i.test(l)) { dueDate ??= parseDate(l.slice(l.search(/[ée]ch[ée]ance|due|r[èe]glement avant|payable/i)).match(DATE_RE)?.[0] ?? '') ?? d; }
    if (/\bdate\b|[ée]mis|le\s/i.test(l) && !issueDate) { const first = parseDate(l.match(DATE_RE)[0]); if (first && !/^\s*[ée]ch/i.test(l)) issueDate = first; }
  }
  if (!issueDate) { const any = lines.map((l) => (DATE_RE.test(l) ? parseDate(l.match(DATE_RE)[0]) : null)).find(Boolean); if (any) { issueDate = any; hints.push('Date de facture déduite : à vérifier'); } }
  if (dueDate && issueDate && dueDate < issueDate) dueDate = null;

  // fournisseur
  const own = String(opts.ownTaxId ?? '').replace(/\D/g, '').slice(0, 8);
  const MF_RE = /(?:\bM\.?F\.?|matricule(?:\s+fiscal[e]?)?|\bTVA\s*n[°o]?)\s*:?\s*(\d{6,8})\s*[/\- ]?\s*([A-Z])\b/gi;
  let mf = null; let buyerMf = false;
  lines.forEach((l, i) => { for (const m of l.matchAll(MF_RE)) { const inBuyerBlock = lines.slice(Math.max(0, i - 4), i + 1).some((x) => /destinataire|\bclient\b|factur[ée]e?\s*[àa]|adress[ée]e?\s*[àa]|livr[ée]e?\s*[àa]/i.test(x)); if ((own && m[1].startsWith(own)) || inBuyerBlock) { buyerMf = true; continue; } mf ??= m; } });
  if (buyerMf && !mf) hints.push('Matricule fiscal du fournisseur non lu (seul celui du client apparaît) : saisissez-le');
  const taxId = mf ? `${mf[1]}/${mf[2].toUpperCase()}` : null;
  if (mf && mf[1].length !== 7) hints.push('Matricule fiscal : longueur inhabituelle (7 chiffres attendus), vérifiez-le');
  const email = all.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] ?? null;
  const phone = all.match(/(?:t[ée]l\.?|phone|gsm|mob\.?)\s*:?\s*((?:\+?216)?[\d .-]{8,16})/i)?.[1]?.trim() ?? null;
  const tableAt = rawLines.findIndex((l) => /d[ée]signation|description|libell[ée]|article|produit/i.test(l) && /(qt[ée]|quantit|prix|p\.?u|montant|total)/i.test(l));
  const headZone = rawLines.slice(0, Math.min(tableAt > 0 ? tableAt : 14, 14));
  const segments = headZone.flatMap((l) => { const parts = l.split(/ {2,}/).map((x) => x.trim()).filter(Boolean); return parts.length >= 3 && parts.every((x) => !x.includes(' ')) ? [parts.join(' ')] : parts; });
  const name = segments.find((x) => x.length >= 3 && /[A-Za-zÀ-ÿ]{3}/.test(x) && !NOT_NAME.test(x) && !DATE_RE.test(x) && amountsIn(x).length === 0 && !/^[\d\W_]+$/.test(x)) ?? null;
  const address = segments.find((x) => /\b(rue|avenue|av\.|bd|boulevard|route|zone|cité|immeuble|résidence|marché)\b/i.test(x) && x !== name) ?? null;

  // totaux
  const totals = {}; let rateFromFooter = null; const footerStart = lines.findIndex((l) => TOTAL_LINE.test(l) && amountsIn(l).length > 0);
  lines.forEach((l, i) => {
    const TTC_L = /total\s*t\.?t\.?c|(?:^|[^A-Za-z])t\.?t\.?c\s*:|net\s*[àa]\s*payer|montant\s*t\.?t\.?c|total\s*g[ée]n[ée]ral|total\s*[àa]\s*payer/i; const HT_L = /(?:total|montant|net|base)\s*(?:h\.?t|hors\s*tva|hors\s*taxe)/i; const TIMBRE_L = /timbre(?:\s+fiscal)?/i;
    if (TTC_L.test(l)) { const v = amountAfter(l, TTC_L); if (v != null) totals.totalInclTax = v; }
    else if (HT_L.test(l)) { const v = amountAfter(l, HT_L); if (v != null && totals.totalExclTax == null) totals.totalExclTax = v; }
    else if (/remise\s*(?:globale|g[ée]n[ée]rale)/i.test(l)) { const v = lastAmount(l); if (v != null) totals.globalDiscount = Math.abs(v); }
    else if (TIMBRE_L.test(l)) { const v = amountAfter(l, TIMBRE_L); if (v != null) totals.stampDuty = v; }
    else if (/retenue\s*(?:[àa]\s*la\s*source)?|\bR\.?S\.?\b\s*\d/i.test(l) && i > footerStart - 1) { const v = lastAmount(l); if (v != null) totals.withholdingAmount = v; }
    else if (/^(?:total\s*)?t\.?v\.?a\b/i.test(l)) { const v = lastAmount(l); const r = l.match(/(\d{1,2}(?:[.,]\d+)?)\s*%/); if (v != null) totals.totalTax = (totals.totalTax ?? 0) + v; if (r) rateFromFooter = rateFromFooter == null || rateFromFooter === toNumber(r[1]) ? toNumber(r[1]) : 'multi'; }
  });
  if (totals.totalTax != null) totals.totalTax = Math.round(totals.totalTax * 1000) / 1000;

  const references = { order: all.match(/commande\s*(?:client|fournisseur)?\s*(?:n[°o]\.?)?\s*:?\s*([A-Z]{1,4}[-/]?\d[A-Z0-9\-/]{1,18})/i)?.[1] ?? null, delivery: all.match(/bon\s+de\s+livraison\s*(?:n[°o]\.?)?\s*:?\s*([A-Z]{1,4}[-/]?\d[A-Z0-9\-/]{1,18})/i)?.[1] ?? null };
  // lignes : entre l'en-tête du tableau et les totaux
  // Ticket / ligne sur deux niveaux : « Désignation » puis « 5 x 1,850  9,250 » → une seule ligne.
  const joinTwoLevel = (arr) => arr.reduce((acc, l) => { if (acc.length && /^\d[\d.,]*\s*[x×*]\s*\d/i.test(l) && !/^\d[\d.,]*\s*[x×*]\s*\d/i.test(acc[acc.length - 1]) && /[A-Za-zÀ-ÿ]{3}/.test(acc[acc.length - 1])) acc[acc.length - 1] += ' ' + l.replace(/\s[x×*]\s/i, ' '); else acc.push(l); return acc; }, []);
  const DESIG = /d[ée]signation|description|libell[ée]|article|produit/i; const COLS = /(qt[ée]|quantit|prix|p\.?u|montant|total)/i;
  let hdr = lines.findIndex((l) => DESIG.test(l) && COLS.test(l));
  if (hdr < 0) { const i = lines.findIndex((l, k) => DESIG.test(l) && (COLS.test(lines[k - 1] ?? '') || COLS.test(lines[k + 1] ?? '')) && !/:/.test(l)); if (i >= 0) hdr = COLS.test(lines[i + 1] ?? '') ? i + 1 : i; } // « Prix Unitaire  Montant HT » et « Réf.  Désignation » sur deux lignes
  const end = lines.findIndex((l, i) => i > hdr && hdr >= 0 && ((TOTAL_LINE.test(l) && amountsIn(l).length > 0) || /^base\s*h\.?t\b.*\btaux\b/i.test(l)));
  const hdrText = hdr >= 0 ? lines[hdr] : '';
  let body = hdr >= 0 ? lines.slice(hdr + 1, end > hdr ? end : undefined) : [];
  if (hdr < 0) { // en-tête du tableau non reconnu : on prend les lignes « texte + au moins 2 montants » situées avant les totaux
    const firstDate = lines.findIndex((l) => DATE_RE.test(l)); const stop = footerStart >= 0 ? footerStart : lines.length;
    body = joinTwoLevel(lines.slice(firstDate + 1, stop)).filter((l) => amountsIn(l).length >= 2 && !/:/.test(l) && !NOT_NAME.test(l));
    if (body.length) hints.push('En-tête du tableau non reconnu : vérifiez les lignes');
  }
  // Une ligne = description + colonnes numériques (qté, prix, [remise %], [TVA %], total). Un nombre à espace de milliers (« 6 125,000 ») est
  // ambigu avec deux colonnes voisines (« 25  245,000 6 »…) : on essaie toutes les façons de regrouper les jetons et on garde celle où
  // quantité × prix × (1 − remise) = total (voir evalColumns). Aucune valeur n'est inventée : sans lecture cohérente, la ligne reste à vérifier.
  const NUM_TOKEN = new RegExp(`^(${AMT})$`);
  const groupings = (cells) => { // cells : jetons numériques ou « 12% » ; fusion possible de d{1,3} + ddd[,.]d{0,3} (jusqu'à 3 groupes)
    const out = [];
    const rec = (i, acc) => {
      if (i >= cells.length) { out.push(acc); return; }
      let merged = cells[i];
      rec(i + 1, [...acc, { v: merged, merges: 0 }]);
      if (!/^\d{1,3}$/.test(cells[i])) return;
      for (let k = 1; k <= 2 && i + k < cells.length; k++) {
        const nxt = cells[i + k]; if (!/^\d{3}(?:[.,]\d{1,3})?$/.test(nxt)) break;
        merged += nxt; rec(i + k + 1, [...acc, { v: merged, merges: k }]);
        if (!/^\d{3}$/.test(nxt)) break;
      }
    };
    rec(0, []); return out;
  };
  const evalColumns = (desc, cells) => {
    const nums = []; const pcts = [];
    for (const c of cells) { if (c.v.endsWith('%')) pcts.push(toNumber(c.v.replace('%', ''))); else nums.push(toNumber(c.v)); }
    if (nums.some((n) => n == null) || nums.length === 0) return null;
    let qty = null; let unit = null; let disc = 0; const tot = nums[nums.length - 1];
    const close = (v) => Math.abs(v - tot) <= Math.max(0.011, tot * 0.005);
    if (nums.length >= 4 && nums[2] >= 0 && nums[2] <= 100 && close(nums[0] * nums[1] * (1 - nums[2] / 100))) { [qty, unit, disc] = nums; }
    else if (nums.length >= 3) { [qty, unit] = nums.length === 3 ? nums : nums.slice(nums.length - 3); if (Math.abs(qty * unit - tot) > Math.max(0.011, tot * 0.2)) unit = nums[nums.length - 2]; }
    else if (nums.length === 2) { unit = nums[0]; const q = unit ? tot / unit : null; qty = q && Number.isFinite(q) && Math.abs(q - Math.round(q)) < 1e-6 && q > 0 ? q : null; }
    else { if (!(tot > 0)) return null; unit = tot; qty = 1; }
    let tax = null;
    if (pcts.length >= 2) { if (!disc) disc = pcts[pcts.length - 2]; tax = pcts[pcts.length - 1]; }
    else if (pcts.length === 1) { if (!disc && qty != null && unit != null && qty * unit > 0 && !close(qty * unit) && close(qty * unit * (1 - pcts[0] / 100))) disc = pcts[0]; else tax = pcts[0]; }
    const ok = nums.length >= 2 && qty != null && unit != null && close(qty * unit * (1 - disc / 100));
    return { item: { description: desc, quantity: qty, unitPriceExclTax: unit, discountPct: disc, taxRatePct: tax, printedTotal: tot, consistent: ok }, ok };
  };
  const FIX_DIGITS = (t) => (/^[\dOolI.,]+$/.test(t) && (t.match(/\d/g) ?? []).length >= 1 ? t.replace(/[Oo]/g, '0').replace(/[lI]/g, '1') : t);
  const parseLine = (raw0) => {
    const raw = raw0.replace(/\b(?:DT|TND|DINARS?)\b\.?/gi, ' ').replace(/[|¦;!]+/g, ' ').replace(/(\d)\s+%/g, '$1%').replace(/\)(?=\s|$)/g, (m, i, str) => (str.slice(0, i).includes('(') ? m : ' ')).replace(/ {2,}/g, ' ').trim();
    // fixDigits : confusions O→0, l→1 ; repair : virgule décimale perdue par l'OCR (« 12870 » → « 12,870 », « 15 » → « 1,5 »), acceptée seulement si qté × prix × (1 − remise) = total.
    const attempt = (fixDigits, repair = false) => {
      const toks = raw.split(' '); const cells = [];
      while (toks.length > 1) {
        let t0 = toks[toks.length - 1];
        if (/^[\d.,]+[)\]]+[.,]*$/.test(t0) && !((toks.slice(0, -1).join(' ').match(/\(/g) ?? []).length > (toks.slice(0, -1).join(' ').match(/\)/g) ?? []).length)) t0 = t0.replace(/[)\]]+/g, ''); // « 7,900) » (cadre de tableau lu comme parenthèse) mais pas la « ) » qui ferme la désignation
        t0 = t0.replace(/%[)\].,;:]+$/, '%').replace(/[.,:]+$/, ''); const t = fixDigits ? FIX_DIGITS(t0) : t0;
        if (/^\d{1,3}(?:[.,]\d+)?%$/.test(t) || NUM_TOKEN.test(t)) { cells.unshift(t); toks.pop(); } else break;
      }
      let desc = toks.join(' ').replace(/[|_]+/g, ' ').trim();
      if (!desc || !cells.some((c) => !c.endsWith('%')) || !/[A-Za-zÀ-ÿ]{2}/.test(desc) || /^\W{0,3}(?:sous[- ])?total|remise\s*globale|^\W{0,3}t\.?v\.?a\b|\(\s*\d{1,2}\s*%\s*\)\s*:?\s*$|timbre|\bfiscal\b|net\s*[àa]\s*payer/i.test(desc)) return null;
      let best = null;
      const variants = [cells];
      if (repair) {
        const idx = cells.map((c, i) => i).filter((i) => !cells[i].endsWith('%') && /^\d+$/.test(cells[i]) && cells[i].length >= 2 && i < cells.length - 1);
        const opts = idx.map((i) => { const c = cells[i]; const o = [c]; if (c.length >= 4) o.push(`${c.slice(0, -3)},${c.slice(-3)}`); if (c.length <= 3) o.push(`${c.slice(0, -1)},${c.slice(-1)}`); return o; });
        const rec = (k, cur) => { if (k === idx.length) { variants.push(cur); return; } for (const o of opts[k]) { const nx = [...cur]; nx[idx[k]] = o; rec(k + 1, nx); } };
        if (idx.length && idx.length <= 4) rec(0, [...cells]);
      }
      for (const cs of variants) for (const g of groupings(cs).sort((x, y) => y.reduce((a, c) => a + c.merges, 0) - x.reduce((a, c) => a + c.merges, 0))) {
        const r = evalColumns(desc, g); if (!r) continue;
        if (r.ok) return r;
        const merges = g.reduce((a, c) => a + c.merges, 0); const score = (r.item.quantity != null ? 10 : 0) - merges; if (!best || score > best.score) best = { ...r, merges, score };
      }
      return best;
    };
    const first = attempt(false); if (first?.ok) return first;
    const second = attempt(true); if (second?.ok) { second.item.fixed = true; return second; }
    const third = attempt(true, true); if (third?.ok) { third.item.fixed = true; return third; }
    const bestKo = first ?? second; if (!bestKo) return null;
    // Dernier recours : « 4] 245,000 245,000 » (la bordure du tableau lue comme quantité). Quantité = montant ÷ prix si c'est un entier ou une demi-unité : DÉDUIT des chiffres lus, signalé à l'utilisateur.
    const it = bestKo.item; const net = (it.unitPriceExclTax ?? 0) * (1 - (it.discountPct || 0) / 100);
    if (it.unitPriceExclTax > 0 && it.printedTotal > 0 && it.unitPriceExclTax !== it.printedTotal) {
      // quantité (et remise usuelle si elle manque) déduites du montant lu : DÉDUIT des chiffres, signalé à l'utilisateur
      for (const d of [it.discountPct || 0, ...(it.discountPct ? [] : [5, 10, 15, 20, 25, 30])]) {
        const n2 = it.unitPriceExclTax * (1 - d / 100); const q = it.printedTotal / n2; const q2 = Math.round(q * 2) / 2;
        if (q2 > 0 && Math.abs(q - q2) < 0.003 && q2 !== it.quantity && (d === 0 || q2 === Math.round(q2))) return { item: { ...it, quantity: q2, discountPct: d, consistent: true, fixed: true }, ok: true };
      }
    }
    return bestKo;
  };
  const items = []; let lineIssues = 0;
  const unreadLines = []; // lignes du tableau qui contiennent des montants mais n'ont pas pu être lues : montrées à l'utilisateur, jamais perdues en silence
  const CODE = /\b([A-Z]{1,4}-?\d{3,6})\b/;
  const isAnchor = (raw) => /^\S{0,3}\s*[A-Z]{1,4}-\d{3,6}\b/.test(raw);
  const isText = (raw) => amountsIn(raw).length === 0 && /[A-Za-zÀ-ÿ]{3}/.test(raw) && !TOTAL_LINE.test(raw) && !/[:|]/.test(raw) && raw.length <= 90;
  const rows = body.map((raw) => ({ raw, r: parseLine(raw) }));
  const isRow = (x) => x.r || (isAnchor(x.raw) && !isText(x.raw) === false ? false : isAnchor(x.raw));
  const rowIdx = rows.map((x, i) => (x.r || isAnchor(x.raw) ? i : -1)).filter((i) => i >= 0);
  // Désignation sur plusieurs lignes : si du texte précède la 1re ligne chiffrée (cellule centrée verticalement), le texte intercalé entre deux lignes
  // est réparti « fin de l'article précédent / début du suivant » ; sinon (cellule alignée en haut) tout va à la fin de l'article précédent.
  const textBetween = (from, to) => rows.slice(from, to).filter((x) => !x.r && !isAnchor(x.raw) && isText(x.raw)).map((x) => x.raw);
  const lead = rowIdx.length ? Math.min(textBetween(0, rowIdx[0]).length, 2) : 0;
  const extras = rowIdx.map(() => ({ prefix: [], suffix: [] }));
  rowIdx.forEach((ri, k) => {
    const nextI = k + 1 < rowIdx.length ? rowIdx[k + 1] : rows.length; const gap = textBetween(ri + 1, nextI);
    const toNext = k + 1 < rowIdx.length ? Math.min(gap.length, lead) : 0;
    extras[k].suffix = gap.slice(0, gap.length - toNext).slice(0, 2); if (k + 1 < rowIdx.length) extras[k + 1].prefix = gap.slice(gap.length - toNext);
  });
  if (rowIdx.length) extras[0].prefix = textBetween(0, rowIdx[0]).slice(-2);
  rowIdx.forEach((ri, k) => {
    const x = rows[ri]; const ex = extras[k];
    if (x.r) {
      const { fixed, ...it } = x.r.item; let desc = it.description; let reference = null; const cm = desc.match(CODE);
      if (cm) { const before = desc.slice(0, desc.indexOf(cm[1])).trim(); const noise = before === '' || before.split(' ').every((t) => t.length <= 3); if (noise && desc.replace(before, '').replace(cm[1], '').trim().length >= 3) { reference = cm[1]; desc = desc.slice(desc.indexOf(cm[1]) + cm[1].length).replace(/\s+/g, ' ').trim(); } }
      it.description = [...ex.prefix, desc, ...ex.suffix].join(' ').replace(/\s+/g, ' ').trim().slice(0, 500); if (reference) it.reference = reference;
      items.push(it); if (fixed) hints.push(`Chiffres corrigés après lecture optique sur « ${it.description.slice(0, 40)} » : vérifiez la ligne`); if (!x.r.ok) lineIssues += 1;
    } else if (unreadLines.length < 30) unreadLines.push([...ex.prefix, x.raw, ...ex.suffix].join(' ').replace(/\s+/g, ' ').slice(0, 200));
  });
  rows.forEach((x, i) => { if (!x.r && !isAnchor(x.raw) && !isText(x.raw) && amountsIn(x.raw).length >= 1 && /[A-Za-zÀ-ÿ0-9]{3}/.test(x.raw) && !TOTAL_LINE.test(x.raw) && unreadLines.length < 30) unreadLines.push(x.raw.replace(/\s+/g, ' ').slice(0, 200)); });
  if (lineIssues) hints.push(`${lineIssues} ligne(s) dont quantité × prix ne retombe pas sur le montant lu : vérifiez-les`);
  if (unreadLines.length) hints.push(`${unreadLines.length} ligne(s) du tableau n'ont pas pu être lues : elles sont listées sous le tableau, ajoutez-les si ce sont des articles`);
  if (items.length >= 2 && items.filter((i) => /^[A-Z]{1,3}-?\d{2,6}\s+\S/.test(i.description)).length >= Math.ceil(items.length * 0.6)) for (const it of items) it.description = it.description.replace(/^[A-Z]{1,3}-?\d{2,6}\s+(?=\S)/, '');
  const rate = typeof rateFromFooter === 'number' ? rateFromFooter : null;
  for (const it of items) { if (it.taxRatePct == null && rate != null) it.taxRatePct = rate; }
  if (items.some((i) => i.taxRatePct != null) && rate != null && items.length) hints.push('Taux de TVA des lignes à vérifier');
  else if (rate != null && items.length) hints.push('Taux de TVA déduit du pied de facture : à vérifier');
  if (!items.length) hints.push('Les lignes n\'ont pas pu être lues : saisissez-les à partir du document');
  if (rateFromFooter === 'multi') hints.push('Plusieurs taux de TVA : choisissez le taux de chaque ligne');
  return { references, unreadLines, documentType, supplier: { name, taxId, address, email, phone }, documentNumber, issueDate, dueDate, currency: /\b(?:EUR|€)\b/.test(all) ? 'EUR' : /\b(?:USD|\$)\b/.test(all) ? 'USD' : 'TND', lines: items, totals, notes: null, warnings: hints };
}
