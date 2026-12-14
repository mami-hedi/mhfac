// Préparation d'une PHOTO ou d'un scan avant l'OCR, en JavaScript pur (aucun service externe, pas de dépendance native en plus de @napi-rs/canvas).
// Chaque étape est indépendante, bornée en temps/mémoire, et abandonne sans bruit si elle n'est pas sûre d'elle (on lit alors l'image telle quelle) :
//  1. cadrage : on retire le fond (table, mur…) autour de la feuille ;
//  2. redressement : correction d'une inclinaison de quelques degrés (profil de projection des lignes de texte) ;
//  3. éclairage : on supprime l'ombre / le dégradé de lumière (division par le fond flou) pour que le texte ait le même contraste partout.
// Mesuré sur le banc d'essai de factures synthétiques (voir docs/phase-9AT-lecture-factures.md) ; ne modifie jamais le fichier d'origine conservé.
const MAX_SIDE = 2400;

function integral(g, w, h) { const I = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y += 1) { let row = 0; for (let x = 0; x < w; x += 1) { row += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } } return I; }
function boxBlur(g, w, h, r) {
  const I = integral(g, w, h); const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) { const y0 = Math.max(0, y - r); const y1 = Math.min(h, y + r + 1); for (let x = 0; x < w; x += 1) { const x0 = Math.max(0, x - r); const x1 = Math.min(w, x + r + 1); out[y * w + x] = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); } }
  return out;
}
function otsu(vals) { const hist = new Float64Array(256); for (const v of vals) hist[Math.max(0, Math.min(255, v | 0))] += 1; let total = vals.length; let sum = 0; for (let i = 0; i < 256; i += 1) sum += i * hist[i]; let wB = 0; let sB = 0; let best = 0; let thr = 128; for (let t = 0; t < 256; t += 1) { wB += hist[t]; if (!wB) continue; const wF = total - wB; if (!wF) break; sB += t * hist[t]; const d = (sB / wB - (sum - sB) / wF); const between = wB * wF * d * d; if (between > best) { best = between; thr = t; } } return thr; }

function toGray(data, n) { const g = new Float32Array(n); for (let i = 0; i < n; i += 1) g[i] = 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2]; return g; }

// Cherche la feuille : plus grande zone claire de l'image réduite ; renvoie un rectangle (en pixels de l'image d'origine) ou null.
export function findPaperBox(g, w, h) {
  const f = 8; const cw = Math.max(1, Math.floor(w / f)); const ch = Math.max(1, Math.floor(h / f)); const c = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) { let s = 0; for (let dy = 0; dy < f; dy += 1) for (let dx = 0; dx < f; dx += 1) s += g[(y * f + dy) * w + x * f + dx]; c[y * cw + x] = s / (f * f); }
  const thr = otsu(c); const bright = new Uint8Array(cw * ch); for (let i = 0; i < c.length; i += 1) bright[i] = c[i] > thr ? 1 : 0;
  // un texte dense (grille de tableau) crée des « trous » sombres : on comble par fermeture (dilatation puis érosion 3×3)
  const dil = (a) => { const o = new Uint8Array(a.length); for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) { let v = 0; for (let dy = -1; dy <= 1 && !v; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const yy = y + dy; const xx = x + dx; if (yy >= 0 && yy < ch && xx >= 0 && xx < cw && a[yy * cw + xx]) { v = 1; break; } } o[y * cw + x] = v; } return o; };
  const ero = (a) => { const o = new Uint8Array(a.length); for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) { let v = 1; for (let dy = -1; dy <= 1 && v; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const yy = y + dy; const xx = x + dx; if (yy < 0 || yy >= ch || xx < 0 || xx >= cw || !a[yy * cw + xx]) { v = 0; break; } } o[y * cw + x] = v; } return o; };
  let m = bright; for (let i = 0; i < 2; i += 1) m = dil(m); for (let i = 0; i < 2; i += 1) m = ero(m);
  const seen = new Uint8Array(cw * ch); let best = null;
  for (let s = 0; s < m.length; s += 1) {
    if (!m[s] || seen[s]) continue; const stack = [s]; seen[s] = 1; let count = 0; let x0 = cw; let x1 = 0; let y0 = ch; let y1 = 0;
    while (stack.length) { const p = stack.pop(); const px = p % cw; const py = (p - px) / cw; count += 1; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = px + dx; const ny = py + dy; if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue; const q = ny * cw + nx; if (m[q] && !seen[q]) { seen[q] = 1; stack.push(q); } } }
    if (!best || count > best.count) best = { count, x0, x1, y0, y1 };
  }
  if (!best) return null;
  const area = (best.x1 - best.x0 + 1) * (best.y1 - best.y0 + 1); const frac = area / (cw * ch);
  if (frac > 0.93 || frac < 0.25 || best.count / area < 0.55) return null; // pas de fond à retirer, ou détection douteuse
  const m8 = 2; // marge en cellules
  return { x: Math.max(0, (best.x0 - m8) * f), y: Math.max(0, (best.y0 - m8) * f), w: Math.min(w, (best.x1 + 1 + m8) * f) - Math.max(0, (best.x0 - m8) * f), h: Math.min(h, (best.y1 + 1 + m8) * f) - Math.max(0, (best.y0 - m8) * f) };
}

