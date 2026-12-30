# AEESTI — Portail des membres

Application web de collecte des demandes d'inscription, de validation administrative et de préparation des cartes de membre.

## Fonctionnalités

- Formulaire public : nom, prénoms, identifiant et photo d'identité.
- Envoi des photos dans le bucket privé `photos-identite`.
- Tableau de bord administrateur protégé par Supabase Auth et le rôle `administrateur`.
- Consultation, validation ou rejet des demandes.
- Ajout au registre des membres lors de la validation.
- Recherche des membres et génération d'une carte imprimable avec QR code et espaces de signatures.
- Interface responsive, couleurs AEESTI : bleu `#063B73`, vert `#006B35`, or.

## Base Supabase utilisée

Projet : `AEESTI-MEMBRES`  
URL : `https://gnfkrwgydywkswjekfuy.supabase.co`

Le schéma et le bucket privé ont déjà été créés dans ce projet. Une migration complémentaire sécurise les fonctions d'administration et ajoute la fonction RPC `admin_traiter_demande`.

## Configuration locale

1. Installer Node.js (version LTS).
2. Extraire le ZIP.
3. Copier `.env.example` vers `.env`.
4. Renseigner la clé **publishable** du projet Supabase dans `VITE_SUPABASE_PUBLISHABLE_KEY`.
5. Dans un terminal ouvert dans le dossier du projet :

```bash
npm install
npm run dev
```

Pour vérifier la compilation :

```bash
npm run build
```

Le dossier `dist` est le résultat à publier.

## Créer le premier administrateur

1. Dans Supabase, ouvrir `Authentication` > `Users`.
2. Ajouter un utilisateur avec l'adresse e-mail de l'administrateur et un mot de passe robuste.
3. Copier son `User UID`.
4. Ouvrir `SQL Editor`, coller le contenu de `supabase/first-admin.sql`, remplacer la valeur `REMPLACER-PAR-UUID-AUTH-USER` et exécuter.
5. Se connecter au portail via le bouton « Espace administrateur ».

Ne jamais activer l'inscription publique dans Supabase Auth pour les administrateurs. Le formulaire public du site ne crée pas de compte Auth.

## Déploiement Render (site statique)

Créer un **Static Site** relié au dépôt GitHub contenant ce projet :

- Build command : `npm install && npm run build`
- Publish directory : `dist`
- Environment variables :
  - `VITE_SUPABASE_URL` = `https://gnfkrwgydywkswjekfuy.supabase.co`
  - `VITE_SUPABASE_PUBLISHABLE_KEY` = clé publishable Supabase (pas service_role).

Après ajout des variables, déclencher un nouveau déploiement.

## Sécurité

- Le site utilise uniquement la clé publishable Supabase dans le navigateur.
- Ne jamais utiliser `service_role`, une clé secrète Supabase ou un mot de passe dans le code frontend.
- Les tables et le stockage sont protégés par RLS et les politiques déjà installées dans le projet.
- Les photos sont stockées dans un bucket privé et l'administrateur consulte des URL signées temporaires.
- La validation/rejet est exécutée par une fonction RPC qui vérifie le rôle administrateur.
- Les décisions administratives doivent être faites uniquement depuis un compte admin créé manuellement.

## À personnaliser avant l'ouverture officielle

- Remplacer le monogramme provisoire par le logo officiel AEESTI.
- Confirmer le format officiel de l'identifiant membre.
- Ajouter les mentions de confidentialité et les coordonnées officielles de l'association.
- Tester une demande, son approbation, l'accès à la photo et l'impression de la carte avec un compte administrateur de test.

## Limites connues

- La carte est générée dans une fenêtre d'impression du navigateur ; elle peut être imprimée ou enregistrée en PDF.
- Le QR code contient l'identifiant technique du membre et l'association, mais ne constitue pas à lui seul une preuve cryptographique d'authenticité.
- Aucun paiement, notification WhatsApp ou validation automatique n'est inclus.
