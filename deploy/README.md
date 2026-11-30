# Deploying Setto to setto.logikkreise.de

Setto is a static site: nginx serves a git checkout of this repository from `/var/www/setto`, over HTTPS with a Let's Encrypt certificate. There is no build step and nothing runs on the server besides nginx. Every merge into `main` is deployed automatically by a GitHub Action.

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

The site belongs to its own user, `setto-deploy`. It owns `/var/www/setto` and can update it, and nothing else. GitHub Actions logs in as this user later to deploy automatically (section "Automatic deploys").

```sh
sudo useradd --create-home --shell /bin/sh setto-deploy
sudo mkdir -p /var/www/setto
sudo chown setto-deploy: /var/www/setto
sudo install -m 755 /dev/stdin /usr/local/bin/setto-deploy <<'EOF'
#!/bin/sh
# Updates the live site to the latest main. Nothing else. (Copy of deploy/setto-deploy.sh)
set -eu
cd /var/www/setto
git fetch --quiet --prune origin main
git reset --quiet --hard FETCH_HEAD
echo "setto deployed: $(git log -1 --format='%h %s')"
EOF
```

The repository is private, so the server gets its own read-only **deploy key** for pulling from GitHub. (This key only lets the server read the repo. It is not a login to your server.)

```sh
sudo -u setto-deploy -H sh -c '
  umask 077; mkdir -p ~/.ssh
  ssh-keygen -q -t ed25519 -N "" -C "setto server pull" -f ~/.ssh/github_pull
  printf "Host github-setto\n  HostName github.com\n  User git\n  IdentityFile ~/.ssh/github_pull\n  IdentitiesOnly yes\n" > ~/.ssh/config
  ssh-keyscan -t ed25519 github.com >> ~/.ssh/known_hosts 2>/dev/null
  cat ~/.ssh/github_pull.pub'
```

Copy the printed `ssh-ed25519 …` line into GitHub: [SettoApp → Settings → Deploy keys → Add deploy key](https://github.com/logikkreise/SettoApp/settings/keys/new). Title "server pull", leave "Allow write access" off. Then clone:

```sh
sudo -u setto-deploy -H git clone git@github-setto:logikkreise/SettoApp.git /var/www/setto
```

This deploys `main`. (Until the app and deploy pull requests are merged, `main` has neither the app nor these files; use `sudo -u setto-deploy git -C /var/www/setto checkout claude/project-thread-ae2bjy` meanwhile (the deploy pull request, which includes the app and the `deploy/` folder). Once it is merged, `setto-deploy` always deploys `main`, whichever branch is checked out.)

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

## Automatic deploys

`.github/workflows/deploy.yml` runs the tests on every push to `main` and, if they pass, logs in to the server as `setto-deploy` and runs `/usr/local/bin/setto-deploy`. Its SSH key is pinned to that one script, so even if the key leaked, all it could do is update the site to what is already on `main`: no shell, no other commands, no port forwarding.

**On the server**, create the login key for GitHub Actions and allow it for the script only:

```sh
cd "$(mktemp -d)"
ssh-keygen -q -t ed25519 -N "" -C "github-actions deploy" -f actions_key
echo "command=\"/usr/local/bin/setto-deploy\",restrict $(cat actions_key.pub)" \
  | sudo -u setto-deploy -H sh -c 'cat >> ~/.ssh/authorized_keys; chmod 600 ~/.ssh/authorized_keys'
echo "=== DEPLOY_SSH_KEY ==="; cat actions_key
echo "=== DEPLOY_HOST_KEY ==="; cut -d" " -f1,2 /etc/ssh/ssh_host_ed25519_key.pub
```

**In GitHub**, open [SettoApp → Settings → Secrets and variables → Actions](https://github.com/logikkreise/SettoApp/settings/secrets/actions) and add these repository secrets:

| Secret | Value |
|--------|-------|
| `DEPLOY_HOST` | the address you SSH to, e.g. the server's IP or hostname |
| `DEPLOY_SSH_KEY` | everything printed under `=== DEPLOY_SSH_KEY ===`, from `-----BEGIN` to `-----END OPENSSH PRIVATE KEY-----` |
| `DEPLOY_HOST_KEY` | the line printed under `=== DEPLOY_HOST_KEY ===` (starts with `ssh-ed25519`) |
| `DEPLOY_PORT` | only if SSH isn't on port 22 |

Then delete the private key from the server, since GitHub has it now:

```sh
shred -u actions_key && rm actions_key.pub && cd ~
```

**Try it**: GitHub → Actions → Deploy → Run workflow. The run ends with "setto deployed: <commit>" and a check that the live site serves this version. Before the secrets exist, the workflow passes and just notes that it skipped the deploy.

Things on the server that can block the login:
- `AllowUsers` or `AllowGroups` in `/etc/ssh/sshd_config`: add `setto-deploy`, then `sudo systemctl reload ssh`.
- A firewall that only allows SSH from certain IPs: GitHub's runners use changing addresses, so SSH has to be open to them (key-only login is assumed; check `PasswordAuthentication no`).

## Updating later

With automatic deploys, merging into `main` is all. To deploy by hand (or without the Action):

```sh
sudo -u setto-deploy setto-deploy
```

No nginx reload is needed. Open apps show an "Update" prompt on their next start, as long as the release bumped `CACHE_VERSION` in `sw.js` (see the main README).

Changes to `deploy/nginx/setto.logikkreise.de.conf` or `deploy/setto-deploy.sh` are not applied automatically, because those need root. After such a change:

```sh
sudo cp /var/www/setto/deploy/nginx/setto.logikkreise.de.conf /etc/nginx/sites-available/
sudo nginx -t && sudo systemctl reload nginx
sudo install -m 755 /var/www/setto/deploy/setto-deploy.sh /usr/local/bin/setto-deploy
```

Test certificate renewal any time with `sudo certbot renew --dry-run`.

## What the nginx config does

- Redirects HTTP to HTTPS; keeps `/.well-known/acme-challenge/` on HTTP for renewals.
- Serves only the app's files (`index.html`, `sw.js`, `manifest.webmanifest`, `css/`, `js/`, `data/`, `icons/`). Everything else in the checkout, such as `.git`, `tests/`, `scripts/`, `deploy/` and `package.json`, returns 404.
- `sw.js` is never cached (`no-store`), so browsers always find a new version. HTML, JS, CSS, JSON and the manifest are revalidated on every load (cheap 304 responses). Icons are cached for a week. Offline use comes from the service worker, not the HTTP cache.
- Sends `.webmanifest` as `application/manifest+json`, which nginx's built-in types lack.
- Answers `/apple-touch-icon.png` and its iOS variants (`-precomposed`, `-180x180`) with `icons/setto-apple-touch-180.png`, so iOS never falls back to a grey letter icon.
- No fallback to `index.html` for unknown paths: the app uses `#/…` routes, so every page is `/`, and a missing file shows up as a real 404.
- Security headers: HSTS (this host only, not other `logikkreise.de` subdomains), a Content-Security-Policy that allows only this origin plus `blob:`/`data:` images for machine photos, no framing, no referrer. Gzip for text files.

## Moving to another domain later

Workouts are stored in the browser per address. If Setto later moves from `setto.logikkreise.de` to another domain, users start empty there: export a backup on the old address (Settings → Export) and import it on the new one.
