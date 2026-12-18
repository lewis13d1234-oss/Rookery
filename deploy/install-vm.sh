#!/usr/bin/env bash
# One-command Rookery install for any Ubuntu/Debian Linux server (Oracle Cloud Always Free, a spare PC, a Raspberry Pi, any VPS).
#   curl -fsSL https://raw.githubusercontent.com/lewis13d1234-oss/Rookery/main/deploy/install-vm.sh | sudo bash
# It asks 3 questions, then installs Node 22, Rookery, a service that restarts itself, and free HTTPS.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }
REPO="${ROOKERY_REPO:-https://github.com/lewis13d1234-oss/Rookery.git}"
DIR=/opt/rookery
ask() { local v; read -r -p "$1 " v </dev/tty; echo "$v"; }

ADMIN=$(ask "Admin username (the account that becomes owner):")
DOMAIN=$(ask "Your domain name (leave empty to use http on the server IP; a free one: https://www.duckdns.org):")
BREPO=$(ask "Backup repo (e.g. lewis13d1234-oss/rookery-data, empty to skip):")
BTOKEN=""; BKEY=""
if [ -n "$BREPO" ]; then BTOKEN=$(ask "Backup token:"); BKEY=$(ask "Backup key (the same phrase you used before, so old backups can be read):"); fi

apt-get update -y && apt-get install -y curl git ca-certificates gnupg
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs
fi
id rookery >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/rookery rookery
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull --ff-only; else git clone "$REPO" "$DIR"; fi
(cd "$DIR" && npm install --omit=dev)
chown -R rookery:rookery "$DIR"

PORT=3000; [ -n "$DOMAIN" ] || PORT=80
cat > /etc/rookery.env <<ENV
PORT=$([ -n "$DOMAIN" ] && echo 3000 || echo 80)
HOST=$([ -n "$DOMAIN" ] && echo 127.0.0.1 || echo 0.0.0.0)
ROOKERY_TRUST_PROXY=$([ -n "$DOMAIN" ] && echo 1 || echo 0)
ROOKERY_DB=/var/lib/rookery/rookery.db
ROOKERY_ADMIN_USERNAME=$ADMIN
ROOKERY_BACKUP_REPO=$BREPO
ROOKERY_BACKUP_TOKEN=$BTOKEN
ROOKERY_BACKUP_KEY=$BKEY
ENV
chmod 600 /etc/rookery.env
cat > /etc/systemd/system/rookery.service <<UNIT
[Unit]
Description=Rookery chess
After=network-online.target
[Service]
User=rookery
WorkingDirectory=$DIR
EnvironmentFile=/etc/rookery.env
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning server/index.js
Restart=always
RestartSec=3
AmbientCapabilities=CAP_NET_BIND_SERVICE
[Install]
WantedBy=multi-user.target
UNIT
if [ -n "$DOMAIN" ]; then
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy.list
  apt-get update -y && apt-get install -y caddy
  printf '%s {\n  reverse_proxy 127.0.0.1:3000\n}\n' "$DOMAIN" > /etc/caddy/Caddyfile
  systemctl restart caddy
fi
# open the firewall if one is active (Oracle also needs ports 80 and 443 opened in its web console)
command -v ufw >/dev/null && ufw status | grep -q active && ufw allow 80,443/tcp || true
command -v iptables >/dev/null && iptables -I INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT 2>/dev/null || true
systemctl daemon-reload && systemctl enable --now rookery
sleep 3
echo; echo "Done. Health check:"; curl -s "http://127.0.0.1:$([ -n "$DOMAIN" ] && echo 3000 || echo 80)/api/healthz"; echo
echo "Open: $([ -n "$DOMAIN" ] && echo "https://$DOMAIN" || echo "http://<this server's IP>")  and register the username '$ADMIN' first."
echo "Update later:  sudo git -C $DIR pull && sudo systemctl restart rookery"
