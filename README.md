# Sky Dash · 天空冲刺

追尾视角的像素 Sprite-Stacking 无尽飞行：一面面迎面而来的墙上有缺口，穿过去得 1 分，撞墙结束，分数上本地和在线排行榜。

- 试玩：https://achlab.top/sky-dash/
- 在线排行榜接口：https://achlab.top/api/skydash/top?limit=50
- 规格：[docs/mvp_spec.md](docs/mvp_spec.md)（策划：飞行-策划）；美术方向：方案 A · Day Isles（飞行-美术）

纯静态 HTML5 Canvas + 原生 ES Modules，零构建、零依赖；排行榜服务是一个零依赖 Node 脚本（内置 node:sqlite）。

## 操作

| 平台 | 操作 |
|---|---|
| 手机（横 / 竖屏） | 按住左半屏任意位置出现浮动摇杆（半径 56 px，死区 12%），拖动控制上下左右；右上角暂停 |
| 电脑 | WASD / 方向键（对角归一化）；Esc / P 暂停；回车 / 空格 开始、再来一局；`~` 键或 F2 调参面板 |

## 目录

```
index.html css/ js/   游戏（main.js 主循环、render.js 渲染、gen.js 带种子门墙生成 + 档位 + 防刷上限、config.js 全部数值）
assets/               美术资源（方案 A：主角机追尾精灵表、三套墙砖）
server/index.mjs      在线排行榜（POST /api/skydash/score、GET /api/skydash/top）
deploy/               systemd 单元、nginx 段、发布脚本
tools/                自检：test_gen.mjs（生成/可达性/档位）、test_api.mjs（接口）、verify.py（Playwright 端到端）
docs/                 规格（只读）
```

## 关键实现

- **相机**：追尾 v2（机尾后 170u、高 48u、俯角 7.2°、横屏焦距 205 / 320×180 缓冲；横向 0.6 跟随 + 平滑）。缓冲按屏幕取整数倍放大（横屏约 180 行，竖屏约 180 列、通道按宽度适配），最近邻硬像素。
- **门墙生成**（js/gen.js）：mulberry32 种子随机；前 3 面大缺口居中；之后偏移 ≤ min(本档最大偏移, 0.7 × 110 × 墙间距 / 速度)，逐轴夹紧在通道内（只会更近）。
- **档位**：按已过墙数查表（§4），Lv8 起每 10 面 +5 速度，封顶 260。
- **道具**：第 5 面墙后每面 8%、间隔 ≥ 6 面；护盾挡一次撞墙（墙碎 +1 分、1 秒无敌），缩小 60% 持续 6 秒（最后 1.5 秒闪烁）。
- **调参面板**：config 全部数值 + 档位表 JSON，存 localStorage；改过参数的局只存本地、不上传在线榜（服务器按默认档位表做防刷）。
- **排行榜**：本地 localStorage 前 10 + 最高分；在线前 50，同名只留最高分，昵称 1–12 字去 HTML；防刷 = 按档位表算 durationMs 内理论最多墙数（+5% 时间、+1 面容差），同 IP 每 10 秒 1 次。断网时结算页提示「上传失败，已保存到本地」，不影响重开。

## 本地运行

```bash
npm run dev            # http://127.0.0.1:8791/sky-dash/（同进程托管静态文件 + 接口，DB 在 /tmp）
npm test               # 生成 / 可达性 / 档位 + 接口自检
python3 tools/verify.py http://127.0.0.1:8791/sky-dash/   # 端到端（桌面、手机横竖屏、道具、断网）
```

调试参数：`?seed=123` 固定种子，`?tune=1` 打开调参面板，`?autopilot=1` 自动驾驶（测试用），`?ts=4` 时间倍率（测试用）。

## 部署（阿里云 43.108.10.135，achlab.top）

- 静态：`/var/www/games/sky-dash/`；接口：`/opt/skydash-api/` + systemd `skydash-api`（用户 skydash，127.0.0.1:8791），SQLite `/var/lib/skydash/skydash.db`。
- nginx：`/etc/nginx/sites-available/games` 里的 `# >>> sky-dash` 段（deploy/nginx-sky-dash.conf）。
- 更新：`./deploy/deploy.sh static|api|all`。
