# T3 Code Kanban

English · [简体中文](README_CN.md)

An attention-based 4-column Kanban workspace for [T3 Code](https://github.com/pingdotgg/t3code), built for running multiple AI coding & research agents in parallel without losing track of what needs you.

> Works through T3 Code's official **Use Custom Frontend** mechanism. Zero changes to the T3 Code binary, zero external telemetry or servers, and one click to revert to the stock UI anytime.

---

## Why This Exists

Once you run 5–15 AI threads in parallel across projects and machines, a flat sidebar list quickly turns into noise. It becomes hard to tell what is still running, what just finished waiting for your review, and what you have already checked.

T3 Code Kanban adds a dedicated **Kanban** workspace right inside T3 Code's sidebar and organizes your threads by attention state:

1. **Todo (`待处理`)** — Local task queue with priority filtering. Drag a card into Running (or click launch) to spin up a thread immediately.
2. **Running (`正在处理`)** — Threads currently executing across your local or linked environments.
3. **Needs Review (`待我确认`)** — Newly finished runs (marked with T3's native green checkmark), threads waiting for your input/approval, and interrupted runs.
4. **Viewed / Archived (`已看过 / 已归档`)** — Threads you have already reviewed, sorted with **pinned first**, then strictly chronological. Switch to the compact Archived tab to review or restore settled items from the last 7 days.

---

## Highlights

- **Direct In-Board Dispatch** — Press `Enter` in the New Task modal (`Shift+Enter` for newline) to create and immediately dispatch a thread without leaving the Kanban board.
- **Model & Reasoning Effort Picker** — Choose provider, model, and reasoning effort directly from the new task modal or the thread preview composer, with per-environment memory.
- **Paste, Drag-Drop & Attach Files** — Paste screenshots (`Cmd+V` / `Ctrl+V`), drag files, or pick images/documents in both new task and quick-reply flows.
- **Centered Native Thread Modal** — Click any card to inspect the native T3 timeline, reply in place, stop a run, settle/snooze/pin, or step across cards with `Alt+←` / `Alt+→`. Viewing a card automatically syncs T3's native visited watermark.
- **Inline Thread Renaming** — Rename any thread right on a Kanban card, inside the preview modal header, or in Projects/List views — synced natively across sidebar and devices.
- **Board, Projects & List Views** — Filter by environment, project, human vs. automated runs, custom collections, or 48h active window; batch-archive stale threads in one click.

---

## Quick Start (30 Seconds — No Dev Tools Required)

Matches **T3 Code v0.1.16** (check your installed version in T3 Code -> About).

### Option A: One-Command Download (macOS / Linux)

```bash
curl -fsSL https://raw.githubusercontent.com/fingerless-527/t3code-kanban/main/scripts/install-release.sh | bash
```

### Option B: One-Command Download (Windows PowerShell)

```powershell
irm https://raw.githubusercontent.com/fingerless-527/t3code-kanban/main/scripts/install-release.ps1 | iex
```

### Option C: Manual Download

1. Open [Releases](https://github.com/fingerless-527/t3code-kanban/releases/latest) and download `t3code-kanban-dist-v0.1.16.zip`.
2. Unzip it to a stable folder (for example `~/.t3code-kanban/dist` or `C:\Users\<you>\.t3code-kanban\dist`). Make sure `index.html` is directly inside that folder.

### Load in T3 Code

1. In T3 Code's top menu bar, open **View -> Use Custom Frontend…** (`视图 -> 使用自定义前端…`).
2. Select the `dist` folder containing `index.html` and click **Trust & Use**.
3. Click **活动看板** (or **Kanban** in the sidebar utility menu).

> **Switching back anytime:** Open **View -> Use Default Frontend** (or clear the Custom Frontend setting) to return to stock T3 Code immediately.

---

## Build from Source (Developers)

Requires `git`, `node`, `pnpm`, and `vp` (Vite+ CLI, as used by upstream `pingdotgg/t3code`).

```bash
git clone https://github.com/fingerless-527/t3code-kanban.git
cd t3code-kanban
./scripts/build-from-source.sh v0.1.16
```

The script shallow-clones `pingdotgg/t3code` at the matching version tag, applies `patches/t3code-v0.1.16-sidebar.patch` + `overlay/`, runs lint checks, and builds a clean `dist/` folder ready for T3 Code's Custom Frontend.

---

## Privacy & Safety

- **Zero binary patches** — Uses T3 Code's documented Custom Frontend loader.
- **100% local-only** — Talks exclusively to your own T3 Code server/environments. No analytics, no external APIs, no cloud sync servers.
- **Clean source** — Every file in `overlay/` and `patches/` is plain, readable TypeScript/TSX.

---

## Author & License

Built by **会飞的三十 ([fingerless-527](https://github.com/fingerless-527))** — a non-coder building calm, daily-driven AI tools & workflows.

Released under the [MIT License](LICENSE). Built on top of [pingdotgg/t3code](https://github.com/pingdotgg/t3code) (MIT).
