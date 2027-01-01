<div align="center">

<img src="docs/images/logo.png" width="96" alt="DemoCraft 图标">

# DemoCraft

**CS2 Demo 管理、战绩复盘与集锦制作，一个桌面应用完成**

[![最新版本](https://img.shields.io/github/v/release/Halery233/DemoCraft?label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=38bdf8)](https://github.com/Halery233/DemoCraft/releases/latest)
[![下载次数](https://img.shields.io/github/downloads/Halery233/DemoCraft/total?label=%E4%B8%8B%E8%BD%BD&color=34d399)](https://github.com/Halery233/DemoCraft/releases)
![平台](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-64748b)

[**下载安装包**](https://github.com/Halery233/DemoCraft/releases/latest) · [功能](#功能) · [快速上手](#快速上手) · [从源码构建](#从源码构建) · [许可](#许可)

<img src="docs/images/home.webp" alt="比赛首页">

</div>

## 功能

### 比赛与下载

- 下载 Valve 官匹、FACEIT 和 5EPlay 的 Demo，可在下载完成后自动解析入库。
- 首页汇总 Rating、ADR、K/D、KAST、爆头率和各地图胜率。
- 按地图、平台、日期、比分、多杀和标签组合搜索比赛。

### 复盘

- 比赛详情默认显示自己的视角，逐回合查看击杀、阵亡和多杀。
- 提供热力图、武器、对位、投掷物和经济数据。
- 2D 查看器回放每个回合的走位、道具和交火。

| 比赛详情 | 2D 查看器 |
| :---: | :---: |
| ![比赛详情](docs/images/match.webp) | ![2D 查看器](docs/images/viewer.webp) |
| **热力图** | **选段规划** |
| ![热力图](docs/images/heatmap.webp) | ![选段规划](docs/images/select.webp) |

### 选段与录制

- 跨多场比赛勾选回合，支持全击杀、高光和阵亡三种模式，草稿自动保存。
- 一键生成队列，由 CS2 和 OBS 自动录制。失败的片段会显示原因，可以单独重录。
- 可选天空盒、地面材质、天气和 POV HUD。

### 剪辑

- 多轨时间线，支持分割、变速、倒放、定格、转场、滤镜、文字和配乐。
- 一键生成击杀字幕，击杀时刻直接标在时间线上。
- 工程自动备份，异常退出后可以恢复。

![剪辑工作站](docs/images/editor.webp)

<sub>截图中的玩家名均已替换，录像里的头像和击杀信息已模糊处理。</sub>

## 快速上手

1. 在 [Releases](https://github.com/Halery233/DemoCraft/releases/latest) 下载 `DemoCraft-Setup-x.y.z.exe` 并安装。
2. 打开应用，添加存放 Demo 的文件夹，或在「下载」页连接平台账号。
3. 点击「分析」解析比赛，之后就能复盘和选段。

| 用途 | 需要 |
| --- | --- |
| 管理与复盘 | Windows 10 / 11 64 位。数据库已内置，无需另装 |
| 录制片段 | 另需 CS2 和 [OBS Studio](https://obsproject.com/)，并在 OBS 中开启 WebSocket 服务器 |
| 剪辑与导出 | 另需 FFmpeg，可在应用的视频设置里安装 |

> [!NOTE]
> 安装包没有数字签名，Windows 可能弹出 SmartScreen 提示。每个版本的发布说明里都附有安装包的 SHA-256，可以用来核对。

遇到问题请[提交 Issue](https://github.com/Halery233/DemoCraft/issues)，并附上版本号和复现步骤。

## 从源码构建

需要 Windows、Node.js 24+、[pnpm](https://pnpm.io/)、Python 3.12 和 [uv](https://docs.astral.sh/uv/)。

```powershell
git clone https://github.com/Halery233/DemoCraft.git
cd DemoCraft

# 录制与剪辑后端
cd insight
uv sync
cd ..

# 桌面应用
cd upstream
Copy-Item .env.example .env
pnpm install
node --run dev
```

在 `upstream/.env` 中填写自己的 `STEAM_API_KEYS` 和 `FACEIT_API_KEY`。这个文件已被 Git 忽略，请不要提交。

<details>
<summary>检查、测试与打包</summary>

在 `upstream` 目录下运行：

```powershell
.\node_modules\.bin\vp.cmd check
.\node_modules\.bin\vp.cmd test
.\node_modules\.bin\vp.cmd run build
.\node_modules\.bin\vp.cmd run package
```

打包还需要两个不在仓库中的目录：`runs/pkg-python`（随应用分发的 Python 3.12 运行环境）和 `runs/runtime/mapfx`（地图特效资源）。

</details>

| 目录 | 内容 |
| --- | --- |
| `upstream/` | 桌面应用：Electron、React、TypeScript、Tailwind CSS、PostgreSQL |
| `insight/` | 录制、特效与剪辑后端：Python、FastAPI |
| 根目录 `*.py` | 连接桌面应用与后端的录制、导出脚本 |

## 致谢

DemoCraft 建立在这两个项目之上：

- [CS Demo Manager](https://github.com/akiver/cs-demo-manager)，作者 AkiVer：Demo 解析、比赛数据与桌面应用基础。
- [CS2 Insight Agent](https://github.com/DrEAmSs59/CS2-insight-agent)，作者 DrEAmSs59：录制、POV、地图特效与剪辑后端。

## 许可

仓库内各部分的许可不同：

| 部分 | 许可 |
| --- | --- |
| `upstream/` | [MIT](upstream/LICENSE)，Copyright (c) 2014-present AkiVer |
| `insight/`、`insight-docs/` | [PolyForm Noncommercial 1.0.0](insight/LICENSE)，Copyright (c) 2026 DrEAmSs59 |
| 其他第三方组件 | 见[第三方许可清单](insight/THIRD_PARTY_LICENSES.md) |

> [!IMPORTANT]
> 安装包包含 `insight/` 的代码，因此 **DemoCraft 整体只能用于非商业用途**。

DemoCraft 是社区项目，与 Valve、FACEIT、5EPlay 和 OBS 均无关联。