// Angle d'inclinaison (degrés, −8..8) : celui qui rend les lignes de texte les plus « nettes » (variance maximale du profil de projection).
export function estimateSkew(g, w, h) {
  const f = Math.max(1, Math.round(w / 700)); const sw = Math.floor(w / f); const sh = Math.floor(h / f); const s = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) s[y * sw + x] = g[y * f * w + x * f];
  const bg = boxBlur(s, sw, sh, Math.max(6, Math.round(sw / 25))); const pts = [];
  for (let i = 0; i < s.length; i += 1) if (s[i] < bg[i] * 0.78) pts.push(i % sw, (i / sw) | 0);
  if (pts.length < 800) return 0;
  const n = pts.length / 2; const bins = sh * 2 + 2 * sw;
  const score = (deg) => { const t = (deg * Math.PI) / 180; const sn = Math.sin(t); const cs = Math.cos(t); const hist = new Float64Array(bins); const off = sw; for (let i = 0; i < n; i += 1) { const x = pts[2 * i]; const y = pts[2 * i + 1]; hist[Math.round(y * cs - x * sn + off)] += 1; } let sc = 0; for (let i = 1; i < bins; i += 1) { const d = hist[i] - hist[i - 1]; sc += d * d; } return sc; };
  let bestA = 0; let bestS = score(0);
  for (let a = -8; a <= 8; a += 0.5) { const v = score(a); if (v > bestS) { bestS = v; bestA = a; } }
  for (let a = bestA - 0.5; a <= bestA + 0.5; a += 0.1) { const v = score(a); if (v > bestS) { bestS = v; bestA = a; } }
  return Math.abs(bestA) < 0.3 ? 0 : bestA;
}

