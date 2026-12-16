/* oxlint-disable t3code/no-untranslated-copy -- personal Chinese kanban fork */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts";

import type { CollectionStatus } from "./kanbanStorage";

export const SEVEN_DAYS_MS = 7 * 24 * 3_600_000;

export const PROJECT_DOT_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#84cc16",
  "#f97316",
] as const;

export type BoardColumnId = "todo" | "running" | "confirm" | "viewed";

export interface EnrichedThread {
  readonly key: string;
  readonly thread: EnvironmentThreadShell;
  readonly projectTitle: string;
  readonly projectColor: string;
  readonly workspaceRoot: string | null;
  readonly hostLabel: string;
  readonly shortHost: string;
  readonly isWorking: boolean;
  readonly isSettled: boolean;
  readonly isSnoozed: boolean;
  readonly isAuto: boolean;
  readonly isUnseenDone: boolean;
  readonly isNeverVisitedDone: boolean;
  readonly needsInput: boolean;
  readonly isError: boolean;
  readonly openPrCount: number;
  readonly updatedMs: number;
  readonly ageHours: number;
  readonly column: "running" | "confirm" | "viewed" | "archived";
}

export interface ProjectSummaryEntry {
  readonly key: string;
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly title: string;
  readonly color: string;
  readonly shortHost: string;
  readonly items: EnrichedThread[];
}

export interface CardSnippet {
  readonly text: string;
  readonly tone: "error" | "warning" | "primary" | "muted";
}

export function hashColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PROJECT_DOT_COLORS[hash % PROJECT_DOT_COLORS.length]!;
}

export function shortenHost(label: string): string {
  if (/primary|this machine|本机/i.test(label)) return "Local";
  if (/mac\s*mini/i.test(label)) return "Mini";
  if (/air/i.test(label)) return "Air";
  if (/win/i.test(label)) return "Win";
  return label.length > 8 ? `${label.slice(0, 8)}…` : label;
}

export function formatAge(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0.15) return "刚刚";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m前`;
  if (hours < 24) return `${Math.round(hours)}h前`;
  return `${Math.round(hours / 24)}天前`;
}

export function isAutomatedThread(thread: EnvironmentThreadShell): boolean {
  const id = String(thread.id);
  if (id.startsWith("thread:project:") || id.startsWith("thread:subagent:")) return true;
  if (thread.workflowRun !== null) return true;
  if (thread.source?.createdBy === "agent") return true;
  return false;
}

export function isCompletedRunStatus(thread: EnvironmentThreadShell): boolean {
  const completedAt = thread.latestRun?.completedAt;
  if (!completedAt) return false;
  const runStatus = thread.latestRun?.status;
  return runStatus !== "interrupted" && runStatus !== "cancelled" && runStatus !== "failed";
}

export function collectionStatusLabel(status: CollectionStatus): string {
  switch (status) {
    case "planned":
      return "待开始";
    case "in_progress":
      return "推进中";
    case "review":
      return "待验收";
    case "done":
      return "已验收";
  }
}

function cleanSnippetLine(raw: string): string {
  const firstMeaningful =
    raw
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(/^[\s>#*-]+/, "")
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
          .replace(/[`*_~]+/g, "")
          .trim(),
      )
      .find((line) => line.length > 0) ?? "";
  const compact = firstMeaningful.replace(/\s+/g, " ");
  return compact.length > 72 ? `${compact.slice(0, 72)}…` : compact;
}

export function extractCardSnippet(item: EnrichedThread): CardSnippet | null {
  if (item.isError) {
    const err = item.thread.runtime?.lastError?.trim();
    return {
      text: err ? cleanSnippetLine(err) : "运行异常中断",
      tone: "error",
    };
  }
  if (item.thread.hasPendingApprovals) {
    return { text: "等待确认命令权限", tone: "warning" };
  }
  if (item.thread.hasPendingUserInput) {
    return { text: "AI 正在等你选择或回答", tone: "warning" };
  }
  if (item.thread.hasActionableProposedPlan) {
    return { text: "方案已就绪，点击可批准执行", tone: "primary" };
  }
  if (item.column === "confirm") {
    const latest = item.thread.source?.latestVisibleMessage;
    if (latest?.text) {
      const cleaned = cleanSnippetLine(latest.text);
      if (cleaned) return { text: cleaned, tone: "muted" };
    }
  }
  if (item.thread.goal?.objective) {
    return { text: cleanSnippetLine(item.thread.goal.objective), tone: "muted" };
  }
  return null;
}
