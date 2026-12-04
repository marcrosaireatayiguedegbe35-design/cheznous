# Chez Nous — plateforme de location (Bénin)

Monolithe modulaire TypeScript : API NestJS + MongoDB, site public Next.js (PWA), espace d'administration Next.js.

## Lancer en local

```bash
cp .env.example .env
pnpm install
# MongoDB en replica set (transactions requises par le ledger) :
docker run -d --name plateforme-mongo -p 27017:27017 mongo:7 --replSet rs0 --bind_ip_all
docker exec plateforme-mongo mongosh --quiet --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'localhost:27017'}]})"
export MONGODB_URI='mongodb://localhost:27017/plateforme?replicaSet=rs0&directConnection=true'
pnpm --filter @plateforme/api seed     # quartiers, produits, pages, comptes et annonces de démonstration
pnpm build
# puis, dans trois terminaux : (cd apps/api && node dist/main.js) ; (cd apps/web && npx next start -p 3000) ; (cd apps/admin && npx next start -p 3001)
```

| Site                | URL                            |
| ------------------- | ------------------------------ |
| Site public         | http://localhost:3000          |
| Administration      | http://localhost:3001          |
| API / documentation | http://localhost:4000/api/docs |

Comptes de démonstration (mot de passe de **développement** `Demo#2026pass`, voir `apps/api/src/seed.ts`) :
`+2290190000001` super admin · `…02` modérateur · `…03` finance · `…04` contenu · `…05` support · `…11` particulier · `…12` intermédiaire · `…13` agence.
En développement, le code OTP est affiché à l'écran (prestataire SMS fictif).

## Images : Cloudinary

Par défaut (`MEDIA_PROVIDER=fake`) les photos sont stockées sur disque. Pour utiliser Cloudinary, renseignez dans `.env` (jamais versionné) :

```
MEDIA_PROVIDER=cloudinary
CLOUDINARY_CLOUD_NAME=…
CLOUDINARY_API_KEY=…
CLOUDINARY_API_SECRET=…
```

