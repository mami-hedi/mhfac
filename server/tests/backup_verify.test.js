import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// Test de bout en bout : sauvegarde réelle -> restauration dans une base jetable -> contrôles. Ignoré si mysqldump/mysql
// ne sont pas installés ou si l'utilisateur de test ne peut pas créer de base (le script l'explique alors).
const has = (bin) => spawnSync(bin, ['--version'], { encoding: 'utf8' }).status === 0;
const run = (script, args, extra = {}) => spawnSync(process.execPath, [`scripts/${script}`, ...args], { encoding: 'utf8', env: { ...process.env, ...extra } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mhfac-bk-'));
const can = has('mysqldump') && has('mysql');

test('sauvegarde puis test de restauration : base jetable créée, contrôlée, supprimée', { skip: !can && 'mysqldump / mysql absents' }, () => {
  const b = run('backup.js', [], { BACKUP_DIR: dir }); assert.equal(b.status, 0, b.stderr);
  const v = run('verify-restore.js', [], { BACKUP_DIR: dir });
  if (/droits insuffisants/.test(v.stdout)) return; // compte de test sans CREATE DATABASE : cas géré et expliqué par le script
  assert.equal(v.status, 0, v.stdout + v.stderr);
  assert.match(v.stdout, /RESTAURATION VÉRIFIÉE/); assert.match(v.stdout, /base jetable supprimée/);
});

test('une sauvegarde tronquée est détectée comme inutilisable (jamais « vérifiée »)', { skip: !can && 'mysqldump / mysql absents' }, () => {
  const f = fs.readdirSync(dir).find((x) => x.endsWith('.sql.gz')); assert.ok(f);
  const buf = fs.readFileSync(path.join(dir, f)); const bad = path.join(dir, `${f.replace('.sql.gz', '')}_tronque.sql.gz`);
  fs.writeFileSync(bad, buf.subarray(0, Math.floor(buf.length * 0.5)));
  const v = run('verify-restore.js', [bad, '--no-source'], { BACKUP_DIR: dir });
  assert.notEqual(v.status, 0); assert.doesNotMatch(v.stdout, /RESTAURATION VÉRIFIÉE/); assert.match(v.stdout, /ÉCHEC/);
});

test('sans fichier de sauvegarde : message clair, code ≠ 0', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'mhfac-empty-'));
  const v = run('verify-restore.js', [], { BACKUP_DIR: empty }); assert.notEqual(v.status, 0); assert.match(v.stderr, /Aucune sauvegarde trouvée/);
});
