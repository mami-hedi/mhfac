import LegalLayout, { H, P, UL } from './LegalLayout.jsx';
import { PROVIDERS, PUBLISHER as E } from './legalInfo.js';

const Contact = () => (
  <>
    WhatsApp : <a className="text-brand-700 underline" href={E.whatsappUrl}>{E.whatsapp}</a>{E.email ? <> · e-mail : <a className="text-brand-700 underline" href={`mailto:${E.email}`}>{E.email}</a></> : null}
  </>
);

export function Cgu() {
  return (
    <LegalLayout title="Conditions générales d'utilisation et de vente" current="/legal/cgu">
      <H>1. Objet</H>
      <P>Les présentes conditions régissent l'utilisation de {E.brand}, logiciel en ligne de facturation et de gestion commerciale (devis, factures, avoirs, achats, stock, paiements, trésorerie, retenue à la source), édité par {E.name} ({E.holder}, {E.status.toLowerCase()}), {E.address}. En créant un compte, le client déclare les avoir lues et acceptées.</P>

      <H>2. Définitions</H>
      <UL items={[
        <><strong>Service</strong> : l'application {E.brand}, accessible sur {E.site} et ses sous-domaines.</>,
        <><strong>Client</strong> : l'entreprise ou le professionnel qui crée un espace dans le Service.</>,
        <><strong>Utilisateur</strong> : toute personne que le Client autorise à utiliser son espace (propriétaire, collaborateurs invités).</>,
      ]} />

      <H>3. Accès et compte</H>
      <P>Le Service s'adresse aux professionnels. Le Client garantit l'exactitude des informations fournies à l'inscription et leur mise à jour. Chaque Utilisateur protège ses identifiants (mot de passe personnel, double authentification fortement recommandée) et ne les partage pas. Le Client répond de l'usage fait de son espace par ses Utilisateurs. Les données de chaque entreprise sont isolées de celles des autres entreprises.</P>

      <H>4. Essai gratuit, offres et paiement</H>
      <P>L'inscription donne droit à une période d'essai gratuite, sans carte bancaire. Les offres et leurs prix, exprimés en dinars tunisiens (TND), sont affichés sur la page d'accueil et dans l'application ; les taxes éventuellement applicables sont indiquées sur la facture émise au Client. Les abonnements (mensuels ou annuels) se règlent par virement bancaire, aux coordonnées affichées dans l'application, avec la référence indiquée. L'abonnement est activé après constatation du paiement.</P>
      <P>À la fin de l'essai ou de la période payée, l'application passe en lecture seule : le Client peut consulter et exporter ses données, mais ne peut plus en créer ni en modifier, jusqu'au paiement de l'abonnement.</P>

      <H>5. Durée, résiliation et remboursement</H>
      <P>L'abonnement est conclu pour la période choisie (mois ou année) et n'est pas reconduit automatiquement : il reste actif jusqu'à la fin de la période payée. Le Client peut cesser d'utiliser le Service à tout moment ; il peut demander la fermeture de son espace par message (voir article 15). <strong>Les sommes versées ne sont pas remboursées</strong> ; la période d'essai gratuite permet de tester le Service avant tout paiement.</P>
      <P>L'éditeur peut suspendre ou fermer un espace en cas d'utilisation contraire aux présentes conditions ou à la loi, ou de défaut de paiement, après avertissement, sauf urgence (sécurité du Service, demande d'une autorité).</P>

      <H>6. Utilisation conforme</H>
      <P>Il est interdit d'utiliser le Service à des fins illicites ou frauduleuses, d'y introduire des contenus illégaux, de tenter d'accéder aux données d'autres Clients, de perturber son fonctionnement (attaque, charge anormale, extraction massive automatisée) ou de le revendre sans accord écrit.</P>

      <H>7. Responsabilité du Client sur ses documents et déclarations</H>
      <P>{E.brand} est un outil d'aide à la gestion : il calcule (TVA, FODEC, timbre fiscal, retenue à la source) et met en forme les documents à partir des informations saisies par le Client. <strong>{E.brand} n'est ni une comptabilité certifiée, ni un conseil comptable, fiscal ou juridique.</strong> Le Client reste seul responsable de l'exactitude de ses données, de ses documents (factures, avoirs, bons) et de ses obligations déclaratives ; il les vérifie, si besoin avec son comptable.</P>
      <P>{E.brand} ne dépose aucune déclaration auprès de l'administration. Les fonctions de préparation (par exemple le fichier XML de la retenue à la source destiné à la plateforme TEJ) produisent un fichier que le Client dépose lui-même après vérification ; l'éditeur ne garantit pas son acceptation par l'administration. La facturation électronique officielle n'est pas fournie par le Service à ce jour.</P>

      <H>8. Disponibilité et sauvegardes</H>
      <P>L'éditeur met en œuvre des moyens raisonnables pour assurer l'accès au Service, la surveillance de sa disponibilité et des sauvegardes quotidiennes de la base de données. Il s'agit d'une obligation de moyens : aucune disponibilité continue n'est garantie. Des interruptions peuvent survenir pour maintenance, mise à jour ou incident chez un prestataire d'hébergement. Les sauvegardes ne dispensent pas le Client de conserver ses propres exports et documents.</P>

      <H>9. Données du Client</H>
      <P>Le Client reste propriétaire de toutes les données qu'il saisit (clients, fournisseurs, articles, documents, paiements…). L'éditeur ne les utilise que pour fournir le Service. Le Client peut exporter ses données depuis l'application (listes, rapports, documents) et demander, sur simple message, un export complet ou la suppression de son espace. Le traitement des données personnelles est décrit dans la <a className="text-brand-700 underline" href="/legal/confidentialite">politique de confidentialité</a> ; pour les données de ses propres clients et fournisseurs, le Client est responsable du traitement et l'éditeur agit en tant que sous-traitant technique.</P>

      <H>10. Propriété intellectuelle</H>
      <P>Le Service, son code, son interface, sa marque et sa documentation restent la propriété de l'éditeur. Le Client reçoit, pour la durée de son abonnement, un droit d'usage personnel, non exclusif et non transmissible.</P>

      <H>11. Responsabilité</H>
      <P>Dans les limites permises par la loi, l'éditeur n'est pas responsable des dommages indirects (perte de chiffre d'affaires, de clientèle, pénalités fiscales ou administratives) ni des conséquences d'une donnée ou d'un paramétrage erroné saisi par le Client. Sa responsabilité totale, tous dommages confondus, est limitée aux sommes effectivement payées par le Client au cours des douze mois précédant le fait générateur. Ces limitations ne s'appliquent pas en cas de faute lourde ou de dol.</P>

      <H>12. Force majeure</H>
      <P>L'éditeur n'est pas responsable d'un manquement dû à un événement échappant à son contrôle raisonnable (panne générale d'un prestataire d'hébergement ou de réseau, coupure d'électricité ou de télécommunications, décision d'une autorité, cyberattaque malgré des mesures de protection raisonnables).</P>

      <H>13. Modification des conditions</H>
      <P>Ces conditions peuvent évoluer. Toute modification de fond est annoncée au Client par e-mail ou dans l'application au moins 15 jours avant son entrée en vigueur ; la poursuite de l'utilisation vaut acceptation, et le Client peut sinon cesser d'utiliser le Service. La version en vigueur est datée en haut de cette page.</P>

      <H>14. Droit applicable et litiges</H>
      <P>Les présentes conditions sont soumises au droit tunisien. En cas de différend, les parties cherchent d'abord une solution amiable ; à défaut, les tribunaux compétents de {E.courts} sont seuls compétents, sous réserve des règles impératives de compétence.</P>

      <H>15. Contact</H>
      <P>{E.name} — <Contact /></P>
    </LegalLayout>
  );
}

export function Confidentialite() {
  return (
    <LegalLayout title="Politique de confidentialité" current="/legal/confidentialite">
      <P>Cette politique explique quelles données personnelles {E.brand} traite, pourquoi, avec qui elles sont partagées et quels sont vos droits, conformément à la loi organique tunisienne n° 2004-63 du 27 juillet 2004 relative à la protection des données à caractère personnel.</P>

      <H>1. Qui est responsable ?</H>
      <UL items={[
        <>Pour les <strong>données de compte et d'utilisation</strong> (voir article 2) : {E.name} ({E.holder}), {E.address}, est responsable du traitement.</>,
        <>Pour les <strong>données métier</strong> que le Client saisit (ses propres clients, fournisseurs, factures…) : le Client est responsable du traitement ; {E.name} agit comme sous-traitant technique et ne les traite que pour fournir le Service.</>,
      ]} />

      <H>2. Données traitées et finalités</H>
      <UL items={[
        <><strong>Compte</strong> : nom, adresse e-mail, mot de passe (conservé uniquement sous forme chiffrée irréversible), société, matricule fiscal (facultatif), rôle et droits dans l'espace. Finalité : créer et gérer le compte, fournir le Service.</>,
        <><strong>Sécurité et traçabilité</strong> : journal d'activité (actions réalisées, adresse IP, date), sessions de connexion, tentatives de connexion échouées, double authentification si activée. Finalité : sécuriser les comptes, prévenir la fraude, justifier les opérations.</>,
        <><strong>Messages techniques</strong> : e-mails de confirmation, d'invitation, de rappel d'essai et d'alerte ; journal des erreurs du serveur. Finalité : faire fonctionner et améliorer le Service.</>,
        <><strong>Paiement de l'abonnement</strong> : références de virement et dates. Aucune carte bancaire n'est collectée.</>,
        <><strong>Données métier</strong> saisies par le Client (coordonnées de ses clients et fournisseurs, articles, documents, paiements…) : uniquement pour fournir le Service au Client.</>,
      ]} />
      <P>Ces données ne sont ni vendues, ni louées, ni utilisées à des fins publicitaires. {E.brand} ne contient ni outil de mesure d'audience, ni traceur publicitaire.</P>

      <H>3. Base du traitement</H>
      <P>Le traitement repose sur l'exécution du contrat d'utilisation du Service, sur votre consentement donné à l'inscription, sur les obligations légales (notamment comptables et fiscales du Client) et sur l'intérêt légitime de sécuriser le Service.</P>

      <H>4. Destinataires et prestataires techniques</H>
      <P>Seuls les Utilisateurs autorisés de l'espace du Client accèdent à ses données. L'éditeur n'y accède que pour le support technique demandé par le Client, la maintenance ou une obligation légale. Pour fonctionner, le Service s'appuie sur les prestataires suivants, qui peuvent traiter des données pour notre compte :</P>
      <UL items={PROVIDERS.map(([n, r]) => <><strong>{n}</strong> : {r}.</>)} />
      <P>Un service externe de surveillance de disponibilité interroge seulement une adresse technique de contrôle du Service ; il ne reçoit aucune donnée personnelle.</P>

      <H>5. Transfert hors de Tunisie</H>
      <P>Ces prestataires sont situés ou hébergent des données hors de Tunisie. En vous inscrivant, vous êtes informé de ces transferts et vous y consentez. Les données sont protégées en transit (connexion chiffrée HTTPS) et les sauvegardes sont chiffrées.</P>

      <H>6. Durée de conservation</H>
      <P>Les données sont conservées tant que l'espace est ouvert. Après une demande de suppression, elles sont effacées dans un délai de 30 jours, sous réserve des obligations légales de conservation et des sauvegardes chiffrées, qui disparaissent d'elles-mêmes au bout de 14 jours. Les journaux d'activité et de sécurité peuvent être conservés plus longtemps lorsque la loi ou la sécurité du Service l'exige.</P>

      <H>7. Sécurité</H>
      <P>Mesures mises en œuvre : connexion chiffrée, mots de passe chiffrés de façon irréversible, isolation des données entre entreprises, droits d'accès par rôle, double authentification disponible, journal d'activité, sauvegardes quotidiennes chiffrées avec contrôle de restauration, surveillance de la disponibilité. En cas d'incident de sécurité affectant des données personnelles, l'éditeur informe les Clients concernés dans les meilleurs délais.</P>

      <H>8. Cookies et stockage local</H>
      <P>{E.brand} n'utilise que des éléments techniques indispensables : un cookie de session sécurisé (maintien de la connexion), un cookie « appareil de confiance » (uniquement si vous cochez cette option lors de la connexion avec un code reçu par e-mail ; 30 jours) et un stockage local du navigateur pour la déconnexion après inactivité. Ils ne servent ni à vous suivre, ni à de la publicité, et ne nécessitent donc pas de bandeau de choix.</P>

      <H>9. Vos droits</H>
      <P>Vous pouvez demander l'accès à vos données, leur rectification, leur suppression lorsqu'elles sont inexactes ou traitées illégalement, et vous opposer, pour des motifs légitimes, à leur traitement. Pour les données saisies par un Client dans son espace, adressez-vous d'abord à ce Client. Pour exercer vos droits auprès de l'éditeur : <Contact />. Nous répondons dans un délai de 30 jours. Vous pouvez aussi saisir l'Instance nationale de protection des données personnelles (INPDP).</P>

      <H>10. Modifications</H>
      <P>Cette politique peut évoluer, notamment avec la législation tunisienne sur les données personnelles. La version en vigueur est datée en haut de la page ; les changements de fond sont annoncés dans l'application ou par e-mail.</P>
    </LegalLayout>
  );
}

export function MentionsLegales() {
  return (
    <LegalLayout title="Mentions légales" current="/legal/mentions-legales">
      <H>Éditeur du site et du service</H>
      <UL items={[
        <>{E.brand}, édité par <strong>{E.name}</strong></>,
        <>Responsable : {E.holder} — {E.status}</>,
        ...(E.taxId ? [<>Matricule fiscal : {E.taxId}</>] : []),
        <>Adresse : {E.address}</>,
        <><Contact /></>,
        <>Site : {E.site}</>,
      ]} />
      <H>Directeur de la publication</H>
      <P>{E.holder}.</P>
      <H>Hébergement</H>
      <P>Le site et le service sont hébergés par des prestataires techniques situés hors de Tunisie : voir la liste dans la <a className="text-brand-700 underline" href="/legal/confidentialite">politique de confidentialité</a> (Vercel pour l'interface, Render pour le serveur, TiDB Cloud pour la base de données).</P>
      <H>Propriété intellectuelle</H>
      <P>La marque {E.brand}, le logiciel, les textes, les graphismes et les captures d'écran sont la propriété de {E.name}. Les captures d'écran de la page d'accueil montrent des données de démonstration fictives. Toute reproduction sans autorisation écrite est interdite.</P>
      <H>Nature du service</H>
      <P>{E.brand} est un outil de gestion. Il ne constitue ni une comptabilité certifiée, ni un conseil comptable ou fiscal, et ne dépose aucune déclaration auprès de l'administration.</P>
    </LegalLayout>
  );
}
