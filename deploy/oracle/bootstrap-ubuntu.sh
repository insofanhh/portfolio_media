#!/usr/bin/env bash
set -euo pipefail

if [[ "$(id -u)" != "0" ]]; then echo "Run with sudo on the intended Oracle Ubuntu VM." >&2; exit 1; fi
if [[ ! -f /etc/os-release ]] || ! grep -q '^ID=ubuntu$' /etc/os-release; then echo "This installer targets Ubuntu only." >&2; exit 1; fi

apt-get update
apt-get install -y ca-certificates curl xz-utils ffmpeg

case "$(uname -m)" in aarch64) node_arch=arm64 ;; x86_64) node_arch=x64 ;; *) echo "Unsupported CPU architecture" >&2; exit 1 ;; esac
node_version=24.22.0
node_folder="node-v${node_version}-linux-${node_arch}"
install -d -m 755 /opt/portfolio-media/tools /opt/portfolio-media/releases
task_download_dir=$(mktemp -d)
# Retain the tiny download directory for diagnosis; never recursively delete a computed path.
curl --fail --silent --show-error --location "https://nodejs.org/dist/v${node_version}/${node_folder}.tar.xz" -o "${task_download_dir}/${node_folder}.tar.xz"
curl --fail --silent --show-error --location "https://nodejs.org/dist/v${node_version}/SHASUMS256.txt" -o "${task_download_dir}/SHASUMS256.txt"
(
  cd "$task_download_dir"
  grep -E "  ${node_folder}\.tar\.xz$" SHASUMS256.txt | sha256sum --check --strict -
)
if [[ ! -x "/opt/portfolio-media/tools/${node_folder}/bin/node" ]]; then
  tar -xJf "${task_download_dir}/${node_folder}.tar.xz" -C /opt/portfolio-media/tools
fi
# Refuse to replace a separate Node installation automatically.
for tool in node npm npx; do
  destination="/usr/local/bin/${tool}"
  if [[ -e "$destination" || -L "$destination" ]]; then
    existing=$(readlink -f "$destination")
    if [[ "$existing" != /opt/portfolio-media/tools/* ]]; then echo "Existing $destination requires manual review; no overwrite performed." >&2; exit 1; fi
  fi
  ln -sfn "/opt/portfolio-media/tools/${node_folder}/bin/${tool}" "$destination"
done
if ! id portfolio >/dev/null 2>&1; then useradd --system --user-group --create-home --home-dir /var/lib/portfolio-media --shell /usr/sbin/nologin portfolio; fi
install -d -o root -g root -m 700 /etc/portfolio-media
install -d -o portfolio -g portfolio -m 700 /var/cache/portfolio-media /var/lib/portfolio-media
/usr/local/bin/node --version
ffmpeg -version
echo "Base runtime prepared. No media service has been started."
