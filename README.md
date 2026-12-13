# Setto

A slim gym log that runs as a Progressive Web App. Pick the machines you use, note how you set them up (seat height, back pad, grip…), log weight and reps or cardio sessions, and see what you did last time. Everything is stored on your device; nothing is sent to a server.

## Features

- **Machine catalog** with 65 Technogym and gym80 machines (`data/catalog.json`), searchable by name, series or muscle, plus favorites.
- **Custom machines** and **custom settings** on any machine (e.g. "Foot plate").
- **Remembers your settings** per machine and pre-fills the last weight and reps. "Copy sets" repeats last time.
- **Strength and cardio**: sets with + / − steppers for strength; speed, level, duration and distance for cardio.
- **Your own photo** of a machine (downscaled, stored in IndexedDB) instead of the drawing.
- **History** of all workouts; past workouts can be edited or deleted.
- **Progress**: an overview with workouts, volume and time per week, your weekly streak, and a trend line for every machine you trained. Each machine has its own chart: top weight, estimated 1RM (Epley) and volume for strength machines; duration, distance, speed and level for cardio. Tap a point for the details. Weights in lb and kg are converted to your unit.
- **Backup**: export everything as one JSON file (optionally with photos), import by merging or replacing.
- **Offline and installable**: a service worker precaches the whole app; add it to the home screen.
- **English, German and Swedish**: follows the browser language, or pick one in Settings. Catalog descriptions, setting names and muscles are translated too; numbers and dates follow the language.
- kg or lb, decimal comma or dot, light and dark mode.

## Stack

Plain HTML, CSS and JavaScript modules. No framework, no build step, no runtime dependencies: the repository root is the website. Data lives in IndexedDB (`js/db.js`, `js/store.js`).

```
index.html            app shell and tab bar
sw.js                 service worker (precache list, cache-first)
manifest.webmanifest  install metadata
css/app.css
js/app.js             router and service worker registration
js/store.js           data model and IndexedDB access
js/backup.js          export / import / merge (pure, unit-tested)
js/catalog.js         catalog + custom machines
js/illustrations.js   machine drawings, one per machine type
js/i18n.js            language detection, t() and locale for Intl formatting
js/i18n/              en.js (reference), de.js, sv.js: UI strings and catalog translations
js/progress.js        progress numbers per machine and per week (pure, unit-tested)
js/chart.js           hand-drawn SVG line, bar and sparkline charts (no library)
js/views/             workout, machines, history, progress, settings
data/catalog.json     machine catalog
```

## Development

```sh
npm start             # http://localhost:8080
npm test              # unit tests (Node 20+)
npm run test:e2e      # browser test with Playwright, if installed
npm run icons         # re-render PNG icons from icons/setto.svg + icons/setto-maskable.svg
```

Service workers need `localhost` or HTTPS.

**Adding text:** put every user-facing string in `js/i18n/en.js` and use `t('key')`; add the same key to `de.js` and `sv.js` (`tests/i18n.test.mjs` fails otherwise, and also checks that every catalog machine, setting and muscle is translated).

**Releasing a change:** bump `CACHE_VERSION` in `sw.js` and `APP_VERSION` in `js/version.js` (a test checks they match). Add any new file to `ASSETS` in `sw.js` (a test checks this too). Users see an "Update" prompt on their next visit.

## Deployment

Live at https://setto.logikkreise.de, served by nginx from a git checkout. Every push to `main` is tested and deployed by `.github/workflows/deploy.yml`. Server setup and updates: [deploy/README.md](deploy/README.md). The nginx site is in `deploy/nginx/`.

## Host your own

Setto is a static site, so any web server that can serve files over HTTPS will do. Nothing runs on the server and no data is stored there; every user's data stays in their own browser.

1. Get the code: `git clone https://github.com/logikkreise/SettoApp.git /var/www/setto` (or download the ZIP from GitHub).
2. Point your web server at that folder. For nginx, start from [`deploy/nginx/`](deploy/nginx/) and change the domain name.
3. Serve it over HTTPS (for example with Let's Encrypt / certbot). Service workers, offline use and "Add to home screen" only work over HTTPS.
4. Send `Cache-Control: no-cache` for `sw.js`, `index.html` and `manifest.webmanifest` so users get updates.
5. To update later: `git -C /var/www/setto pull`.

The full step-by-step setup for Ubuntu with nginx, including automatic deploys from GitHub Actions, is in [deploy/README.md](deploy/README.md).

## Images

Technogym and gym80 product photos can't be used in a public app, so Setto uses its own simple line drawings, one per machine type (`image.key` in the catalog), and lets users add a photo of their own machine, kept on the device. The drawings live in `DRAWINGS` in `js/illustrations.js` (64×64 SVG, stroked with `currentColor`, so they follow the theme). Manufacturer names are used only as plain text to describe the equipment; no logos.

## License

Setto is free software under the [GNU General Public License v3.0 or later](LICENSE). You may run, study, change and share it; if you distribute a modified version, it must be under the same license with its source code available.
