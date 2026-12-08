// Aides communes aux scripts de sauvegarde / restauration / vérification (aucun mot de passe en ligne de commande).
import { spawn } from 'node:child_process';

export const need = (k) => { if (!process.env[k]) { console.error(`Variable manquante : ${k}`); process.exit(1); } return process.env[k]; };

// Options de connexion du client mysql / mysqldump. Base managée (TiDB Cloud, Aiven…) : DB_SSL=true -> connexion chiffrée.
//  MYSQL_SSL_ARGS remplace les options TLS par défaut (ex. client MariaDB : "--ssl --ssl-verify-server-cert").
//  MYSQL_EXTRA_ARGS ajoute des options libres à mysqldump UNIQUEMENT (ex. "--column-statistics=0 --set-gtid-purged=OFF") : le client mysql les refuse.
// `prefix` : « DB » (base source, par défaut) ou « VERIFY_TARGET » (serveur jetable distinct pour le test de restauration).
export function clientArgs(dbName, prefix = 'DB', forDump = false) {
  const e = (k) => process.env[`${prefix}_${k}`];
  const a = [`--host=${need(`${prefix}_HOST`)}`, `--port=${e('PORT') || 3306}`, `--user=${need(`${prefix}_USER`)}`, '--default-character-set=utf8mb4'];
  if (e('SSL') === 'true') {
    if (process.env.MYSQL_SSL_ARGS) a.push(...process.env.MYSQL_SSL_ARGS.split(/\s+/).filter(Boolean));
    else { a.push('--ssl-mode=VERIFY_IDENTITY'); if (process.env.DB_SSL_CA_FILE) a.push(`--ssl-ca=${process.env.DB_SSL_CA_FILE}`); }
  }
  if (forDump && process.env.MYSQL_EXTRA_ARGS) a.push(...process.env.MYSQL_EXTRA_ARGS.split(/\s+/).filter(Boolean));
  if (dbName) a.push(dbName);
  return a;
}
export const childEnv = (prefix = 'DB') => ({ ...process.env, MYSQL_PWD: process.env[`${prefix}_PASSWORD`] ?? '' });

// Exécute une requête SQL via le client mysql (utile pour CREATE/DROP DATABASE) ; renvoie la sortie texte.
export function runSql(sql, dbName, prefix = 'DB') {
  return new Promise((resolve, reject) => {
    const c = spawn(process.env.MYSQL_PATH ?? 'mysql', [...clientArgs(dbName, prefix), '--batch', '--skip-column-names', '-e', sql], { env: childEnv(prefix), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; let err = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; });
    c.on('error', reject);
    c.on('close', (code) => (code === 0 ? resolve(out.trim()) : reject(new Error(err.trim() || `mysql a échoué (code ${code})`))));
  });
}
