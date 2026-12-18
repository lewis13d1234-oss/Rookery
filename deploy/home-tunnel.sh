#!/usr/bin/env bash
# Run Rookery from your own computer and share it for free with a Cloudflare quick tunnel (no account, no card, no port forwarding).
# Needs Node 22+ and cloudflared (https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/).
# The site is online only while this computer and this script are running. The address changes each run.
set -e
cd "$(dirname "$0")/.."
npm install --omit=dev
export PORT=3000 HOST=127.0.0.1 ROOKERY_TRUST_PROXY=1
: "${ROOKERY_ADMIN_USERNAME:?set ROOKERY_ADMIN_USERNAME first, e.g. export ROOKERY_ADMIN_USERNAME=lewis}"
npm start &
SERVER=$!; trap 'kill $SERVER' EXIT
sleep 2
cloudflared tunnel --url http://127.0.0.1:3000
