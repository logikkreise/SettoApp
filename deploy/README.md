# Deploying Setto to setto.logikkreise.de

Setto is a static site: nginx serves a git checkout of this repository from `/var/www/setto`, over HTTPS with a Let's Encrypt certificate. There is no build step and nothing runs on the server besides nginx.

Written for Ubuntu 22.04/24.04 with nginx already installed. Run the commands as your normal user with sudo rights; each block can be pasted as a whole.

## 1. DNS

At your DNS provider, add a record for the subdomain pointing at the server:

| Type | Name    | Value                     |
|------|---------|---------------------------|
| A    | `setto` | your server's IPv4 address |
| AAAA | `setto` | your server's IPv6 address (only if the server has one) |

If `logikkreise.de` already points at this server, a `CNAME setto → logikkreise.de.` works too. Check from the server once it has propagated (should print the server's IP):

```sh
dig +short setto.logikkreise.de
```

If the firewall is on, open HTTP and HTTPS:

```sh
sudo ufw status | grep -q active && sudo ufw allow 'Nginx Full'
```

## 2. Get the code onto the server

The repository is private, so the server gets its own read-only deploy key.

```sh
ssh-keygen -t ed25519 -N "" -C "setto deploy $(hostname)" -f ~/.ssh/setto_deploy
cat >> ~/.ssh/config <<'EOF'

Host github-setto
    HostName github.com
    User git
    IdentityFile ~/.ssh/setto_deploy
    IdentitiesOnly yes
EOF
cat ~/.ssh/setto_deploy.pub
```

Copy the printed line into GitHub: [SettoApp → Settings → Deploy keys → Add deploy key](https://github.com/logikkreise/SettoApp/settings/keys/new). Title "server", leave "Allow write access" off. Then clone:

```sh
sudo mkdir -p /var/www/setto
sudo chown "$USER": /var/www/setto
git clone git@github-setto:logikkreise/SettoApp.git /var/www/setto
```

Answer `yes` to GitHub's host key question. This deploys `main`. (Until the app's first pull request is merged, `main` has no app yet; use `git -C /var/www/setto checkout claude/project-thread-0znqfs` meanwhile and switch back with `git -C /var/www/setto checkout main` after merging.)

## 3. HTTPS certificate

nginx refuses to start a site whose certificate doesn't exist yet, so first enable a temporary HTTP-only site that answers Let's Encrypt's check, then get the certificate.

```sh
sudo apt-get install -y certbot
sudo mkdir -p /var/www/letsencrypt
sudo tee /etc/nginx/sites-available/setto.logikkreise.de.conf >/dev/null <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name setto.logikkreise.de;
    location ^~ /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
}
EOF
sudo ln -sf /etc/nginx/sites-available/setto.logikkreise.de.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

sudo certbot certonly --webroot -w /var/www/letsencrypt -d setto.logikkreise.de \
  --deploy-hook "systemctl reload nginx"
```

certbot asks for an email address (expiry warnings) and the terms the first time. It renews automatically through its systemd timer and reloads nginx afterwards.

If you already use certbot's nginx plugin for other sites, that's fine; this site just uses the webroot method so certbot never edits the nginx file.

## 4. Enable the real site

```sh
sudo cp /var/www/setto/deploy/nginx/setto.logikkreise.de.conf /etc/nginx/sites-available/
sudo nginx -t && sudo systemctl reload nginx
```

(The symlink in `sites-enabled` from step 3 already points at this file.) If the server has no IPv6 at all and `nginx -t` complains about `[::]`, delete the two `listen [::]:…` lines from the copied file.

## 5. Check it

```sh
curl -sI https://setto.logikkreise.de/ | head -1                                  # HTTP/2 200
curl -sI https://setto.logikkreise.de/sw.js | grep -i cache-control                # no-cache, no-store, must-revalidate
curl -sI https://setto.logikkreise.de/manifest.webmanifest | grep -i content-type   # application/manifest+json
curl -so /dev/null -w '%{http_code}\n' https://setto.logikkreise.de/.git/config    # 404
```

Then open https://setto.logikkreise.de on the phone and use "Add to Home Screen" (iOS Safari: Share → Add to Home Screen; Android Chrome: menu → Install app).

## Updating later

After a change is merged into `main`:

```sh
git -C /var/www/setto pull --ff-only
```

That's all; no nginx reload is needed. Open apps show an "Update" prompt on their next start, as long as the release bumped `CACHE_VERSION` in `sw.js` (see the main README).

If `deploy/nginx/setto.logikkreise.de.conf` itself changed in that update, also run:

```sh
sudo cp /var/www/setto/deploy/nginx/setto.logikkreise.de.conf /etc/nginx/sites-available/
sudo nginx -t && sudo systemctl reload nginx
```

Test certificate renewal any time with `sudo certbot renew --dry-run`.

## What the nginx config does

- Redirects HTTP to HTTPS; keeps `/.well-known/acme-challenge/` on HTTP for renewals.
- Serves only the app's files (`index.html`, `sw.js`, `manifest.webmanifest`, `css/`, `js/`, `data/`, `icons/`). Everything else in the checkout, such as `.git`, `tests/`, `scripts/`, `deploy/` and `package.json`, returns 404.
- `sw.js` is never cached (`no-store`), so browsers always find a new version. HTML, JS, CSS, JSON and the manifest are revalidated on every load (cheap 304 responses). Icons are cached for a week. Offline use comes from the service worker, not the HTTP cache.
- Sends `.webmanifest` as `application/manifest+json`, which nginx's built-in types lack.
- No fallback to `index.html` for unknown paths: the app uses `#/…` routes, so every page is `/`, and a missing file shows up as a real 404.
- Security headers: HSTS (this host only, not other `logikkreise.de` subdomains), a Content-Security-Policy that allows only this origin plus `blob:`/`data:` images for machine photos, no framing, no referrer. Gzip for text files.

## Moving to another domain later

Workouts are stored in the browser per address. If Setto later moves from `setto.logikkreise.de` to another domain, users start empty there: export a backup on the old address (Settings → Export) and import it on the new one.
