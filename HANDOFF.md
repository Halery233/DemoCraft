# CS2 Demo Manager Studio 项目交接

## 给反重力的接手指令

在现有 Windows 工作区根目录打开本项目。先读本文和 `upstream/AGENTS.md`，再检查根目录、`upstream/` 和 `insight/` 三处的状态。保留已经验证的比赛库、录制队列、自动剪辑、画面预设和 LiteCut 工程能力。下一阶段优先重做比赛创作入口和录制工作台。以简洁、低启动开销和批量操作效率为目标，沿用现有后端协议与数据。先验证界面和关键状态，再扩大到内嵌多轨编辑器和独立安装包。

## 当前状态

- 基座是 CS Demo Manager 3.21.1，提交 `5f394d4d628b967ea106fbb08f74108e34aa7c08`。主要技术栈为 Electron、React、TypeScript、Kysely、PostgreSQL 和 Vite+。
- 录制和多轨工程引擎来自 CS2 Insight Agent 2.6.0，提交 `6061cfe16be726f85f5e6d95117333b2448db4b8`。当前为稀疏检出，包含 Python 后端、画面资源、模板和用到的测试数据。
- 工作区根目录是组装层。两个上游都是独立的本地 Git 仓库，根目录脚本和两个仓库的改动目前都在工作区。本次交接包含尚未被 Git 跟踪的文件。当前没有可直接从远端拉取的合并分支。
- `MERGE-PLAN.md` 是早期范围草案。实现状态以本文、源码和实测报告为准。

## 代码入口

| 路径 | 职责 |
| --- | --- |
| `upstream/src/ui/studio/match-studio.tsx` | 比赛创作入口，选择玩家、最低击杀数、预设和受害者视角 |
| `upstream/src/ui/studio/studio.tsx` | 录制任务、进度、操作按钮、素材和工程列表 |
| `upstream/src/ui/router.tsx` | 比赛级 Studio 和全局工作台按需加载 |
| `upstream/src/server/handlers/renderer-process/video/studio-handler.ts` | 查询比赛、回合和击杀，调用桥接脚本，读取素材索引 |
| `upstream/src/server/studio-session.ts` | 录制与导出子进程生命周期、操作互斥、状态持久化 |
| `library_bridge.py`、`studio.py`、`analyze.py` | 比赛数据转录制计划，按 SteamID 和事件 Tick 补齐观战槽位，批量分析和选段 |
| `recording_worker.py`、`single.py`、`checkpoints.py` | OBS 启动与就绪检查、CS2 启动及收尾、回执对账、暂停恢复、素材索引 |
| `visuals.py`、`install_mapfx.py`、`check_presets.py` | 画面预设、资源安装与预检、按键轨迹 |
| `montage.py`、`highlights.py`、`keys_preview.py` | 合辑、转场、按击杀裁剪和计数、按键后期叠加 |
| `litecut.py` | 链接原片、拆分音轨、添加标记和文字、创建及回读原生工程 |
| `insight/backend/app/features/lite_cut/graph_text.py`、`render_pipeline.py` | 为 Studio 生成的同类击杀文字合并编码，保留其他文字的原渲染路径 |

协议走 CS Demo Manager 现有本机 WebSocket。UI 调用 `plan-studio`、`studio-status`、`studio-library`、`studio-control`。控制动作包括 `start`、`pause`、`resume`、`cancel`、`export`、`quick-cut` 和 `litecut`。UI 入口是 CS2 比赛详情 → **Studio**，全局入口是 **视频队列** → **Recording studio**。

后台使用 PostgreSQL 里的比赛、回合和击杀数据。Python 从原 Demo 补充观战槽位和需要的回放信息。录制产物用请求 UUID 与原任务关联，恢复时从回执与实际视频文件确认已完成项。同一个 CS2 实例由一套录制流程控制。

## 在当前这台 Windows 上继续

