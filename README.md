# DemoCraft

DemoCraft 是一款面向 CS2 玩家的桌面端 Demo 管理、战绩复盘与自动集锦录制工具，融合了 Demo 解析分析引擎与专业 OBS/POV/MapFX 录制剪辑工作台。

## 核心功能

- **多平台 Demo 管理与下载**：支持 Valve 官匹 / 优先模式、FACEIT（内置会话直连下载与自动解压）、5EPlay，自动区分「已下载 / 可下载 / Demo 生成中 / 已过期」状态，支持下载后自动入库分析。
- **高密度战绩复盘面板**：可视化比赛卡片墙、FACEIT 等级与 ELO 自动查询、玩家共同比赛一键跳转、VAC 封禁统计、现代化可折叠事件搜索、全屏自适应缩放。
- **创作中心（选段规划 → 录制队列 → 剪辑工作站）**：
  - 跨 Demo 自由选段，默认全击杀模式并高亮标记 `2K / 3K / 4K / ACE / 1vX`；
  - 独立组合天空盒 / 地面材质 / 天气特效、完整 POV HUD、自定义分辨率与前后缓冲；
  - 剪辑工作站支持拖拽排序、逐段独立转场、一键导出合辑、按击杀精剪与 LiteCut 多轨工程。

## 开发与构建

### 环境要求
- Node.js 24+ & `pnpm`
- Python 3.12（用于创作中心录制与导出后端）

### 配置环境变量（本地开发/打包用，切勿提交到仓库）
在 `upstream/.env` 中填写：
```env
STEAM_API_KEYS=你的Steam_Web_API_Key
FACEIT_API_KEY=你的FACEIT_Data_API_Key
```

### 运行检查、测试与打包
```powershell
cd upstream
pnpm install
.\node_modules\.bin\vp.cmd check
.\node_modules\.bin\vp.cmd run test
.\node_modules\.bin\vp.cmd run build
.\node_modules\.bin\vp.cmd run package
```
