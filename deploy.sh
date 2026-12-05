#!/usr/bin/env bash
# Deploy store.kidoedu.edu.vn — chạy TRÊN VPS, trong thư mục repo (nginx root = <repo>/dist):
#   cd /var/www/kidoedu-store && bash deploy.sh
# Các bước: git pull → pnpm install (khi lockfile đổi) → build ra thư mục tạm (đọc .env) → đổi tên thành dist.
# Build lỗi thì dist cũ vẫn chạy. Bản trước giữ ở dist.old; quay lại: rm -rf dist && mv dist.old dist
set -Eeuo pipefail

cd "$(dirname "$(readlink -f "$0")")"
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
  log "pnpm install"
  # Cài bằng pnpm (store dùng chung, tiết kiệm dung lượng); package-lock.json vẫn là nguồn chuẩn
  pnpm import && pnpm install --frozen-lockfile --allow-build=esbuild --allow-build=canvas --config.strict-dep-builds=false
fi

log "Build"
rm -rf dist.new
npx tsc -b
npx vite build --outDir dist.new --emptyOutDir
[[ -f dist.new/index.html ]] || die "Build không tạo index.html"

log "Đổi sang bản mới"
rm -rf dist.old
[[ -e dist ]] && mv dist dist.old
mv dist.new dist

printf '\n\033[1;32m✅ Đã deploy %s — https://store.kidoedu.edu.vn\033[0m\n' "$(git log --oneline -1)"
