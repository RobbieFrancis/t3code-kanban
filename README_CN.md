# T3 Code Kanban（活动项目看板）

[English](README.md) · 简体中文

给 [T3 Code](https://github.com/pingdotgg/t3code) 重度用户做的 **4 列注意力流转看板**，用来把同时推进的多个 AI 对话和待办理顺。

> 基于 T3 Code 官方原生的「使用自定义前端（Use Custom Frontend）」机制运行：不修改软件安装包本体、不上传任何数据、零外部依赖，随时可在菜单一键切回原版界面。

---

## 为什么做它

当你每天在 T3 Code 里同时跑 5–15 个 AI 任务时，左侧栏很快会变成一条翻不到头的长列表：很难一眼看清哪些还在跑、哪些刚跑完等你确认、哪些已经看过了。

这个看板在左侧栏增加了一个「活动看板」入口，按你的注意力状态自动把所有对话分成 4 列：

1. **待处理**：本地任务排队队列，支持高优筛选、新建任务、直接拖进「正在处理」交给 AI。
2. **正在处理**：当前正在运行的 AI 对话（支持多机器统一汇总）。
3. **待我确认**：AI 刚刚跑完还没看过的对话（带 T3 原生绿色对勾）、等待你审批/回复的对话，以及异常中断的对话。
4. **已看过 / 已归档**：已经确认过的对话，按「置顶优先，其余严格按最新时间倒序」排列；列头可轻量切换到近 7 天已归档列表随时恢复。

---

## 核心特性

- **看板内直接发任务不跳转**：新建任务弹窗里按 `Enter` 直接创建并交给 AI（`Shift+Enter` 换行），任务直接进入「正在处理」列，不打断当前看板视角。
- **模型与思考深度直选**：新建任务和预览回复里都能直接切换 Provider、模型与思考深度，按机器自动记忆上次选择。
- **直接粘贴截图与文件**：支持 `Cmd+V` / `Ctrl+V` 粘贴截图、拖拽文件或点击选文件，和原生聊天输入框一样顺手。
- **居中原生对话浮层**：单击任意卡片弹出原生对话时间线，可直接追问、切模型、停止运行、归档/暂缓/置顶，支持 `Alt+←` / `Alt+→` 连续翻看；打开即同步 T3 原生已读状态。
- **就地改对话名称**：看板卡片悬停点铅笔、预览浮层双击标题或点铅笔，以及项目/列表视图里都能直接重命名，原生同步到左侧栏和多设备。
- **多视图与批量整理**：支持「看板 / 项目 / 列表」三种视图，按机器、项目、人工/自动任务、自定义专题筛选，支持一键清理超 3 天沉睡线程。

---

## 30 秒快速上手（无需安装任何开发环境）

当前预构建包适配 **T3 Code v0.1.16**（可在 T3 Code「关于」中查看版本号）。

### 方式一：macOS / Linux 一行命令自动下载（推荐）

打开终端执行：

```bash
curl -fsSL https://raw.githubusercontent.com/fingerless-527/t3code-kanban/main/scripts/install-release.sh | bash
```

### 方式二：Windows PowerShell 一行命令自动下载

打开 PowerShell 执行：

```powershell
irm https://raw.githubusercontent.com/fingerless-527/t3code-kanban/main/scripts/install-release.ps1 | iex
```

### 方式三：手动下载压缩包

1. 打开 [Releases 页面](https://github.com/fingerless-527/t3code-kanban/releases/latest)，下载 `t3code-kanban-dist-v0.1.16.zip`。
2. 解压到一个固定不会误删的目录（例如 `~/.t3code-kanban/dist` 或 `D:\t3code-kanban\dist`），确认里面直接包含 `index.html`。

### 在 T3 Code 里启用

1. 在 T3 Code 顶部菜单栏点 **视图 -> 使用自定义前端…**（英文版为 **View -> Use Custom Frontend…**）。
2. 选择刚刚解压出来的 `dist` 文件夹，点击 **信任并使用**。
3. 点击左侧栏的 **活动看板**（或底部菜单里的 **Kanban**）即可进入。

> **想恢复官方原版？** 在顶部菜单栏点「视图 -> 恢复默认前端（或清除自定义前端）」即可秒切回原版，不会丢失任何历史对话。

---

## 开发者从源码自行构建

如果你希望查看全部源码或适配后续新版本 T3 Code（需本机已有 `git`、`node`、`pnpm`、`vp`）：

```bash
git clone https://github.com/fingerless-527/t3code-kanban.git
cd t3code-kanban
./scripts/build-from-source.sh v0.1.16
```

脚本会自动浅克隆对应版本的 `pingdotgg/t3code`，应用 `patches/` 补丁和 `overlay/` 看板源码，通过静态检查后生成 `dist/` 目录。

---

## 常见问题

- **会修改我的 T3 Code 安装包吗？** 不会。走的是官方自带的 Custom Frontend 加载机制，原安装包一字节不动。
- **会收集或上传我的对话数据吗？** 不会。纯本地静态前端，只与你自己的 T3 Code 服务端通信，无任何第三方请求或统计埋点。
- **以后 T3 Code 官方升级版本怎么办？** 在本仓库 Releases 下载对应新版本的压缩包覆盖解压，或在 T3 菜单里切回默认前端等待跟版即可。

---

## 作者与开源协议

由 **会飞的三十（[fingerless-527](https://github.com/fingerless-527)）** 维护——平时做传统业务、不手写代码，但习惯用 AI 亲手造自己每天真要用的小工具。

本项目基于 [MIT License](LICENSE) 开源，核心框架基于 [pingdotgg/t3code](https://github.com/pingdotgg/t3code)（MIT）。
