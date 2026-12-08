// TEST DE RESTAURATION : prouve qu'une sauvegarde est réellement exploitable, sans toucher à la base de production.
//   npm run verify-restore                          -> dernière sauvegarde de BACKUP_DIR
//   npm run verify-restore -- backups/xxx.sql.gz    -> un fichier précis
// Options : --max-age-days=2 (alerte si la sauvegarde est plus vieille ; défaut 2), --no-source (ne compare pas à la base source),
//           --keep (garde la base jetable pour l'inspecter ; à supprimer ensuite à la main).
// Étapes : (1) crée une base JETABLE « <DB_NAME>_verif_AAAAMMJJ_HHMMSS » (jamais la vraie), (2) y restaure le fichier,
// (3) contrôle tables, migrations, nombres de lignes et cohérences (lignes orphelines, doublons de numéros),
// (4) supprime la base jetable. La base source n'est JAMAIS modifiée (lecture seule). Code de sortie ≠ 0 si un contrôle échoue.
// Droit requis : CREATE/DROP sur les bases « <DB_NAME>_verif_* » (sinon : voir docs/phase-9AM-sauvegarde-surveillance.md).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import mysql from 'mysql2/promise';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { childEnv, clientArgs, need, runSql } from './_db.js';

const args = process.argv.slice(2);
const opt = (n, d) => (args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d);
const noSource = args.includes('--no-source'); const keep = args.includes('--keep');
const maxAgeDays = Number(opt('max-age-days', 2));
const dbName = need('DB_NAME');
// Base jetable : sur le serveur de la base (défaut) ou sur un serveur SÉPARÉ si VERIFY_TARGET_HOST est défini (VERIFY_TARGET_PORT/USER/PASSWORD/SSL) :
// c'est le cas dans GitHub Actions (MySQL éphémère), ce qui évite d'écrire quoi que ce soit sur la base de production.
const TP = process.env.VERIFY_TARGET_HOST ? 'VERIFY_TARGET' : 'DB';
const dir = path.resolve(process.env.BACKUP_DIR ?? 'backups');
const failures = []; const warnings = [];
const fail = (m) => { failures.push(m); console.log(`  ✗ ${m}`); };
const warn = (m) => { warnings.push(m); console.log(`  ! ${m}`); };
const okMsg = (m) => console.log(`  ✓ ${m}`);

// 1. Fichier à tester
let file = args.find((a) => !a.startsWith('--'));
if (!file) {
  const all = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith(`${dbName}_`) && f.endsWith('.sql.gz')).sort() : [];
  if (!all.length) { console.error(`Aucune sauvegarde trouvée dans ${dir}. Lancez d'abord : npm run backup`); process.exit(1); }
  file = path.join(dir, all.at(-1));
}
if (!fs.existsSync(file)) { console.error(`Fichier introuvable : ${file}`); process.exit(1); }
const ageDays = (Date.now() - fs.statSync(file).mtimeMs) / 86400000;
console.log(`Sauvegarde testée : ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} Ko, âgée de ${ageDays.toFixed(1)} j)`);

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
const scratch = `${dbName}_verif_${stamp}`;
if (!/^.+_verif_\d{8}_\d{6}$/.test(scratch) || scratch === dbName) { console.error('Nom de base jetable invalide : arrêt par sécurité.'); process.exit(1); }

const connOpts = (database, p = 'DB') => ({
  host: need(`${p}_HOST`), port: Number(process.env[`${p}_PORT`] || 3306), user: need(`${p}_USER`), password: process.env[`${p}_PASSWORD`] ?? '', database, charset: 'utf8mb4', supportBigNumbers: true, bigNumberStrings: true,
  ssl: process.env[`${p}_SSL`] === 'true' ? { rejectUnauthorized: true, ...(process.env[`${p}_SSL_CA`] ? { ca: process.env[`${p}_SSL_CA`].replace(/\\n/g, '\n') } : {}) } : undefined,
});
const tables = async (c, db) => { const [r] = await c.query("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'", [db]); return r.map((x) => x.t).sort(); };
const count = async (c, t) => Number((await c.query(`SELECT COUNT(*) AS n FROM \`${t}\``))[0][0].n);

