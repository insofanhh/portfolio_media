#!/usr/bin/env bash
set -euo pipefail

if [[ "$(id -u)" != "0" ]]; then echo "Run with sudo on the intended Oracle VM." >&2; exit 1; fi
release=$(realpath "${1:?Pass an extracted release directory under /opt/portfolio-media/releases}")
case "$release" in /opt/portfolio-media/releases/*) ;; *) echo "Release must be inside /opt/portfolio-media/releases" >&2; exit 1 ;; esac
if [[ ! -f "$release/package-lock.json" || ! -f "$release/worker/index.ts" || ! -f "$release/deploy/oracle/portfolio-media-worker.service" ]]; then echo "Incomplete release" >&2; exit 1; fi
if [[ ! -x /usr/local/bin/node ]] || ! command -v ffmpeg >/dev/null; then echo "Prepare the runtime first." >&2; exit 1; fi
if [[ ! -s /etc/portfolio-media/worker.env ]]; then echo "Install the private worker.env before preparing the service." >&2; exit 1; fi
if systemctl is-active --quiet portfolio-media-worker; then
  echo "Service still running. Let it finish, stop it gracefully, then rerun this installer. No release files changed." >&2
  exit 1
fi

chown -R portfolio:portfolio "$release"
sudo -u portfolio env PATH=/usr/local/bin:/usr/bin:/bin bash -c 'cd "$1" && npm ci' _ "$release"
chmod 600 /etc/portfolio-media/worker.env
chown root:root /etc/portfolio-media/worker.env
/usr/local/bin/node "$release/deploy/oracle/validate-env.mjs" "$release"
chown -R root:root "$release"
ln -sfn "$release" /opt/portfolio-media/current.next
mv -Tf /opt/portfolio-media/current.next /opt/portfolio-media/current
install -o root -g root -m 644 "$release/deploy/oracle/portfolio-media-worker.service" /etc/systemd/system/portfolio-media-worker.service
systemctl daemon-reload
systemctl enable portfolio-media-worker
echo "Service installed and enabled for reboot. Start only after stopping the local worker: sudo systemctl start portfolio-media-worker"
