# 9AM — Sauvegarde, test de restauration et surveillance de disponibilité

## 1. Ce que protège la base managée, et ce qu'elle ne protège pas
TiDB Cloud fait des sauvegardes automatiques quotidiennes (doc TiDB Cloud : https://docs.pingcap.com/tidbcloud/backup-and-restore-serverless/, consultée le 07/12/2026) :
- offre **Starter gratuite : conservation de 1 jour seulement** ; avec une limite de dépenses > 0 : 1 à 30 jours (défaut 14) ; offre **Essential** : 1 à 30 jours ;
- la restauration se fait **vers une nouvelle instance** (pas « en place »), et les utilisateurs/droits ne sont pas restaurés ;
- les sauvegardes manuelles ne sont disponibles qu'en Essential.

**À vérifier dans votre console TiDB Cloud** (je n'y ai pas accès) : votre offre, la durée de conservation affichée, et que les sauvegardes quotidiennes apparaissent bien.
Conclusion : tant que vous êtes sur l'offre gratuite, **une panne ou une erreur découverte après plus d'un jour est irrécupérable** avec la seule sauvegarde automatique. D'où une sauvegarde indépendante, conservée chez vous.

## 2. Sauvegarde indépendante (depuis votre PC Windows)
Prérequis : client MySQL installé (`mysqldump` et `mysql` dans le PATH, ou `MYSQLDUMP_PATH` / `MYSQL_PATH`).
Fichier `server/.env` (local, jamais dans Git) avec les accès TiDB et `DB_SSL=true`. Le certificat est vérifié (`--ssl-mode=VERIFY_IDENTITY`) ; client MariaDB : définir `MYSQL_SSL_ARGS=--ssl --ssl-verify-server-cert`.

```powershell
cd server
npm run backup            # -> backups/<base>_AAAAMMJJ_HHMMSS.sql.gz
```
- Planification : Planificateur de tâches Windows, chaque nuit ou au minimum 2 fois par semaine : `cmd /c "cd /d D:\MH DIGITAL SOLUTION\Solutions\MHFac\server && npm run backup"`.
- **Copiez le fichier hors de votre PC** (disque externe ou stockage en ligne **à accès restreint**). Il contient les données de vos clients : ne le partagez pas et ne l'envoyez jamais par e-mail ni sur GitHub. `.gitignore` exclut désormais `backups/`, `*.sql`, `*.sql.gz`.
- Conservation : 14 jours par défaut (`BACKUP_RETENTION_DAYS`).

## 3. Test de restauration (la preuve que la sauvegarde sert à quelque chose)
```powershell
npm run verify-restore                       # dernière sauvegarde de backups/
npm run verify-restore -- backups\xxx.sql.gz # un fichier précis
```
Le script : crée une base jetable `<base>_verif_AAAAMMJJ_HHMMSS` (jamais la vraie), y rejoue le fichier, contrôle (tables, migrations, nombre de lignes comparé à la base source en **lecture seule**, lignes orphelines, numéros de facture en double), puis supprime la base jetable. Code de sortie ≠ 0 si un contrôle échoue ; avertissement si la sauvegarde a plus de 2 jours (`--max-age-days`).
- Les écarts de nombre de lignes avec la base source sont **normaux** si l'application a travaillé depuis la sauvegarde : ils sont signalés en avertissement.
- Droit requis : créer/supprimer des bases `<base>_verif_*`. Le compte root de TiDB Cloud Starter convient ; sinon accordez-le : `GRANT ALL ON \`<base>\_verif\_%\`.* TO 'utilisateur'@'%';`.
- À lancer **après chaque changement important de schéma** (nouvelle migration) et au minimum **une fois par mois**. Notez le résultat dans le tableau ci-dessous.

Vérifié ici (environnement de test MariaDB) : sauvegarde de 8,8 Mo, 83 tables, 32 migrations, mêmes nombres de lignes que la source, base jetable supprimée ; une sauvegarde tronquée est refusée. **Reste à faire par vous** : le même exercice avec vos accès TiDB Cloud (je n'ai jamais vos identifiants et ne les demande pas).

| Date | Fichier testé | Résultat | Remarques |
|---|---|---|---|
| | | | |

## 4. Restauration réelle (incident)
1. Ne pas paniquer, ne rien supprimer. Noter l'heure de l'incident.
2. **Choisir** : la sauvegarde automatique TiDB Cloud (restauration vers une nouvelle instance, si elle est assez récente) ou votre dernier fichier `.sql.gz`.
3. Créer une **nouvelle** base/instance, y restaurer (`DB_NAME=<nouvelle base> npm run restore -- <fichier> --yes`), contrôler avec `npm run verify-restore -- <fichier>`.
4. Mettre à jour les variables `DB_*` sur Render vers la nouvelle base, redéployer, tester `/api/v1/health`, puis une connexion et une facture existante.
5. Prévenir les clients concernés si des données récentes sont perdues (écart entre l'incident et la sauvegarde).

## 5. Surveillance de disponibilité
Deux niveaux complémentaires :

**a) Surveillance EXTERNE (indispensable, à créer par vous)** : un service extérieur interroge MHFac toutes les 5 minutes et vous écrit si ça ne répond pas. Un serveur arrêté ne peut pas s'envoyer d'alerte lui-même. Par exemple UptimeRobot (offre gratuite, vérification toutes les 5 min, à confirmer sur leur site) ou BetterStack :
1. Créer un compte, ajouter un moniteur **« Keyword »** sur `https://mhfac.onrender.com/api/v1/health`, mot-clé `"status":"ok"` (la sonde répond 503 si la base est en panne).
2. Ajouter un second moniteur « HTTP(s) » sur `https://mhfac.vercel.app` (ou votre domaine `mhfac.mh-digital-solution.com`) pour le site.
3. Contact d'alerte : votre e-mail (et si possible un second canal, SMS/Telegram).
4. Si l'hébergement Render est sur l'offre gratuite, le service s'endort : un moniteur sur `/api/v1/health/live` toutes les 5 min le garde éveillé sans solliciter la base.
5. Tester : mettre le moniteur en pause puis le réactiver n'est pas un test ; vérifiez plutôt la réception de l'e-mail de test du service.

**b) Alerte interne (ajoutée dans le code) avec `ALERT_EMAIL`** :
- Si la base ne répond plus alors que l'API est vivante, la sonde `/health` envoie **un e-mail à `ALERT_EMAIL`** après 2 sondes ratées de suite, un rappel toutes les 6 h, puis un message « retour à la normale » (`core/uptime-alert.js`).
- `ALERT_EMAIL` reçoit déjà les erreurs 500 (1 par heure et par type). **À renseigner sur Render** avec votre adresse.
- Limite : cette alerte n'existe que si la sonde est appelée régulièrement (donc grâce au moniteur externe), et seulement si l'API tourne.

## 6. Tests
`backup_verify.test.js` (sauvegarde réelle → restauration jetable → contrôles ; sauvegarde tronquée refusée ; absence de fichier) et `uptime_alert.test.js` (2 sondes, un seul e-mail, rappel 6 h, retour à la normale, sans ALERT_EMAIL).