// Efface les filets du tableau (traits longs, horizontaux ou verticaux) : Tesseract les prend pour des « blocs » et saute les chiffres qui les touchent.
export function removeRules(f, w, h, dark = 195) {
  const mark = new Uint8Array(w * h); const minH = Math.round(w * 0.05); const minV = Math.round(h * 0.03);
  // un filet est un trait LONG et FIN : on vérifie qu'il y a du blanc de chaque côté (sinon c'est du texte gras ou une ligne de texte collée)
  const scan = (len, count, idx, minLen, side) => {
    for (let a = 0; a < count; a += 1) {
      let run = 0; let gap = 0; let start = 0;
      for (let b = 0; b <= len; b += 1) {
        const isDark = b < len && f[idx(a, b)] < dark;
        if (isDark) { if (!run) start = b; run += 1 + gap; gap = 0; } else if (run && gap < 1 && b < len) gap += 1;
        else { if (run >= minLen) { let thin = 0; for (let k = start; k < b; k += 1) { const p1 = a - side; const p2 = a + side; if (p1 >= 0 && p2 < count && f[idx(p1, k)] > 205 && f[idx(p2, k)] > 205) thin += 1; } if (thin / (b - start) >= 0.7) for (let k = start; k < b; k += 1) mark[idx(a, k)] = 1; } run = 0; gap = 0; }
      }
    }
  };
  scan(w, h, (y, x) => y * w + x, minH, 8); scan(h, w, (x, y) => y * w + x, minV, 8);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { if (mark[y * w + x]) { for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const yy = y + dy; const xx = x + dx; if (yy >= 0 && yy < h && xx >= 0 && xx < w && f[yy * w + xx] < 225) f[yy * w + xx] = 235; } } }
}

export async function preparePhoto(buf, { crop = true, deskew = true, flatten = true, rules = false, sharpen = 0, targetWidth = 2000 } = {}) {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  const img = await loadImage(buf); let w = img.width; let h = img.height; const steps = [];
  const s0 = Math.min(1, MAX_SIDE / Math.max(w, h)); w = Math.round(w * s0); h = Math.round(h * s0);
  let canvas = createCanvas(w, h); let ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
  let data = ctx.getImageData(0, 0, w, h).data; let g = toGray(data, w * h);
  if (crop) { const box = findPaperBox(g, w, h); if (box && box.w > 200 && box.h > 200) { const c2 = createCanvas(box.w, box.h); c2.getContext('2d').drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h); canvas = c2; w = box.w; h = box.h; ctx = canvas.getContext('2d'); data = ctx.getImageData(0, 0, w, h).data; g = toGray(data, w * h); steps.push('crop'); } }
  if (deskew) { const a = estimateSkew(g, w, h); if (a) { const rad = (-a * Math.PI) / 180; const nw = Math.ceil(Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))); const nh = Math.ceil(Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad))); const c2 = createCanvas(nw, nh); const x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, nw, nh); x2.translate(nw / 2, nh / 2); x2.rotate(rad); x2.drawImage(canvas, -w / 2, -h / 2); canvas = c2; w = nw; h = nh; ctx = canvas.getContext('2d'); data = ctx.getImageData(0, 0, w, h).data; g = toGray(data, w * h); steps.push(`deskew${a.toFixed(1)}`); } }
  const sc = targetWidth / w; // échelle finale : le petit texte se lit mal ; au-delà de ~2400 px, la mémoire grimpe sans gain
  if (flatten) {
    const bg = boxBlur(g, w, h, Math.max(15, Math.round(w / 28))); const f = new Float32Array(w * h);
    for (let i = 0; i < w * h; i += 1) f[i] = Math.min(255, (g[i] / Math.max(40, bg[i])) * 235);
    if (rules) { removeRules(f, w, h); steps.push('rules'); }
    if (sharpen) { const bl = boxBlur(f, w, h, 3); for (let i = 0; i < f.length; i += 1) f[i] = f[i] + sharpen * (f[i] - bl[i]); steps.push('sharp'); }
    const out = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i += 1) { const v = Math.max(0, Math.min(255, f[i])); out.data[4 * i] = out.data[4 * i + 1] = out.data[4 * i + 2] = v; out.data[4 * i + 3] = 255; }
    ctx.putImageData(out, 0, 0); steps.push('flatten');
  }
  if (Math.abs(sc - 1) > 0.05 && sc * w <= MAX_SIDE) { const c2 = createCanvas(Math.round(w * sc), Math.round(h * sc)); const x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, c2.width, c2.height); x2.drawImage(canvas, 0, 0, c2.width, c2.height); canvas = c2; steps.push('scale'); }
  return { png: canvas.toBuffer('image/png'), steps };
}
