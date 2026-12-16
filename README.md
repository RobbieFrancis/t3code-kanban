<p align="center">
  <img src="./assets/logo.svg" width="76" height="76" alt="T3 Code Kanban logo" />
</p>

<h1 align="center">T3 Code Kanban</h1>

<p align="center">An attention-first 4-column Kanban board built right into T3 Code.</p>

<p align="center">
  <a href="https://github.com/fingerless-527/t3code-kanban/releases/latest"><strong>Download</strong></a> ·
  <a href="#install-in-30-seconds">Quick Start</a> ·
  <a href="#let-your-agent-install-it">Agent Install</a> ·
  <a href="#build-from-source">Build from Source</a> ·
  <a href="./README_CN.md">简体中文</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/T3_Code-v0.1.16-111827?style=flat-square" alt="T3 Code v0.1.16" />
  <img src="https://img.shields.io/badge/License-MIT-3B82F6?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/Binary_Patch-None-10B981?style=flat-square" alt="No Binary Patch" />
</p>

<p align="center">
  <img src="./assets/hero-board.png" width="100%" alt="T3 Code Kanban 4-column attention board: Todo, Running, Needs Review with native green checkmark, and Viewed/Archived" />
</p>

When you run 5–15 AI agents in parallel across projects and machines, a flat sidebar turns into noise. You stop seeing what is still running, what just finished waiting for your review, and what you have already checked.

**T3 Code Kanban** drops a calm, attention-driven Kanban workspace straight into [T3 Code](https://github.com/pingdotgg/t3code) via its official **Use Custom Frontend** loader — no separate server, no binary hacks, and one click to revert anytime.

---

## How it organizes your attention

| Column | What lands here | What you do |
| --- | --- | --- |
| **Todo** (`待处理`) | Your local task queue, filterable by high priority | Press `Enter` to add, or drag a card into **Running** to spin up an agent |
| **Running** (`正在处理`) | Active threads executing across local and linked remote hosts | Watch live progress or click to inspect / stop |
| **Needs Review** (`待我确认`) | Newly completed runs (native green `✓`), pending approvals, and errors | Click once to review in the centered modal, reply, or archive |
| **Viewed / Archived** (`已看过`) | Threads you have already checked, **pinned first, then strictly chronological** | Continue, pin, batch-archive stale items, or toggle 7-day archive |

---

## What you get

- **Stay on the board.** Create a task and hit `Enter` (`Shift+Enter` for newline) — it dispatches directly into **Running** without yanking you away to another view.
- **Native timeline modal.** Click any card to read the full native T3 conversation, send follow-ups, paste screenshots (`Cmd+V` / `Ctrl+V`), drag files, or switch models and reasoning effort on the fly.
- **Native read-state sync.** Opening a card syncs T3's visited watermark automatically, so green checkmarks clear across both the board and the stock sidebar.
- **Inline thread renaming.** Rename any thread right on a Kanban card, inside the modal header, or in Projects and List views — synced natively across devices.
- **Three views, zero clutter.** Flip between **Board**, **Projects**, and **List** views; filter by host, project, human vs. automated runs, custom collections, or 48h active window.
- **100% local & reversible.** Talks only to your own T3 Code server. Zero analytics, zero external servers, zero modifications to the T3 Code app binary.

<p align="center">
  <img src="./assets/hero-modal.png" width="100%" alt="Centered native T3 thread preview modal with inline rename, screenshot attachment, model/effort picker, and quick reply" />
</p>

---

## Install in 30 seconds

Matches **T3 Code v0.1.16** *(check yours in T3 Code → About)*. No Node, Git, or build tools needed.

| Platform | Command |
| --- | --- |
| **macOS / Linux** | `curl -fsSL https://raw.githubusercontent.com/fingerless-527/t3code-kanban/main/scripts/install-release.sh \| bash` |
| **Windows (PowerShell)** | `irm https://raw.githubusercontent.com/fingerless-527/t3code-kanban/main/scripts/install-release.ps1 \| iex` |
| **Manual zip** | Download `t3code-kanban-dist-v0.1.16.zip` from [Releases](https://github.com/fingerless-527/t3code-kanban/releases/latest) and unzip |

Then load it inside T3 Code:

1. Open **View → Use Custom Frontend…** (`视图 → 使用自定义前端…`) in the top menu bar.
2. Pick the unzipped `dist` folder containing `index.html` (default: `~/.t3code-kanban/dist`) and click **Trust & Use**.
3. Open **活动看板** in the sidebar.

### Let your agent install it

Prefer not to touch a terminal? Paste this into T3 Code (or Claude Code / Codex):

```text
Download and unpack the latest prebuilt release of https://github.com/fingerless-527/t3code-kanban into ~/.t3code-kanban/dist using its install script, verify index.html exists, and print the exact folder path for me to select in View -> Use Custom Frontend. Do not modify the T3 Code app binary or desktop-settings.json.
```

---

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `Enter` / `Shift+Enter` | Dispatch new task or quick reply / insert newline |
| `Alt+←` / `Alt+→` | Step to previous / next thread inside preview modal |
| `Esc` | Cancel inline rename, or close the open modal |
| `Cmd+V` / `Ctrl+V` | Paste screenshots or files directly into new task or reply |
| Double-click card | Jump straight into the full native T3 thread view |
| Double-click modal title | Rename thread inline |

---

## Build from source

Requires `git`, `node`, `pnpm`, and `vp` (Vite+ CLI, matching upstream `pingdotgg/t3code`).

```bash
git clone https://github.com/fingerless-527/t3code-kanban.git
cd t3code-kanban
./scripts/build-from-source.sh v0.1.16
```

This shallow-clones `pingdotgg/t3code` at the matching version tag, applies the minimal 4-file sidebar patch in [`patches/`](./patches) plus [`overlay/`](./overlay), and outputs a clean `dist/` folder.

---

## "Wait — what does this touch?"

Nothing permanent.

- **App binary:** Untouched. Uses T3 Code's built-in Custom Frontend loader.
- **Your data:** Stays 100% local in your T3 Code server and browser `localStorage` (for local queue, collections, and view preferences). Zero external network calls.
- **Reverting:** Open **View → Use Default Frontend** (or clear Custom Frontend) to switch back to stock T3 Code in one click.
- **Upgrading T3 Code:** Grab the matching release zip here, or run `./scripts/build-from-source.sh <new-tag>`.

---

## Author & License

Built by **会飞的三十 ([fingerless-527](https://github.com/fingerless-527))** — a non-coder from traditional business building calm, daily-driven AI tools & workflows.

Released under the [MIT License](LICENSE). Built on top of [pingdotgg/t3code](https://github.com/pingdotgg/t3code) (MIT).
