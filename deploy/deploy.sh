#!/usr/bin/env bash
# Sky Dash 发布到阿里云（achlab.top）。服务器无 rsync，沿用 git archive | tar over ssh 的约定（只覆盖文件，不删除）。
#   ./deploy/deploy.sh static   只更新游戏静态文件 -> /var/www/games/sky-dash/
#   ./deploy/deploy.sh api      更新排行榜服务 -> /opt/skydash-api/ 并重启 skydash-api
#   ./deploy/deploy.sh all      两者都做（默认）
set -euo pipefail
cd "$(dirname "$0")/.."
S="ssh -i $HOME/.ssh/aliyun_deploy_ed25519 -o BatchMode=yes admin@43.108.10.135"
what="$1"; [[ -z "$what" ]] && what=all
if [[ "$what" == static || "$what" == all ]]; then
  git archive --format=tar HEAD index.html css js assets | gzip | $S "mkdir -p /var/www/games/sky-dash && tar xzf - -C /var/www/games/sky-dash --no-same-owner"
  echo "static -> https://achlab.top/sky-dash/"
fi
if [[ "$what" == api || "$what" == all ]]; then
  git archive --format=tar HEAD package.json server/index.mjs server/package.json js/config.js js/gen.js | gzip | $S "sudo mkdir -p /opt/skydash-api && sudo tar xzf - -C /opt/skydash-api --no-same-owner && sudo systemctl restart skydash-api && sleep 1 && systemctl is-active skydash-api"
  echo "api -> https://achlab.top/api/skydash/top"
fi