Fonctionnement (d'après la documentation officielle) : le navigateur demande une signature à `POST /api/v1/media/sign` (SHA-1 sur `allowed_formats`, `public_id`, `timestamp` + secret, valable 1 h), envoie la photo directement à `https://api.cloudinary.com/v1_1/<cloud>/image/upload`, puis appelle `POST /api/v1/media/register` : l'API vérifie que le `public_id` est dans le dossier de l'utilisateur, calcule l'empreinte perceptuelle sur une petite version livrée par Cloudinary et renvoie les URLs `f_auto,q_auto,c_limit,w_…`. Le secret ne quitte jamais le serveur.

Limites connues : pas d'envoi par morceaux (les photos sont compressées côté navigateur sous ~2 Mo ; chaque photo est réessayée 3 fois) ; la doc ne confirme pas la suppression des métadonnées GPS à l'envoi (la compression navigateur les retire) ; `delete` (destroy) est implémenté mais pas encore appelé ; non testé contre le vrai compte (voir ci-dessous).

## E-mail : confirmation du compte et mot de passe oublié (Brevo)

L'adresse e-mail est **obligatoire** à l'inscription. Un code à 6 chiffres (valable 10 minutes) y est envoyé : il confirme la création du compte, et il sert aussi à récupérer le mot de passe (par téléphone ou par e-mail) ainsi qu'à la connexion par code. Un seul compte confirmé par adresse. Les anciens comptes sans e-mail (équipe, démonstration) gardent l'envoi par SMS.

Envoi réel avec [Brevo](https://developers.brevo.com/reference/send-transac-email) : `POST https://api.brevo.com/v3/smtp/email`, clé dans l'en-tête `api-key`. Variables à définir sur l'hébergeur de l'API :

```
EMAIL_PROVIDER=brevo
BREVO_API_KEY=…            # Brevo → SMTP & API → Clés API
BREVO_SENDER_EMAIL=…       # un expéditeur validé dans Brevo (Expéditeurs, domaines et IP dédiées)
BREVO_SENDER_NAME=Chez Nous
```

Sans ces variables en production, l'inscription répond « envoi d'e-mails non activé » (503) plutôt que de faire croire qu'un code est parti. En développement (`EMAIL_PROVIDER=fake`), le code s'affiche à l'écran.

## Courte durée et demandes de réservation

Catégorie « Courte durée » : tarifs à la matinée, à la soirée, à la journée et en forfaits de N jours (`packages/shared/src/short-stay.ts`). Le visiteur envoie une **demande de réservation sans paiement** ; l'hôte l'accepte ou la refuse (24 h, règle `stay_request_ttl_hours`), sinon elle expire. Une matinée et une soirée du même jour sont compatibles ; la journée bloque les deux. L'acceptation est transactionnelle : pas de double réservation, même en cas d'acceptations simultanées. Le numéro de l'autre partie n'est visible qu'après acceptation. Règlement directement entre les parties (R1) : aucun paiement de séjour sur la plateforme.

## Localisation par lien Google Maps

L'annonceur colle le lien Google Maps du bien dans l'assistant de publication (obligatoire pour publier). L'API n'accepte que `google.com/maps`, `maps.google.com` et `maps.app.goo.gl` en https ; un lien court est suivi côté serveur (redirections manuelles, chaque étape revérifiée) puis les coordonnées sont extraites (`packages/shared/src/maps.ts`, testé). La fiche affiche directement la carte Google intégrée, « Itinéraire » et « Ouvrir dans Google Maps ». **Écart assumé avec R20** : pour ces annonces la position exacte est publique ; l'annonceur peut décocher « Afficher la carte » (case cochée par défaut), la fiche n'expose alors plus aucune position.

## Textes à faire relire par le juriste

| Texte                                                                                                                            | Emplacement                                        | Statut                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| « Ne payez jamais avant d'avoir visité le bien. » (R7)                                                                           | `safety.neverPayBeforeVisit`                       | imposé par le cahier des charges                                                        |
| « Courte durée : ne versez aucun acompte à une personne que vous ne pouvez pas identifier ; préférez un règlement à l'arrivée. » | `safety.shortStay`                                 | accepté par le responsable produit à titre provisoire ; **relecture juridique à faire** |
| CGU, confidentialité, mentions légales                                                                                           | pages `cgu`, `confidentialite`, `mentions-legales` | `[TEXTE À FOURNIR PAR LE JURISTE]`                                                      |

Les textes sont dans `packages/shared/src/messages/fr.json`.

## Vérifications

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
# parcours complets avec MongoDB :
TEST_MONGODB_URI='mongodb://localhost:27017/plateforme_test?replicaSet=rs0&directConnection=true' pnpm --filter @plateforme/api test
```

## Organisation

| Chemin            | Rôle                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------- |
| `apps/api`        | NestJS `/api/v1` : comptes, annonces, recherche, contacts, confiance, paiement, admin |
| `apps/web`        | Site public, espace annonceur, espace chercheur                                       |
| `apps/admin`      | Back-office (rôles : super_admin, moderator, support, finance, content_editor)        |
| `packages/shared` | Pays, formats, règles métier pures (R5–R9, R17, R18), i18n — testés                   |
| `packages/ui`     | Design system                                                                         |

## Simplifications connues (à traiter avant production)

- **Prestataires fictifs** : SMS, e-mail, paiement (webhook signé HMAC), captcha. Aucune API réelle n'est inventée ; les implémentations FedaPay/KKiaPay, SMS, Cloudinary seront écrites d'après leur documentation officielle.
- **Médias** : stockage disque local (`apps/api/uploads`). Cloudinary (envoi signé direct, reprise d'envoi) non branché.
- **Reçus** : page HTML imprimable numérotée, pas de PDF.
- **Tâches périodiques** (expiration, relances, alertes, promotions) : `setInterval` toutes les 5 min ; à migrer vers BullMQ/Redis en multi-instances. Limiteur de débit en mémoire (à passer sur Redis).
- **Recherche** : candidats filtrés en base (500 max) puis classés en mémoire ; à valider à 50 000 annonces (objectif < 300 ms).
- **Empreinte d'image** : correspondance exacte de l'aHash (pas de distance de Hamming en base).
- **Admin** : textes en français en dur (à extraire dans les fichiers de traduction).
- **Réconciliation prestataire** : contrôle interne ledger/paiements seulement.
- **Textes juridiques** : `[TEXTE À FOURNIR PAR LE JURISTE]`. Coordonnées des quartiers : indicatives.
- **Hors périmètre ici** : Content-Security-Policy complète, tests Playwright, WCAG audité, mode données réduites, hors-ligne PWA (service worker), import de polygones de quartiers.