打开当前**工作区根目录**，让两个子仓库和根目录 Python 脚本的相对位置保持一致。开发环境已存在，可以从根目录运行以下命令。

```powershell
$env:CS2_STUDIO_ROOT = (Get-Location).Path
Set-Location upstream
$env:Path = "$PWD\node_modules\.bin;$env:Path"
vp.cmd check
vp.cmd run test
vp.cmd run build
```

日常开发可在 `upstream/` 使用 `vp run dev`。项目锁定 Node.js 24.21.0、Vite+ 1.5.1、Electron 45.3.0。Python 端走 `insight/.venv/Scripts/python.exe`，项目要求 Python 3.12.15 到 3.13 之前，已用 3.12.16 实测。需要重建时，在根目录用兼容版本的 uv 执行 `uv sync --project insight --frozen --no-dev`。当前使用 uv 0.13.17，Insight 要求小于 0.14。

同机完整构建已生成 `upstream/out/main.js`、`preload.js`、`server.js` 和渲染器。手动下载并按锁定校验和验证过的 Electron 位于 `runs/electron-45-runtime/electron.exe`，可直接启动已构建的客户端。

```powershell
$env:CS2_STUDIO_ROOT = (Get-Location).Path
.\runs\electron-45-runtime\electron.exe .\upstream\out\main.js --start-path=studio
```

上述普通启动使用当前 Windows 用户的 CS Demo Manager 配置。此前实测使用了隔离的测试目录 `runs/desktop-test-home` 和独立 Electron 用户目录。它们已存在于本机。后续做 UI 验收可以复用隔离配置，不需要启动游戏。

## 运行依赖与排错

- 本机录制配置来自 `%APPDATA%\CS2 Insight Agent\data\cs2-insight.config.json`。Studio 读取其中的 CS2 路径、FFmpeg 路径、本机 OBS 地址和场景等。凭据保留在用户配置中。录制运行数据默认放在 `runs/runtime/`，任务、进度、媒体索引放在 `runs/library/<任务 UUID>/`。
- 已验证本机 OBS 能从 Studio 启动并等待录制输出就绪。遇到 WinError 740 时使用 Windows 正常应用启动方式。录制结束或暂停时由 Insight 清理 CS2、停止当前录制并恢复游戏配置。Windows 状态文件原子替换对短暂占用有重试。
- `insight/tools/` 的 `demo-terminal-phase.exe`、`demo-sky-handle-rewriter.exe`、`demo-native-targets.exe` 和 `demo-input-hud-track.exe` 来自本机 Insight 安装。新机器需要从完整安装或匹配源码构建取得这些组件。
- MapFX 已用原安装器下载到当前工作区 `runs/runtime/mapfx/`。新环境可用 `install_mapfx.py` 重新安装。雨、雪、雷暴、材质和 POV 模板需要各自资源。
- 从只装依赖的环境重建时，若 Windows 报缺 `registry.node`，先在 `upstream/` 运行 `vp pm rebuild registry-js`。开发依赖的正常安装流程会准备内嵌 PostgreSQL、CSDA 和 Boiler Writter。重建前关闭本项目的测试客户端及其隔离后台，使 Windows 释放 `out/*.node`。
- 鉴于现有项目为开发态，完整打包仍需把 Python 环境、辅助工具、媒体依赖和资源路径纳入安装及首次检查。

## 已完成的验证

| 范围 | 结果 |
| --- | --- |
| Electron 真实客户端 | 导入真实 Inferno Demo，从比赛详情创建录制计划，工作台可直接启动 |
| Inferno 连续实录 | 回合 1、13、16，共 3 项、5 段，输出 3 个 1920×1080 MP4，合计约 44 秒 |
| 暂停和继续 | 1/3 时暂停，恢复只提交其余两项。首片路径、修改时间、大小、SHA-256 一致，且只有一份成功回执 |
| 环境恢复 | 暂停后和录完后核对 7 个游戏配置文件哈希一致，OBS 停止录制，CS2 退出。Steam 自动更新的游玩记录已保留 |
| 天空盒和其他画面预设 | cartoon1 已录到成片，Inferno、Cache、Anubis 的 8 种预设共 24 组离线检查通过 |
| 自动合辑和工程 | 转场、按击杀裁剪、计数和按键后期叠加有成片。LiteCut 原生工程经过重新打开和导出 |
| 自动化检查 | Vite+ 检查通过，常规测试 235 项通过，独立 PostgreSQL 和导出集成 3 项通过，Python 批量测试 6 项通过，LiteCut 307 项通过、4 项跳过 |

