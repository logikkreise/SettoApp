#!/bin/sh
# Updates the live site to the latest main. Nothing else.
#
# Installed on the server as /usr/local/bin/setto-deploy and run as the
# setto-deploy user. GitHub Actions' SSH key is pinned to this script in
# ~setto-deploy/.ssh/authorized_keys (command="..."), so that key can do
# exactly this and nothing more, whatever command the client asks for.
# See deploy/README.md.
set -eu

SITE=/var/www/setto

cd "$SITE"
git fetch --quiet --prune origin main
# The server never has local changes, so match main exactly.
git reset --quiet --hard FETCH_HEAD
echo "setto deployed: $(git log -1 --format='%h %s')"
