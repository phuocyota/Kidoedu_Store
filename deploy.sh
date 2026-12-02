#!/usr/bin/env bash
# Build trên máy local rồi đẩy bản build lên VPS (store.kidoedu.edu.vn).
#   SERVER=user@host bash deploy.sh      # build + upload (SERVER bắt buộc)
set -Eeuo pipefail
SERVER="${SERVER:?Đặt SERVER=user@host (máy chủ VPS) trước khi chạy}"
REMOTE_DIR="/var/www/kidoedu-store"

cd "$(dirname "$0")"
echo "==> Build"
npm ci --no-audit --no-fund
npm run build

echo "==> Upload → $SERVER:$REMOTE_DIR"
ssh "$SERVER" "mkdir -p $REMOTE_DIR/releases"
REL="$(date +%Y%m%d_%H%M%S)"
rsync -az --delete dist/ "$SERVER:$REMOTE_DIR/releases/$REL/"
# Đổi symlink dist → bản mới (nginx root = $REMOTE_DIR/dist); giữ 5 bản gần nhất để quay lại.
ssh "$SERVER" "cd $REMOTE_DIR && ln -sfn releases/$REL dist && ls -1dt releases/* | tail -n +6 | xargs -r rm -rf"
echo "✅ Đã deploy bản $REL — https://store.kidoedu.edu.vn"