可在现有工作区查看这些产物。

- `runs/inferno-live-completed.png` 为真实 Studio 录完截图。
- `runs/library/3c756696-bcaf-4939-a6ec-247abdeadbc7/live-verification.json` 为实录核验报告，包含三段录屏路径。该目录的 `clips.csv` 是五段计划。
- `runs/Studio-Highlights.mp4` 是已有素材的自动精剪示例。
- `runs/edits/edit-38b8cb9835cd/Studio.litecut` 是三段录屏的可编辑工程，依赖原片和同目录音轨。 `preview.mp4` 是导出示例。

无录制的回归入口如下，在工作区根目录执行。

```powershell
.\insight\.venv\Scripts\python.exe test_batch.py
.\insight\.venv\Scripts\python.exe test_studio.py
.\insight\.venv\Scripts\python.exe verify_library.py 76561198863589023
```

最后一条需要本机保留的 `runs/76561198863589023/*.match.json` 以及项目内嵌 PostgreSQL，会创建和关闭独立测试数据库。测试与普通界面操作可以使用已有的真实计划和本地素材。再次自动启动 CS2 和 OBS 时使用用户指定的试录范围。

## 下一步

1. 先重做比赛创作入口和录制工作台。规划器应显示回合、视角、预计时长和资源缺失原因，让用户能在录制前确认片段。工作台应把正在录制、暂停后可恢复和失败后的操作放在当前任务旁边。
2. 继续保留比赛库、统计、2D 回放和既有视频管线。UI 按需加载，对大型任务和素材列表使用虚拟滚动。状态更新只刷新有变化的局部，视频缩略图与预览按需读取。
3. 与 UI 并行验证跨地图连续实录、天气和材质实录，以及游戏内 POV HUD。当前的按键示例属于后期叠加，原生实时 HUD 和击杀音画特效仍需接入或实录。
4. 内嵌多轨编辑器作为独立阶段。现有 LiteCut 工程已有链接素材、画面轨、独立游戏音轨和击杀标记，可作为工程模型和编辑入口。
5. 做 Windows 独立安装包和干净环境验收。重点覆盖依赖位置、OBS 配置检测、取消、意外退出和恢复。

## 便携源码包

便携包提供根目录集成脚本及两个上游补丁，适合在别处重建。录屏、Demo、运行目录、数据库、凭据、依赖缓存和运行时二进制都留在当前机器。已有工作区直接打开即可接手，无需再重复应用补丁。

如需全新工作区，先把包解压到新的根目录，将两个仓库分别克隆到 `upstream` 和 `insight`。检出本文给出的提交，再从根目录为各仓库应用对应补丁。

```powershell
git clone https://github.com/akiver/cs-demo-manager.git upstream
git clone https://github.com/DrEAmSs59/CS2-insight-agent.git insight
git -C upstream switch --detach 5f394d4d628b967ea106fbb08f74108e34aa7c08
git -C insight switch --detach 6061cfe16be726f85f5e6d95117333b2448db4b8
git -C upstream apply ../patches/upstream-studio.patch
git -C insight apply ../patches/insight-litecut.patch
```

CS Demo Manager 采用 MIT。Insight 仓库采用 PolyForm Noncommercial 1.0.0，保留原许可和第三方声明。专有闭源换肤核心未移植。商业分发前应另行厘清 Insight 代码和资源授权。
