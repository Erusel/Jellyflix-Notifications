# Jellyflix Notifications

Cloche de notifications des nouveautés. Module de **Jellyflix** pour Jellyfin, chargé par [Jellyflix Core](https://github.com/Erusel/Jellyflix-Core).

- Cloche dans la barre du haut avec pastille (nombre de nouveautés non lues)
- Panneau « Notifications » : films ajoutés, séries avec nouveaux épisodes (regroupés), clic = fiche du titre
- Alerte quand un média arrive pendant que le site est ouvert, notification du navigateur en option
- Vérification toutes les 60 s et au retour sur l'onglet (pour être prévenu hors du site, utiliser le plugin officiel « Webhook »)

## Prérequis

- Jellyfin **10.11** ou **12.x**, client web (navigateur, Jellyfin Media Player…)
- [**Jellyflix Core**](https://github.com/Erusel/Jellyflix-Core) **1.1.0 ou plus** : c'est lui qui charge les scripts de ce module
- le [thème CSS Jellyflix](https://github.com/Erusel/Jellyflix) (une ligne dans *Tableau de bord → Général → CSS personnalisé*)

## Installation

1. *Tableau de bord → Extensions → Dépôts* : ajouter le dépôt Jellyflix

   ```
   https://raw.githubusercontent.com/Erusel/Jellyflix-Repository/main/manifest.json
   ```

2. *Catalogue* : installer **Jellyflix Core** et **Jellyflix Notifications**.
3. Redémarrer Jellyfin, puis recharger la page du navigateur (Ctrl + F5).

Installation à la main : prendre le zip de la [dernière release](https://github.com/Erusel/Jellyflix-Notifications/releases/latest) (le fichier en `.11.zip` pour Jellyfin 10.11, en `.12.zip` pour 12.x), le décompresser dans un dossier du répertoire `plugins` du serveur, redémarrer.

## Réglages

Dans le panneau ⚙ (en bas à droite du site), pour chaque utilisateur :

- Notifications de nouveautés (cloche)

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/Web/800-reglages.js` | option du panneau ⚙ |
| `src/Web/810-notify.js` | la cloche (`window.nfNotifRefresh`) |

Les scripts de `src/Web/` sont intégrés à la DLL ; Jellyflix Core les assemble avec ceux des autres modules, dans l'ordre du numéro qui commence leur nom (tous modules confondus : Core 0xx, Interface 1xx à 4xx et 900, Lecteur 350, Studio 600, Planning 700, Notifications 800).

## Compiler

```sh
dotnet build src/Jellyflix.Notifications.csproj -p:JellyfinVersion=12.0.0    # Jellyfin 12.x  (net10.0)
dotnet build src/Jellyflix.Notifications.csproj -p:JellyfinVersion=10.11.0   # Jellyfin 10.11 (net9.0)
./scripts/package.sh 1.0.0                                   # les deux zips dans dist/
```

Publier une version : compléter `CHANGELOG.md`, puis `git tag v1.0.1 && git push --tags`. GitHub Actions compile les deux variantes et crée la release ; le catalogue [Jellyflix-Repository](https://github.com/Erusel/Jellyflix-Repository) la reprend automatiquement.

## Licence

MIT
