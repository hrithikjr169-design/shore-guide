#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID -ne 0 ]]; then echo "Run with sudo from your checked-out repository"; exit 1; fi
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
command -v node >/dev/null && command -v npm >/dev/null || { echo "Install supported Node.js 22 LTS and npm first"; exit 1; }
node -e 'if (Number(process.versions.node.split(".")[0]) < 22) process.exit(1)'
apt-get update
apt-get install -y python3-venv rsync openssl
id shoreguide >/dev/null 2>&1 || useradd --system --user-group --create-home --home-dir /var/lib/shoreguide --shell /usr/sbin/nologin shoreguide
usermod -aG dialout shoreguide
install -d -o shoreguide -g shoreguide -m 0750 /opt/shore-guide /var/lib/shoreguide
install -d -m 0750 /etc/shore-guide
if [[ ! -f /etc/shore-guide/station.env ]]; then
  umask 077
  cat > /etc/shore-guide/station.env <<EOF
SHORE_GUIDE_MODE=live
SHORE_GUIDE_STATE_FILE=/var/lib/shoreguide/state.json
SHORE_GUIDE_QUEUE_FILE=/var/lib/shoreguide/packets.sqlite3
SHORE_GUIDE_SERIAL_PORT=/dev/ttyUSB0
SHORE_GUIDE_BAUD=115200
SHORE_GUIDE_INGEST_TOKEN=$(openssl rand -hex 32)
EOF
  chmod 0600 /etc/shore-guide/station.env
fi
if ! grep -q "^SHORE_GUIDE_OPERATOR_TOKEN=" /etc/shore-guide/station.env; then
  printf "SHORE_GUIDE_OPERATOR_TOKEN=%s\n" "$(openssl rand -hex 24)" >> /etc/shore-guide/station.env
fi
if ! grep -q "^SHORE_GUIDE_RADIO_KEYS=" /etc/shore-guide/station.env; then
  printf "SHORE_GUIDE_RADIO_KEYS=/etc/shore-guide/radio-keys.json\n" >> /etc/shore-guide/station.env
fi
chgrp shoreguide /etc/shore-guide
chmod 0750 /etc/shore-guide
if [[ ! -f /etc/shore-guide/radio-keys.json ]]; then
  printf "{}\n" > /etc/shore-guide/radio-keys.json
fi
chown root:shoreguide /etc/shore-guide/radio-keys.json
chmod 0640 /etc/shore-guide/radio-keys.json
if [[ "$root" == /opt/shore-guide ]]; then echo "Run installer from a separate checkout"; exit 1; fi
systemctl stop shore-guide-bridge.service shore-guide.service 2>/dev/null || true
rsync -a --exclude=.git --exclude=node_modules --exclude=.next --exclude=.venv --exclude='.env*' --exclude='*.sqlite3*' --exclude='.shore-guide*' "$root/" /opt/shore-guide/
chown -R shoreguide:shoreguide /opt/shore-guide
runuser -u shoreguide -- bash -c 'cd /opt/shore-guide && npm ci && npm run build && python3 -m venv .venv && .venv/bin/pip install -r scripts/pi/requirements.txt'
install -m 0644 /opt/shore-guide/scripts/pi/*.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now shore-guide.service shore-guide-bridge.service
echo "Installed. Dashboard listens on 127.0.0.1:3000. Use SSH forwarding or a private VPN."
