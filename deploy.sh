#!/usr/bin/env bash
# Deploy store.kidoedu.edu.vn — chạy TRÊN VPS, trong thư mục source (git clone):
#   cd /var/www/kidoedu-store/source && bash deploy.sh
# Các bước: git pull → npm ci (khi lockfile đổi) → build (đọc .env) → copy sang releases/<thời gian>
#           → trỏ symlink /var/www/kidoedu-store/dist (nginx root) sang bản mới. Giữ 5 bản để quay lại.
# Quay lại bản cũ: ln -sfn releases/<bản> /var/www/kidoedu-store/dist
set -Eeuo pipefail

cd "$(dirname "$(readlink -f "$0")")"
BASE="$(dirname "$(pwd)")"          # /var/www/kidoedu-store
RELEASES="$BASE/releases"
KEEP=5

log() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31m[x] %s\033[0m\n' "$*"; exit 1; }
trap 'die "Lỗi ở dòng $LINENO — site vẫn chạy bản cũ."' ERR

[[ -f .env ]] || die "Thiếu .env (copy từ .env.example rồi sửa)."

log "Git pull"
OLD="$(git rev-parse HEAD)"
git pull --ff-only --quiet
NEW="$(git rev-parse HEAD)"
git log --oneline -1

if [[ ! -d node_modules ]] || ! git diff --quiet "$OLD" "$NEW" -- package-lock.json; then
  log "npm ci"
  npm ci --no-audit --no-fund
fi

log "Build"
npm run build
[[ -f dist/index.html ]] || die "Build không tạo dist/index.html"

REL="$(date +%Y%m%d_%H%M%S)"
log "Phát hành $RELEASES/$REL"
mkdir -p "$RELEASES/$REL"
cp -a dist/. "$RELEASES/$REL/"
ln -sfn "releases/$REL" "$BASE/dist"
ls -1dt "$RELEASES"/* | tail -n +$((KEEP + 1)) | xargs -r rm -rf

printf '\n\033[1;32m✅ Đã deploy %s (%s) — https://store.kidoedu.edu.vn\033[0m\n' "$REL" "$(git log --oneline -1)"
