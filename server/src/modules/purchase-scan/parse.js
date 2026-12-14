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
const TOTAL_LINE = /^(?:sous[- ])?total\b|^montant\s*(?:total\s*)?h\.?t|^net\s*h\.?t|^base\s*h\.?t/i;

export function parseInvoiceText(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean);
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
  const mf = all.match(/(?:\bM\.?F\.?|matricule(?:\s+fiscal[e]?)?|\bTVA\s*n[°o]?)\s*:?\s*(\d{6,8})\s*[/\- ]?\s*([A-Z])\b/i);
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
    const TTC_L = /total\s*t\.?t\.?c|net\s*[àa]\s*payer|montant\s*t\.?t\.?c|total\s*g[ée]n[ée]ral|total\s*[àa]\s*payer/i; const HT_L = /(?:total|montant|net|base)\s*(?:h\.?t|hors\s*tva|hors\s*taxe)/i; const TIMBRE_L = /timbre(?:\s+fiscal)?/i;
    if (TTC_L.test(l)) { const v = amountAfter(l, TTC_L); if (v != null) totals.totalInclTax = v; }
    else if (HT_L.test(l)) { const v = amountAfter(l, HT_L); if (v != null && totals.totalExclTax == null) totals.totalExclTax = v; }
    else if (TIMBRE_L.test(l)) { const v = amountAfter(l, TIMBRE_L); if (v != null) totals.stampDuty = v; }
    else if (/retenue\s*(?:[àa]\s*la\s*source)?|\bR\.?S\.?\b\s*\d/i.test(l) && i > footerStart - 1) { const v = lastAmount(l); if (v != null) totals.withholdingAmount = v; }
    else if (/^(?:total\s*)?t\.?v\.?a\b/i.test(l)) { const v = lastAmount(l); const r = l.match(/(\d{1,2}(?:[.,]\d+)?)\s*%/); if (v != null) totals.totalTax = (totals.totalTax ?? 0) + v; if (r) rateFromFooter = rateFromFooter == null || rateFromFooter === toNumber(r[1]) ? toNumber(r[1]) : 'multi'; }
  });
  if (totals.totalTax != null) totals.totalTax = Math.round(totals.totalTax * 1000) / 1000;

  // lignes : entre l'en-tête du tableau et les totaux
  // Ticket / ligne sur deux niveaux : « Désignation » puis « 5 x 1,850  9,250 » → une seule ligne.
  const joinTwoLevel = (arr) => arr.reduce((acc, l) => { if (acc.length && /^\d[\d.,]*\s*[x×*]\s*\d/i.test(l) && !/^\d[\d.,]*\s*[x×*]\s*\d/i.test(acc[acc.length - 1]) && /[A-Za-zÀ-ÿ]{3}/.test(acc[acc.length - 1])) acc[acc.length - 1] += ' ' + l.replace(/\s[x×*]\s/i, ' '); else acc.push(l); return acc; }, []);
  const hdr = lines.findIndex((l) => /d[ée]signation|description|libell[ée]|article|produit/i.test(l) && /(qt[ée]|quantit|prix|p\.?u|montant|total)/i.test(l));
  const end = lines.findIndex((l, i) => i > hdr && ((TOTAL_LINE.test(l) && amountsIn(l).length > 0) || /^base\s*h\.?t\b.*\btaux\b/i.test(l)));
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
    else if (nums.length === 2) { unit = nums[0]; const q = unit ? tot / unit : null; qty = q && Number.isFinite(q) && Math.abs(q * 2 - Math.round(q * 2)) < 1e-6 && q > 0 ? q : null; }
    else { unit = tot; qty = 1; }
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
      if (!desc || !cells.some((c) => !c.endsWith('%')) || !/[A-Za-zÀ-ÿ]{2}/.test(desc)) return null;
      if (/^[A-Z]{0,3}-?\d{2,6}\s+\S/.test(desc) && /r[ée]f|code/i.test(hdrText) && desc.split(' ').length > 2) desc = desc.replace(/^\S+\s+/, ''); // colonne « Réf./Code » conservée dans la désignation → on l'enlève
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
        if (r.ok) return r; best ??= r;
      }
      return best;
    };
    const first = attempt(false); if (first?.ok) return first;
    const second = attempt(true); if (second?.ok) { second.item.fixed = true; return second; }
    const third = attempt(true, true); if (third?.ok) { third.item.fixed = true; return third; }
    return first ?? second;
  };
  const items = []; let lineIssues = 0;
  const unreadLines = []; // lignes du tableau qui contiennent des montants mais n'ont pas pu être lues : montrées à l'utilisateur, jamais perdues en silence
  for (const raw of body) {
    const r = parseLine(raw);
    if (r) { const { fixed, ...it } = r.item; items.push(it); if (fixed) hints.push(`Chiffres corrigés après lecture optique sur « ${it.description.slice(0, 40)} » : vérifiez la ligne`); if (!r.ok) lineIssues += 1; }
    else if (amountsIn(raw).length >= 1 && /[A-Za-zÀ-ÿ0-9]{3}/.test(raw) && !TOTAL_LINE.test(raw) && unreadLines.length < 30) unreadLines.push(raw.replace(/\s+/g, ' ').slice(0, 200));
  }
  if (lineIssues) hints.push(`${lineIssues} ligne(s) dont quantité × prix ne retombe pas sur le montant lu : vérifiez-les`);
  if (unreadLines.length) hints.push(`${unreadLines.length} ligne(s) du tableau n'ont pas pu être lues : elles sont listées sous le tableau, ajoutez-les si ce sont des articles`);
  if (items.length >= 2 && items.filter((i) => /^[A-Z]{1,3}-?\d{2,6}\s+\S/.test(i.description)).length >= Math.ceil(items.length * 0.6)) for (const it of items) it.description = it.description.replace(/^[A-Z]{1,3}-?\d{2,6}\s+(?=\S)/, '');
  const rate = typeof rateFromFooter === 'number' ? rateFromFooter : null;
  for (const it of items) { if (it.taxRatePct == null && rate != null) it.taxRatePct = rate; }
  if (items.some((i) => i.taxRatePct != null) && rate != null && items.length) hints.push('Taux de TVA des lignes à vérifier');
  else if (rate != null && items.length) hints.push('Taux de TVA déduit du pied de facture : à vérifier');
  if (!items.length) hints.push('Les lignes n\'ont pas pu être lues : saisissez-les à partir du document');
  if (rateFromFooter === 'multi') hints.push('Plusieurs taux de TVA : choisissez le taux de chaque ligne');
  return { unreadLines, documentType, supplier: { name, taxId, address, email, phone }, documentNumber, issueDate, dueDate, currency: /\b(?:EUR|€)\b/.test(all) ? 'EUR' : /\b(?:USD|\$)\b/.test(all) ? 'USD' : 'TND', lines: items, totals, notes: null, warnings: hints };
}