let created = false; let src = null; let dst = null;
try {
  console.log('\n[1/4] Base jetable');
  await runSql(`CREATE DATABASE \`${scratch}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`, undefined, TP); created = true; okMsg(`créée : ${scratch}`);

  console.log('\n[2/4] Restauration du fichier');
  const child = spawn(process.env.MYSQL_PATH ?? 'mysql', clientArgs(scratch, TP), { env: childEnv(TP), stdio: ['pipe', 'inherit', 'pipe'] });
  let err = ''; child.stderr.on('data', (d) => { err += d; });
  const exited = new Promise((res, rej) => { child.on('error', rej); child.on('close', res); });
  const t0 = Date.now();
  await pipeline(fs.createReadStream(file), zlib.createGunzip(), child.stdin);
  const code = await exited;
  if (code !== 0) throw new Error(`la restauration a échoué : ${err.trim() || `code ${code}`}`);
  okMsg(`fichier décompressé et rejoué sans erreur (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (ageDays > maxAgeDays) warn(`sauvegarde ancienne (${ageDays.toFixed(1)} j > ${maxAgeDays} j) : planifiez-la plus souvent`);

  console.log('\n[3/4] Contrôles');
  dst = await mysql.createConnection(connOpts(scratch, TP));
  const rt = await tables(dst, scratch);
  if (!rt.length) fail('aucune table restaurée'); else okMsg(`${rt.length} tables restaurées`);
  if (!rt.includes('schema_migrations')) fail('table schema_migrations absente'); else okMsg(`${await count(dst, 'schema_migrations')} migrations enregistrées dans la sauvegarde`);

  if (!noSource) {
    src = await mysql.createConnection(connOpts(dbName));
    // Garde-fou : session en lecture seule quand le serveur le permet (TiDB ne gère pas cette option : le script ne fait de toute façon que des SELECT).
    try { await src.query('SET SESSION TRANSACTION READ ONLY'); } catch { /* ignoré */ }
    const st = await tables(src, dbName);
    const missing = st.filter((t) => !rt.includes(t)); const extra = rt.filter((t) => !st.includes(t));
    if (missing.length) warn(`tables de la base source absentes de la sauvegarde (créées après elle ?) : ${missing.join(', ')}`); else okMsg('toutes les tables de la base source sont dans la sauvegarde');
    if (extra.length) warn(`tables présentes seulement dans la sauvegarde : ${extra.join(', ')}`);
    const diffs = []; let same = 0;
    for (const t of st.filter((x) => rt.includes(x))) { const [a, b] = [await count(src, t), await count(dst, t)]; if (a === b) same++; else diffs.push(`${t} (source ${a}, sauvegarde ${b})`); }
    okMsg(`${same} tables avec exactement le même nombre de lignes que la base source`);
    if (diffs.length) warn(`${diffs.length} table(s) ont changé depuis la sauvegarde (normal si la base est en activité) : ${diffs.slice(0, 8).join(' ; ')}${diffs.length > 8 ? ' …' : ''}`);
    for (const t of ['companies', 'users']) if (st.includes(t) && await count(src, t) > 0 && await count(dst, t) === 0) fail(`la table « ${t} » est vide dans la sauvegarde alors qu'elle contient des données en production`);
  } else warn('comparaison avec la base source ignorée (--no-source)');

  // Cohérences internes de la copie restaurée (uniquement si les tables existent)
  const integ = [
    ['invoice_lines', 'lignes de facture sans facture', 'SELECT COUNT(*) AS n FROM invoice_lines l LEFT JOIN invoices i ON i.id = l.invoice_id WHERE i.id IS NULL'],
    ['invoices', 'factures sans entreprise', 'SELECT COUNT(*) AS n FROM invoices i LEFT JOIN companies c ON c.id = i.company_id WHERE c.id IS NULL'],
    ['invoices', 'numéros de facture en double dans une même entreprise', "SELECT COUNT(*) AS n FROM (SELECT company_id, number FROM invoices WHERE number IS NOT NULL GROUP BY company_id, number HAVING COUNT(*) > 1) d"],
    ['payments', 'règlements sans entreprise', 'SELECT COUNT(*) AS n FROM payments p LEFT JOIN companies c ON c.id = p.company_id WHERE c.id IS NULL'],
  ];
  for (const [t, label, sql] of integ) {
    if (!rt.includes(t)) { warn(`contrôle « ${label} » ignoré (table ${t} absente)`); continue; }
    const n = Number((await dst.query(sql))[0][0].n);
    if (n > 0) fail(`${n} ${label}`); else okMsg(`contrôle réussi : 0 ${label}`);
  }
} catch (e) {
  fail(/1044|1142|denied/i.test(e.message) ? `droits insuffisants pour créer la base jetable : ${e.message.split('\n').find((l) => /ERROR/.test(l)) ?? e.message}. Accordez CREATE/DROP sur « ${dbName}_verif_% » ou utilisez un compte administrateur (voir docs/phase-9AM-sauvegarde-surveillance.md)` : e.message);
} finally {
  for (const c of [src, dst]) { try { await c?.end(); } catch { /* ignoré */ } }
  console.log('\n[4/4] Nettoyage');
  if (created && !keep) { try { await runSql(`DROP DATABASE \`${scratch}\``, undefined, TP); okMsg('base jetable supprimée'); } catch (e) { warn(`base jetable NON supprimée (${e.message}) : supprimez « ${scratch} » à la main`); } }
  else if (keep) warn(`--keep : base jetable conservée : ${scratch} (à supprimer ensuite)`);
}
console.log(`\nRésultat : ${failures.length ? 'ÉCHEC' : 'RESTAURATION VÉRIFIÉE'} — ${failures.length} erreur(s), ${warnings.length} avertissement(s)`);
process.exit(failures.length ? 1 : 0);
