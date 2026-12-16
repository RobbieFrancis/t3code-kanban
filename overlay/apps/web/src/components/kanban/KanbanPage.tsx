/* oxlint-disable t3code/no-untranslated-copy, shadcn/no-arbitrary-values -- community Chinese kanban frontend */
import {
  scopeProjectRef,
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { hasUnseenCompletion } from "@t3tools/client-runtime/state/thread-status";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import {
  DEFAULT_SERVER_SETTINGS,
  type EnvironmentId,
  type ModelSelection,
  type ProjectId,
} from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowUpRightIcon,
  BellIcon,
  BellOffIcon,
  CheckIcon,
  CircleCheckIcon,
  ClockIcon,
  FolderKanbanIcon,
  GitBranchIcon,
  KanbanSquareIcon,
  ListIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PencilIcon,
  PinIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  TagIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";

import { isElectron } from "~/env";
import { cn, newMessageId, newThreadId } from "~/lib/utils";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useThreadActions } from "../../hooks/useThreadActions";
import {
  deriveProviderInstanceEntries,
  isProviderInstancePickerReady,
  resolveProjectDefaultProviderModelSelection,
} from "../../providerInstances";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useEnvironments } from "../../state/environments";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { environmentServerConfigsAtom } from "../../state/server";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { buildThreadRouteParams } from "../../threadRoutes";
import { DEFAULT_INTERACTION_MODE, DEFAULT_RUNTIME_MODE } from "../../types";
import { useUiStateStore } from "../../uiStateStore";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { Button } from "../ui/button";
import { SidebarInset } from "../ui/sidebar";
import { toastManager } from "../ui/toast";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import {
  type KanbanStagedAttachment,
  deleteQueuedTodoAttachments,
  getQueuedTodoAttachmentCount,
  revokeKanbanAttachments,
  setQueuedTodoAttachments,
  takeQueuedTodoAttachments,
  uploadKanbanAttachmentsForTurn,
} from "./kanbanAttachments";
import { loadLastKanbanModel } from "./KanbanModelPicker";
import { KanbanNewTaskModal, type NewTaskDraftPayload } from "./KanbanNewTaskModal";
import { KanbanPreviewDrawer } from "./KanbanPreviewDrawer";
import {
  COLLECTION_COLORS,
  createKanbanId,
  isoHoursFromNow,
  loadKanbanCollections,
  loadKanbanPrefs,
  loadKanbanTodos,
  nowIsoString,
  playSoftNotificationTone,
  saveKanbanCollections,
  saveKanbanPrefs,
  saveKanbanTodos,
  type CollectionStatus,
  type KanbanCollection,
  type KanbanPrefs,
  type KanbanScopeFilter,
  type KanbanTodoItem,
  type KanbanViewMode,
  type TodoColumnFilter,
} from "./kanbanStorage";

const SEVEN_DAYS_MS = 7 * 24 * 3_600_000;
const PROJECT_DOT_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#84cc16",
  "#f97316",
] as const;

type BoardColumnId = "todo" | "running" | "confirm" | "viewed";

interface EnrichedThread {
  readonly key: string;
  readonly thread: EnvironmentThreadShell;
  readonly projectTitle: string;
  readonly projectColor: string;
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

function hashColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PROJECT_DOT_COLORS[hash % PROJECT_DOT_COLORS.length]!;
}

function shortenHost(label: string): string {
  const trimmed = label.trim();
  if (!trimmed || /primary|this machine|local|本机/i.test(trimmed)) return "本机";
  return trimmed.length > 10 ? `${trimmed.slice(0, 10)}…` : trimmed;
}

function formatAge(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0.15) return "刚刚";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m前`;
  if (hours < 24) return `${Math.round(hours)}h前`;
  return `${Math.round(hours / 24)}天前`;
}

function isAutomatedThread(thread: EnvironmentThreadShell): boolean {
  const id = String(thread.id);
  if (id.startsWith("thread:project:") || id.startsWith("thread:subagent:")) return true;
  if (thread.workflowRun !== null) return true;
  if (thread.source?.createdBy === "agent") return true;
  return false;
}

function isCompletedRunStatus(thread: EnvironmentThreadShell): boolean {
  const completedAt = thread.latestRun?.completedAt;
  if (!completedAt) return false;
  const runStatus = thread.latestRun?.status;
  return runStatus !== "interrupted" && runStatus !== "cancelled" && runStatus !== "failed";
}

function collectionStatusLabel(status: CollectionStatus): string {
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

export function KanbanPage() {
  const navigate = useNavigate();
  const { environments } = useEnvironments();
  const projects = useProjects();
  const rawThreads = useVisibleThreadShells();
  const threadLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const nowIso = useNowMinute();
  const threadActions = useThreadActions();
  const handleNewThread = useNewThreadHandler();
  const startThreadTurn = useOrchestrationCommand(threadEnvironment.startTurn);
  const visitThreadCommand = useOrchestrationCommand(threadEnvironment.visit);
  const markThreadUnreadCommand = useOrchestrationCommand(threadEnvironment.markUnread);
  const updateThreadMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata);

  const [prefs, setPrefs] = useState<KanbanPrefs>(loadKanbanPrefs);
  const [todos, setTodos] = useState<readonly KanbanTodoItem[]>(loadKanbanTodos);
  const [collections, setCollections] =
    useState<readonly KanbanCollection[]>(loadKanbanCollections);
  const [search, setSearch] = useState("");
  const [dragOverCol, setDragOverCol] = useState<BoardColumnId | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(new Set());

  const [addingTodo, setAddingTodo] = useState(false);

  const [addingCollection, setAddingCollection] = useState(false);
  const [col4Mode, setCol4Mode] = useState<"viewed" | "archived">("viewed");
  const [colName, setColName] = useState("");
  const [tagMenuThreadKey, setTagMenuThreadKey] = useState<string | null>(null);
  const [editingThreadKey, setEditingThreadKey] = useState<string | null>(null);
  const cardRenameHandledRef = useRef(false);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const prevRunningRef = useRef<ReadonlySet<string> | null>(null);

  const updatePrefs = (patch: Partial<KanbanPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveKanbanPrefs(next);
      return next;
    });
  };

  const envLabelMap = new Map<EnvironmentId, string>();
  for (const env of environments) {
    envLabelMap.set(env.environmentId, env.label);
  }

  const activeProjects = projects
    .filter((p) => p.archivedAt == null)
    .map((p) => ({
      project: p,
      key: `${p.environmentId}:${p.id}`,
      hostLabel: envLabelMap.get(p.environmentId) ?? "本机",
      color: hashColor(`${p.environmentId}:${p.id}`),
    }));

  const projectMap = new Map<
    string,
    { project: EnvironmentProject; hostLabel: string; color: string }
  >();
  for (const entry of activeProjects) {
    projectMap.set(entry.key, entry);
  }

  const defaultNewTaskProjectKey =
    (prefs.projectFilter !== "ALL" && projectMap.has(prefs.projectFilter)
      ? prefs.projectFilter
      : "") ||
    activeProjects.find(
      (p) => prefs.envFilter === "ALL" || p.project.environmentId === prefs.envFilter,
    )?.key ||
    activeProjects[0]?.key ||
    "";

  const nowMs = Date.parse(nowIso);
  const enrichedThreads: EnrichedThread[] = [];
  for (const thread of rawThreads) {
    if (thread.archivedAt !== null || thread.deletedAt !== null) continue;
    const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    const pEntry = projectMap.get(`${thread.environmentId}:${thread.projectId}`);
    const hostLabel = pEntry?.hostLabel ?? envLabelMap.get(thread.environmentId) ?? "本机";
    const isWorking = isThreadWorking(thread);
    const isSettled = thread.settledOverride === "settled";
    const isSnoozed = effectiveSnoozed(thread, { now: nowIso });
    const updatedMs = Date.parse(thread.updatedAt || thread.createdAt) || nowMs;
    const ageHours = Math.max(0, (nowMs - updatedMs) / 3_600_000);

    if ((isSettled || isSnoozed) && nowMs - updatedMs > SEVEN_DAYS_MS) {
      continue;
    }

    const status = thread.runtime?.status ?? thread.latestRun?.status ?? "";
    const isError =
      status === "interrupted" || status === "failed" || Boolean(thread.runtime?.lastError);
    const needsInput =
      thread.hasPendingApprovals ||
      thread.hasPendingUserInput ||
      thread.pendingSubagentRequest != null ||
      thread.hasActionableProposedPlan;
    const openPrCount = thread.pullRequests.filter((pr) => pr.snapshot?.state === "open").length;
    const isAuto = isAutomatedThread(thread);
    const lastVisitedAt = resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      threadLastVisitedAtById[key],
    );
    const isUnseenDone = hasUnseenCompletion({ latestRun: thread.latestRun, lastVisitedAt });
    const isNeverVisitedDone = !lastVisitedAt && isCompletedRunStatus(thread);

    const needsAttention = needsInput || isError || isUnseenDone || isNeverVisitedDone;
    const column: "running" | "confirm" | "viewed" | "archived" =
      isSettled || isSnoozed
        ? "archived"
        : isWorking
          ? "running"
          : needsAttention
            ? "confirm"
            : "viewed";

    enrichedThreads.push({
      key,
      thread,
      projectTitle: pEntry?.project.title ?? "未分类",
      projectColor: pEntry?.color ?? hashColor(String(thread.projectId)),
      hostLabel,
      shortHost: shortenHost(hostLabel),
      isWorking,
      isSettled,
      isSnoozed,
      isAuto,
      isUnseenDone,
      isNeverVisitedDone,
      needsInput,
      isError,
      openPrCount,
      updatedMs,
      ageHours,
      column,
    });
  }

  const comparePinnedThenRecent = (a: EnrichedThread, b: EnrichedThread) => {
    const pinDiff = Number(b.thread.pinnedAt !== null) - Number(a.thread.pinnedAt !== null);
    if (pinDiff !== 0) return pinDiff;
    return b.updatedMs - a.updatedMs;
  };

  const rank = (item: EnrichedThread) => {
    if (item.isWorking) return 0;
    if (item.needsInput) return 1;
    if (item.isError) return 2;
    if (item.isUnseenDone) return 3;
    if (item.isNeverVisitedDone) return 4;
    if (item.thread.pinnedAt !== null) return 5;
    return 6;
  };
  enrichedThreads.sort((a, b) => rank(a) - rank(b) || b.updatedMs - a.updatedMs);

  const runningSignature = enrichedThreads
    .filter((t) => t.column === "running")
    .map((t) => t.key)
    .join("|");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- fires imperative toastManager notification and Web Audio chime when an external run finishes into Review
  useEffect(() => {
    const currentRunning = new Set(runningSignature ? runningSignature.split("|") : []);
    if (prevRunningRef.current !== null && prefs.notifyOnReview) {
      for (const prevKey of prevRunningRef.current) {
        if (!currentRunning.has(prevKey)) {
          const item = enrichedThreads.find((t) => t.key === prevKey);
          if (item && item.column === "confirm") {
            toastManager.add({
              type: item.isError ? "error" : "info",
              title: item.isError ? "线程异常中断" : "已完成，待你确认",
              description: `${item.projectTitle} · ${item.thread.title}`,
            });
            playSoftNotificationTone();
          }
        }
      }
    }
    prevRunningRef.current = currentRunning;
  }, [runningSignature, prefs.notifyOnReview, enrichedThreads]);

  const activeCollection = collections.find((c) => c.id === prefs.collectionFilter) ?? null;

  const q = search.trim().toLowerCase();
  const colKeys = activeCollection ? new Set(activeCollection.threadKeys) : null;
  const filteredThreads = enrichedThreads.filter((item) => {
    if (prefs.scope === "human" && item.isAuto) return false;
    if (prefs.scope === "auto" && !item.isAuto) return false;
    if (prefs.envFilter !== "ALL" && item.thread.environmentId !== prefs.envFilter) return false;
    if (
      prefs.projectFilter !== "ALL" &&
      `${item.thread.environmentId}:${item.thread.projectId}` !== prefs.projectFilter
    ) {
      return false;
    }
    if (colKeys && !colKeys.has(item.key)) return false;
    if (q) {
      const prText = item.thread.pullRequests.map((p) => `#${p.number}`).join(" ");
      const hay =
        `${item.thread.title} ${item.projectTitle} ${item.hostLabel} ${item.thread.branch ?? ""} ${prText}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredTodos = todos.filter((todo) => {
    if (prefs.envFilter !== "ALL" && todo.environmentId !== prefs.envFilter) return false;
    if (
      prefs.projectFilter !== "ALL" &&
      `${todo.environmentId}:${todo.projectId}` !== prefs.projectFilter
    ) {
      return false;
    }
    if (q && !`${todo.title} ${todo.prompt} ${todo.projectTitle}`.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const runningItems = filteredThreads
    .filter((t) => t.column === "running")
    .sort(comparePinnedThenRecent);
  const confirmItems = filteredThreads.filter((t) => t.column === "confirm");
  const viewedItems = filteredThreads
    .filter(
      (t) =>
        t.column === "viewed" &&
        (!prefs.hideStale48h ||
          t.ageHours <= 48 ||
          t.openPrCount > 0 ||
          t.thread.pinnedAt !== null),
    )
    .sort(comparePinnedThenRecent);
  const archivedItems = filteredThreads
    .filter((t) => t.column === "archived")
    .sort(comparePinnedThenRecent);
  const stale3dCandidates = viewedItems.filter(
    (t) => t.ageHours > 72 && t.thread.pinnedAt === null && t.openPrCount === 0,
  );

  const openThread = (thread: EnvironmentThreadShell) => {
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
    });
  };

  const handleRenameThread = async (item: EnrichedThread, rawTitle: string): Promise<boolean> => {
    const trimmed = rawTitle.trim();
    if (!trimmed) {
      toastManager.add({ type: "warning", title: "对话名称不能为空" });
      return false;
    }
    if (trimmed === item.thread.title.trim()) {
      return true;
    }
    const result = await updateThreadMetadata({
      environmentId: item.thread.environmentId,
      input: { threadId: item.thread.id, title: trimmed },
    });
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: "重命名失败",
        description: "请检查该机器连接状态后重试",
      });
      return false;
    }
    return true;
  };

  const startCardRename = (key: string) => {
    cardRenameHandledRef.current = false;
    setEditingThreadKey(key);
  };

  const cancelCardRename = () => {
    cardRenameHandledRef.current = true;
    setEditingThreadKey(null);
  };

  const commitCardRename = (item: EnrichedThread, rawTitle: string) => {
    if (cardRenameHandledRef.current) return;
    cardRenameHandledRef.current = true;
    setEditingThreadKey(null);
    void handleRenameThread(item, rawTitle);
  };

  const handleMarkThreadViewed = (item: EnrichedThread) => {
    const visitedAt = nowIsoString();
    useUiStateStore.getState().markThreadVisited(item.key, visitedAt);
    void visitThreadCommand({
      environmentId: item.thread.environmentId,
      input: { threadId: item.thread.id, visitedAt },
    });
  };

  const handleMarkThreadUnread = (item: EnrichedThread) => {
    void markThreadUnreadCommand({
      environmentId: item.thread.environmentId,
      input: { threadId: item.thread.id },
    });
  };

  const handleSettle = (item: EnrichedThread) => {
    void threadActions.settleThread(scopeThreadRef(item.thread.environmentId, item.thread.id));
  };

  const handleUnsettle = (item: EnrichedThread) => {
    if (item.isSnoozed) {
      void threadActions.unsnoozeThread(scopeThreadRef(item.thread.environmentId, item.thread.id));
    } else {
      void threadActions.unsettleThread(scopeThreadRef(item.thread.environmentId, item.thread.id));
    }
  };

  const handleSnooze48h = (item: EnrichedThread) => {
    void threadActions.snoozeThread(
      scopeThreadRef(item.thread.environmentId, item.thread.id),
      isoHoursFromNow(48),
    );
  };

  const handleTogglePin = (item: EnrichedThread) => {
    const ref = scopeThreadRef(item.thread.environmentId, item.thread.id);
    if (item.thread.pinnedAt !== null) {
      void threadActions.unpinThread(ref);
    } else {
      void threadActions.pinThread(ref);
    }
  };

  const handleBatchSettleStale = async () => {
    if (stale3dCandidates.length === 0) return;
    const count = stale3dCandidates.length;
    await Promise.all(
      stale3dCandidates.map(async (item) => {
        await threadActions.settleThread(scopeThreadRef(item.thread.environmentId, item.thread.id));
      }),
    );
    toastManager.add({
      type: "success",
      title: `已批量归档 ${count} 条超 3 天线程`,
    });
  };

  const handleBatchSelected = async (mode: "settle" | "snooze") => {
    const targets = filteredThreads.filter((t) => selectedKeys.has(t.key));
    if (targets.length === 0) return;
    const until = isoHoursFromNow(48);
    await Promise.all(
      targets.map(async (item) => {
        const ref = scopeThreadRef(item.thread.environmentId, item.thread.id);
        if (mode === "settle") {
          await threadActions.settleThread(ref);
        } else {
          await threadActions.snoozeThread(ref, until);
        }
      }),
    );
    setSelectedKeys(new Set());
    toastManager.add({
      type: "success",
      title: `已批量${mode === "settle" ? "归档" : "暂缓 2 天"} ${targets.length} 条线程`,
    });
  };

  const resolveDirectDispatchModel = (
    environmentId: EnvironmentId,
    project: EnvironmentProject | null,
    explicit: ModelSelection | null | undefined,
  ): ModelSelection | null => {
    const serverConfig = appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId);
    const providers = serverConfig?.providers ?? [];
    const entries = deriveProviderInstanceEntries(providers);

    const isValidOnEnv = (sel: ModelSelection | null | undefined): sel is ModelSelection => {
      if (!sel || !sel.model) return false;
      if (entries.length === 0) return true;
      return entries.some(
        (e) =>
          e.instanceId === sel.instanceId &&
          (e.enabled || isProviderInstancePickerReady(e)) &&
          e.models.some((m) => m.slug === sel.model),
      );
    };

    if (isValidOnEnv(explicit)) return explicit;
    const saved = loadLastKanbanModel(environmentId);
    if (isValidOnEnv(saved)) return saved;

    const settings = serverConfig?.settings ?? DEFAULT_SERVER_SETTINGS;
    const projSettings = resolveProjectSettings(settings, project?.id ?? null, project);
    if (isValidOnEnv(projSettings.settings.defaultModelSelection)) {
      return projSettings.settings.defaultModelSelection;
    }

    const fallback = resolveProjectDefaultProviderModelSelection(
      providers,
      settings,
      project?.id ?? null,
    );
    if (isValidOnEnv(fallback)) return fallback;

    const firstReady = entries.find(
      (e) => (isProviderInstancePickerReady(e) || e.enabled) && e.models.length > 0,
    );
    if (firstReady) {
      const m = firstReady.models.find((x) => x.isDefault) ?? firstReady.models[0];
      if (m) return createModelSelection(firstReady.instanceId, m.slug);
    }
    return explicit ?? saved ?? null;
  };

  const dispatchDirectKanbanThread = async (input: {
    readonly environmentId: EnvironmentId;
    readonly projectId: ProjectId;
    readonly project: EnvironmentProject | null;
    readonly projectTitle: string;
    readonly title: string;
    readonly prompt: string;
    readonly modelSelection?: ModelSelection | null | undefined;
    readonly attachments?: readonly KanbanStagedAttachment[] | undefined;
  }): Promise<ReturnType<typeof newThreadId> | null> => {
    const attachments = input.attachments ?? [];
    const modelSelection = resolveDirectDispatchModel(
      input.environmentId,
      input.project,
      input.modelSelection,
    );
    if (!modelSelection) {
      revokeKanbanAttachments(attachments);
      toastManager.add({
        type: "error",
        title: "目标机器暂无可用模型",
        description: "请检查该机器连接状态或在弹窗中手动选择一个模型",
      });
      return null;
    }

    const serverConfig = appAtomRegistry.get(environmentServerConfigsAtom).get(input.environmentId);
    const settings = serverConfig?.settings ?? DEFAULT_SERVER_SETTINGS;
    const runtimeMode =
      resolveProjectSettings(settings, input.project?.id ?? null, input.project).settings
        .defaultRuntimeMode ?? DEFAULT_RUNTIME_MODE;

    const threadId = newThreadId();
    const createdAt = nowIsoString();
    const cleanTitle = input.title.trim().slice(0, 80) || "看板新任务";

    try {
      const uploadedAttachments = await uploadKanbanAttachmentsForTurn(
        input.environmentId,
        attachments,
      );
      const result = await startThreadTurn({
        environmentId: input.environmentId,
        input: {
          threadId,
          message: {
            messageId: newMessageId(),
            role: "user",
            text: input.prompt.trim() || cleanTitle,
            attachments: uploadedAttachments,
          },
          modelSelection,
          titleSeed: cleanTitle,
          runtimeMode,
          interactionMode: DEFAULT_INTERACTION_MODE,
          dispatchMode: "queue",
          bootstrap: {
            createThread: {
              projectId: input.projectId,
              title: cleanTitle,
              modelSelection,
              runtimeMode,
              interactionMode: DEFAULT_INTERACTION_MODE,
              branch: null,
              worktreePath: null,
              createdAt,
            },
          },
          createdAt,
        },
      });
      if (result._tag === "Failure") {
        toastManager.add({
          type: "error",
          title: "直接启动失败",
          description: `无法在「${input.projectTitle}」直接发消息，请确认该机器已连接`,
        });
        return null;
      }
      for (const att of attachments) {
        if (att.type === "image" && att.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(att.previewUrl);
        }
      }
      return threadId;
    } catch (err) {
      toastManager.add({
        type: "error",
        title: "附件上传或启动失败",
        description: err instanceof Error ? err.message : "请稍后重试",
      });
      return null;
    }
  };

  const handleQueueNewTask = (payload: NewTaskDraftPayload) => {
    const title =
      payload.title ||
      (payload.attachments.length > 0
        ? `处理附件：${payload.attachments[0]!.name}`
        : payload.prompt.slice(0, 48));
    if (!title) return;
    const proj = projectMap.get(payload.projectKey) ?? activeProjects[0];
    if (!proj) {
      revokeKanbanAttachments(payload.attachments);
      toastManager.add({ type: "error", title: "请先在 T3 中添加至少一个项目" });
      return;
    }
    const item: KanbanTodoItem = {
      id: createKanbanId("todo"),
      title,
      prompt: payload.prompt || title,
      environmentId: proj.project.environmentId,
      projectId: proj.project.id,
      projectTitle: proj.project.title,
      hostLabel: proj.hostLabel,
      priority: payload.priority,
      modelSelection: payload.modelSelection,
      createdAt: nowIsoString(),
    };
    if (payload.attachments.length > 0) {
      setQueuedTodoAttachments(item.id, payload.attachments);
    }
    const next = [item, ...todos];
    setTodos(next);
    saveKanbanTodos(next);
    setAddingTodo(false);
    updatePrefs({ showTodoColumn: true });
    toastManager.add({ type: "success", title: `已加入待处理：${title.slice(0, 24)}` });
  };

  const handleLaunchNewTaskNow = async (payload: NewTaskDraftPayload) => {
    const proj = projectMap.get(payload.projectKey) ?? activeProjects[0];
    if (!proj) {
      revokeKanbanAttachments(payload.attachments);
      toastManager.add({ type: "error", title: "请先在 T3 中添加至少一个项目" });
      return;
    }
    const cleanTitle =
      payload.title ||
      (payload.attachments.length > 0
        ? `处理附件：${payload.attachments[0]!.name}`
        : payload.prompt.slice(0, 48));
    const prompt =
      payload.prompt && payload.title && payload.prompt !== payload.title
        ? `${payload.title}\n\n${payload.prompt}`
        : payload.prompt || payload.title || "请查看附上的图片或文件。";
    setAddingTodo(false);
    const createdThreadId = await dispatchDirectKanbanThread({
      environmentId: proj.project.environmentId,
      projectId: proj.project.id,
      project: proj.project,
      projectTitle: proj.project.title,
      title: cleanTitle,
      prompt,
      modelSelection: payload.modelSelection,
      attachments: payload.attachments,
    });
    if (createdThreadId) {
      toastManager.add({
        type: "success",
        title: `已直接发出：${cleanTitle.slice(0, 24)}`,
        description: `${proj.project.title} · 已进入「正在处理」列`,
      });
    }
  };

  const handleDeleteTodo = (id: string) => {
    deleteQueuedTodoAttachments(id);
    const next = todos.filter((t) => t.id !== id);
    setTodos(next);
    saveKanbanTodos(next);
  };

  const handleLaunchTodo = async (todo: KanbanTodoItem) => {
    const queuedAtts = takeQueuedTodoAttachments(todo.id);
    const proj = projectMap.get(`${todo.environmentId}:${todo.projectId}`) ?? null;
    const createdThreadId = await dispatchDirectKanbanThread({
      environmentId: todo.environmentId,
      projectId: todo.projectId,
      project: proj?.project ?? null,
      projectTitle: todo.projectTitle,
      title: todo.title,
      prompt: todo.prompt,
      modelSelection: todo.modelSelection,
      attachments: queuedAtts,
    });
    if (createdThreadId) {
      const next = todos.filter((t) => t.id !== todo.id);
      setTodos(next);
      saveKanbanTodos(next);
      toastManager.add({
        type: "success",
        title: `已直接发出：${todo.title.slice(0, 24)}`,
        description: `${todo.projectTitle} · 已进入「正在处理」列`,
      });
    } else if (queuedAtts.length > 0) {
      setQueuedTodoAttachments(todo.id, queuedAtts);
    }
  };

  const handleCreateCollection = () => {
    const name = colName.trim();
    if (!name) return;
    const nextCol: KanbanCollection = {
      id: createKanbanId("col"),
      name,
      color: COLLECTION_COLORS[collections.length % COLLECTION_COLORS.length]!,
      status: "in_progress",
      threadKeys: [],
      notes: "",
      updatedAt: nowIsoString(),
    };
    const next = [...collections, nextCol];
    setCollections(next);
    saveKanbanCollections(next);
    setColName("");
    setAddingCollection(false);
  };

  const handleToggleThreadInCollection = (colId: string, threadKey: string) => {
    const next = collections.map((c) => {
      if (c.id !== colId) return c;
      const has = c.threadKeys.includes(threadKey);
      return {
        ...c,
        threadKeys: has
          ? c.threadKeys.filter((k) => k !== threadKey)
          : [...c.threadKeys, threadKey],
        updatedAt: nowIsoString(),
      };
    });
    setCollections(next);
    saveKanbanCollections(next);
  };

  const handleCycleCollectionStatus = (colId: string) => {
    const order: readonly CollectionStatus[] = ["planned", "in_progress", "review", "done"];
    const next = collections.map((c) => {
      if (c.id !== colId) return c;
      const idx = order.indexOf(c.status);
      return {
        ...c,
        status: order[(idx + 1) % order.length]!,
        updatedAt: nowIsoString(),
      };
    });
    setCollections(next);
    saveKanbanCollections(next);
  };

  const handleDeleteCollection = (colId: string) => {
    const next = collections.filter((c) => c.id !== colId);
    setCollections(next);
    saveKanbanCollections(next);
    if (prefs.collectionFilter === colId) {
      updatePrefs({ collectionFilter: "ALL" });
    }
  };

  const onDragStartThread = (e: DragEvent, item: EnrichedThread) => {
    e.dataTransfer.setData("application/x-t3k-kind", "thread");
    e.dataTransfer.setData("application/x-t3k-id", item.key);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragStartTodo = (e: DragEvent, todo: KanbanTodoItem) => {
    e.dataTransfer.setData("application/x-t3k-kind", "todo");
    e.dataTransfer.setData("application/x-t3k-id", todo.id);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDropColumn = (e: DragEvent, targetCol: BoardColumnId) => {
    e.preventDefault();
    setDragOverCol(null);
    const kind = e.dataTransfer.getData("application/x-t3k-kind");
    const id = e.dataTransfer.getData("application/x-t3k-id");
    if (!kind || !id) return;

    if (kind === "todo") {
      const todo = todos.find((t) => t.id === id);
      if (!todo) return;
      if (targetCol === "running") {
        void handleLaunchTodo(todo);
      } else if (targetCol === "viewed" && col4Mode === "archived") {
        handleDeleteTodo(todo.id);
        toastManager.add({ type: "success", title: `已勾掉待办：${todo.title.slice(0, 24)}` });
      }
      return;
    }

    if (kind === "thread") {
      const item = enrichedThreads.find((t) => t.key === id);
      if (!item) return;
      if (targetCol === "viewed") {
        if (col4Mode === "archived" && item.column !== "archived") {
          handleSettle(item);
        } else if (item.column === "confirm") {
          handleMarkThreadViewed(item);
        }
      } else if (targetCol === "confirm") {
        if (item.column === "archived") {
          handleUnsettle(item);
        } else if (item.column === "viewed") {
          handleMarkThreadUnread(item);
        }
      }
    }
  };

  const envCounts = new Map<string, number>();
  for (const item of enrichedThreads) {
    if (item.column === "archived") continue;
    if (prefs.scope === "human" && item.isAuto) continue;
    if (prefs.scope === "auto" && !item.isAuto) continue;
    envCounts.set(item.thread.environmentId, (envCounts.get(item.thread.environmentId) ?? 0) + 1);
  }

  const projectSummariesMap = new Map<
    string,
    {
      key: string;
      title: string;
      hostLabel: string;
      shortHost: string;
      color: string;
      environmentId: EnvironmentId;
      projectId: ProjectId;
      items: EnrichedThread[];
    }
  >();
  for (const item of filteredThreads) {
    if (item.column === "archived") continue;
    const key = `${item.thread.environmentId}:${item.thread.projectId}`;
    let entry = projectSummariesMap.get(key);
    if (!entry) {
      entry = {
        key,
        title: item.projectTitle,
        hostLabel: item.hostLabel,
        shortHost: item.shortHost,
        color: item.projectColor,
        environmentId: item.thread.environmentId,
        projectId: item.thread.projectId,
        items: [],
      };
      projectSummariesMap.set(key, entry);
    }
    entry.items.push(item);
  }
  const projectSummaries = [...projectSummariesMap.values()].sort(
    (a, b) => (a.items[0]?.ageHours ?? 9999) - (b.items[0]?.ageHours ?? 9999),
  );

  const todoCounts = {
    all: filteredTodos.length,
    high: filteredTodos.filter((i) => i.priority === "high").length,
  };

  const visibleManualTodos = filteredTodos.filter((todo) => {
    if (prefs.todoCategory === "high") return todo.priority === "high";
    return true;
  });

  const totalVisibleTodoCount = visibleManualTodos.length;

  const col4Items = col4Mode === "archived" ? archivedItems : viewedItems;
  const orderedVisibleThreads = [...runningItems, ...confirmItems, ...col4Items];
  const previewItem = previewKey
    ? (enrichedThreads.find((t) => t.key === previewKey) ?? null)
    : null;
  const previewIndex = previewItem
    ? orderedVisibleThreads.findIndex((t) => t.key === previewItem.key)
    : -1;

  const stepPreview = (delta: number) => {
    if (orderedVisibleThreads.length === 0 || previewIndex < 0) return;
    const nextIdx =
      (previewIndex + delta + orderedVisibleThreads.length) % orderedVisibleThreads.length;
    const target = orderedVisibleThreads[nextIdx];
    if (target) setPreviewKey(target.key);
  };

  const selectThreadPreview = (key: string) => {
    setPreviewKey(key);
  };

  const renderThreadCard = (item: EnrichedThread) => {
    const linkedCols = collections.filter((c) => c.threadKeys.includes(item.key));
    const modelName = item.thread.modelSelection?.model ?? "";
    const isSelected = previewKey === item.key;
    const isEditing = editingThreadKey === item.key;

    const hasGreenDoneCheck =
      item.column === "confirm" &&
      !item.isWorking &&
      !item.isError &&
      !item.needsInput &&
      (item.isUnseenDone || item.isNeverVisitedDone);

    return (
      <div
        key={item.key}
        draggable={!isEditing}
        onDragStart={(e) => {
          if (isEditing) {
            e.preventDefault();
            return;
          }
          onDragStartThread(e, item);
        }}
        onClick={() => {
          if (!isEditing) selectThreadPreview(item.key);
        }}
        onDoubleClick={() => {
          if (!isEditing) openThread(item.thread);
        }}
        className={cn(
          "group relative cursor-pointer rounded-xl border bg-card px-3 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:border-border hover:shadow-xs",
          isSelected
            ? "border-primary bg-primary/5 ring-1 ring-primary"
            : item.isError
              ? "border-border/70 border-l-2 border-l-destructive"
              : item.needsInput
                ? "border-border/70 border-l-2 border-l-warning"
                : item.isWorking
                  ? "border-border/70 border-l-2 border-l-info"
                  : hasGreenDoneCheck
                    ? "border-border/70 border-l-2 border-l-success"
                    : "border-border/65",
        )}
      >
        <div
          className="absolute top-2 right-2 z-10 hidden items-center gap-0.5 rounded-lg border border-border/80 bg-popover/95 p-0.5 shadow-sm backdrop-blur-xs group-hover:flex"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="进入完整对话"
            onClick={() => openThread(item.thread)}
            className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-2xs font-medium text-primary hover:bg-muted"
          >
            <ArrowUpRightIcon className="size-3" />
            {"进入"}
          </button>
          {item.column !== "archived" ? (
            <>
              <button
                type="button"
                aria-label="验收归档"
                onClick={() => handleSettle(item)}
                className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-2xs font-medium text-success hover:bg-muted"
              >
                <CheckIcon className="size-3" />
                {"归档"}
              </button>
              <button
                type="button"
                aria-label="暂缓 2 天"
                onClick={() => handleSnooze48h(item)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ClockIcon className="size-3" />
              </button>
            </>
          ) : (
            <button
              type="button"
              aria-label="恢复到待验收"
              onClick={() => handleUnsettle(item)}
              className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-2xs font-medium text-foreground hover:bg-muted"
            >
              <RotateCcwIcon className="size-3" />
              {"恢复"}
            </button>
          )}
          <button
            type="button"
            aria-label="重命名对话"
            onClick={() => startCardRename(item.key)}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <PencilIcon className="size-3" />
          </button>
          <button
            type="button"
            aria-label={item.thread.pinnedAt ? "取消置顶" : "置顶"}
            onClick={() => handleTogglePin(item)}
            className={cn(
              "rounded-md p-1 hover:bg-muted",
              item.thread.pinnedAt ? "text-primary" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <PinIcon className="size-3" />
          </button>
          {collections.length > 0 ? (
            <button
              type="button"
              aria-label="加入专题合集"
              onClick={() => setTagMenuThreadKey((cur) => (cur === item.key ? null : item.key))}
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <TagIcon className="size-3" />
            </button>
          ) : null}
        </div>

        {tagMenuThreadKey === item.key ? (
          <div
            className="mb-2 flex flex-wrap gap-1 rounded-lg border border-border/70 bg-muted/50 p-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {collections.map((c) => {
              const linked = c.threadKeys.includes(item.key);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleToggleThreadInCollection(c.id, item.key)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-2xs transition-colors",
                    linked
                      ? "bg-primary/15 font-medium text-foreground"
                      : "bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                  {c.name}
                </button>
              );
            })}
            <button
              type="button"
              aria-label="关闭专题选择"
              onClick={() => setTagMenuThreadKey(null)}
              className="ml-auto text-2xs text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          </div>
        ) : null}

        {isEditing ? (
          <input
            autoFocus
            dir="auto"
            aria-label="编辑对话名称"
            defaultValue={item.thread.title}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => commitCardRename(item, e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                commitCardRename(item, e.currentTarget.value);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                cancelCardRename();
              }
            }}
            className="w-full rounded-md border border-primary/60 bg-background px-2 py-1 text-[13px] leading-snug font-medium text-foreground outline-none ring-1 ring-inset ring-primary/30"
          />
        ) : (
          <div className="line-clamp-2 text-[13px] leading-snug font-medium text-card-foreground">
            {item.isWorking ? (
              <span className="mr-1.5 inline-block size-1.5 animate-pulse rounded-full bg-info align-middle" />
            ) : hasGreenDoneCheck ? (
              <CircleCheckIcon className="mr-1.5 inline-block size-3.5 align-[-2px] text-success" />
            ) : null}
            {item.thread.title || "(无标题)"}
          </div>
        )}

        {item.thread.goal?.objective || item.thread.branch ? (
          <div className="mt-1 flex items-center gap-2 truncate text-2xs text-muted-foreground/85">
            {item.thread.goal?.objective ? (
              <span className="truncate">{item.thread.goal.objective}</span>
            ) : null}
            {item.thread.branch ? (
              <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-2xs opacity-80">
                <GitBranchIcon className="size-2.5" />
                {item.thread.branch}
              </span>
            ) : null}
          </div>
        ) : null}

        {linkedCols.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {linkedCols.map((c) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-1 rounded-md bg-muted/70 px-1.5 py-0.5 text-2xs text-muted-foreground"
              >
                <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                {c.name}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-2 flex items-center justify-between gap-2 text-2xs text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <span
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: item.projectColor }}
            />
            <span className="truncate">{item.projectTitle}</span>
            <span className="shrink-0 opacity-60">· {item.shortHost}</span>
            <span className="shrink-0 opacity-60">· {formatAge(item.ageHours)}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {item.needsInput ? (
              <span className="rounded-md bg-warning/12 px-1.5 py-0.5 font-medium text-warning">
                {"待确认"}
              </span>
            ) : null}
            {item.isError ? (
              <span className="rounded-md bg-destructive/12 px-1.5 py-0.5 font-medium text-destructive">
                {"中断"}
              </span>
            ) : null}
            {item.openPrCount > 0 ? (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-warning/12 px-1.5 py-0.5 font-medium text-warning">
                <PullRequestGlyph.pullRequest className="size-2.5" />
                {item.openPrCount}
              </span>
            ) : null}
            {hasGreenDoneCheck ? (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-success/12 px-1.5 py-0.5 font-medium text-success">
                <CircleCheckIcon className="size-2.5" />
                {item.isUnseenDone ? "新完成" : "未查看"}
              </span>
            ) : null}
            {item.thread.pinnedAt !== null ? (
              <PinIcon className="size-2.5 text-muted-foreground/80" />
            ) : null}
            {item.isSnoozed ? (
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-2xs">{"暂缓"}</span>
            ) : null}
            {modelName ? (
              <span className="hidden rounded bg-muted/60 px-1 py-0.5 font-mono text-[10px] text-muted-foreground xl:inline">
                {modelName.replace("gemini-4-", "g4-").replace("gpt-6.2-", "6.2-")}
              </span>
            ) : null}
          </span>
        </div>
      </div>
    );
  };

  return (
    <SidebarInset className="flex h-dvh min-w-0 flex-col overflow-hidden">
      <WorkspacePageHeader
        electron={isElectron}
        className="justify-between border-b border-border/70 bg-background/95"
      >
        <div className="flex min-w-0 items-center gap-3 [-webkit-app-region:no-drag]">
          <div className="flex min-w-0 items-center gap-2">
            <KanbanSquareIcon className="size-4 shrink-0 text-primary" />
            <span className="truncate text-sm font-semibold tracking-tight text-foreground">
              {"活动项目看板"}
            </span>
          </div>
          <div className="inline-flex items-center rounded-lg bg-muted/60 p-0.5">
            {(
              [
                ["board", "看板", KanbanSquareIcon],
                ["projects", "项目", FolderKanbanIcon],
                ["list", "列表", ListIcon],
              ] as const
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => updatePrefs({ view: mode as KanbanViewMode })}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                  prefs.view === mode
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 [-webkit-app-region:no-drag]">
          <div className="relative flex items-center">
            <SearchIcon className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              placeholder="搜索线程、项目或待办…"
              className="h-7.5 w-40 rounded-lg border border-transparent bg-muted/50 pl-8 pr-2.5 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-border focus:bg-card sm:w-52"
            />
          </div>

          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={prefs.notifyOnReview ? "完成提醒已开启" : "完成提醒已关闭"}
            onClick={() => updatePrefs({ notifyOnReview: !prefs.notifyOnReview })}
          >
            {prefs.notifyOnReview ? (
              <BellIcon className="size-3.5 text-foreground" />
            ) : (
              <BellOffIcon className="size-3.5 text-muted-foreground" />
            )}
          </Button>

          <Button size="xs" onClick={() => setAddingTodo(true)}>
            <PlusIcon className="size-3.5" />
            {"新建任务"}
          </Button>
        </div>
      </WorkspacePageHeader>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-background px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-muted/55 p-0.5 text-2xs">
            {(
              [
                ["human", "人工推进"],
                ["all", "全部"],
                ["auto", "定时/自动"],
              ] as const
            ).map(([scope, label]) => (
              <button
                key={scope}
                type="button"
                onClick={() => updatePrefs({ scope: scope as KanbanScopeFilter })}
                className={cn(
                  "rounded-md px-2 py-0.5 font-medium transition-all",
                  prefs.scope === scope
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="h-3.5 w-px bg-border/70" />

          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => updatePrefs({ envFilter: "ALL", projectFilter: "ALL" })}
              className={cn(
                "rounded-md px-2 py-1 text-2xs transition-colors",
                prefs.envFilter === "ALL"
                  ? "bg-primary/10 font-medium text-primary"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              {"全部机器"}
            </button>
            {environments.map((env) => {
              const cnt = envCounts.get(env.environmentId) ?? 0;
              return (
                <button
                  key={env.environmentId}
                  type="button"
                  onClick={() =>
                    updatePrefs({
                      envFilter: prefs.envFilter === env.environmentId ? "ALL" : env.environmentId,
                      projectFilter: "ALL",
                    })
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-2xs transition-colors",
                    prefs.envFilter === env.environmentId
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      env.connection.phase === "connected"
                        ? "bg-success"
                        : "bg-muted-foreground/45",
                    )}
                  />
                  <span>{shortenHost(env.label)}</span>
                  <span className="tabular-nums opacity-65">{cnt}</span>
                </button>
              );
            })}
          </div>

          <select
            value={prefs.projectFilter}
            onChange={(e) => updatePrefs({ projectFilter: e.currentTarget.value })}
            className="h-6.5 rounded-md border border-border/70 bg-muted/35 px-2 text-2xs text-foreground outline-none transition-colors hover:bg-muted/60"
          >
            <option value="ALL">{"全部项目"}</option>
            {activeProjects
              .filter(
                (p) => prefs.envFilter === "ALL" || p.project.environmentId === prefs.envFilter,
              )
              .map((p) => (
                <option key={p.key} value={p.key}>
                  {`${p.project.title} · ${shortenHost(p.hostLabel)}`}
                </option>
              ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {collections.map((c) => {
            const active = prefs.collectionFilter === c.id;
            return (
              <span
                key={c.id}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-2xs transition-colors",
                  active
                    ? "bg-primary/12 text-foreground"
                    : "bg-muted/50 text-muted-foreground hover:text-foreground",
                )}
              >
                <button
                  type="button"
                  onClick={() => updatePrefs({ collectionFilter: active ? "ALL" : c.id })}
                  className="inline-flex items-center gap-1"
                >
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="font-medium">{c.name}</span>
                  <span className="tabular-nums opacity-65">{c.threadKeys.length}</span>
                </button>
                <button
                  type="button"
                  aria-label="切换专题验收状态"
                  onClick={() => handleCycleCollectionStatus(c.id)}
                  className="rounded bg-background/70 px-1 text-2xs hover:text-foreground"
                >
                  {collectionStatusLabel(c.status)}
                </button>
                <button
                  type="button"
                  aria-label="删除专题"
                  onClick={() => handleDeleteCollection(c.id)}
                  className="opacity-55 hover:opacity-100"
                >
                  <XIcon className="size-2.5" />
                </button>
              </span>
            );
          })}

          {addingCollection ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={colName}
                onChange={(e) => setColName(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreateCollection();
                  if (e.key === "Escape") setAddingCollection(false);
                }}
                placeholder="专题名，如 重构"
                className="h-6.5 w-28 rounded-md border border-ring bg-card px-2 text-2xs outline-none"
              />
              <Button size="xs" onClick={handleCreateCollection}>
                {"存"}
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingCollection(true)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-2xs text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              <TagIcon className="size-2.5" />
              {"专题"}
            </button>
          )}

          <button
            type="button"
            onClick={() => updatePrefs({ hideStale48h: !prefs.hideStale48h })}
            className={cn(
              "rounded-md px-2 py-1 text-2xs transition-colors",
              prefs.hideStale48h
                ? "bg-primary/10 font-medium text-primary"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            {prefs.hideStale48h ? "仅看 48h 活跃" : "含沉睡"}
          </button>

          {prefs.view === "board" && !prefs.showTodoColumn ? (
            <button
              type="button"
              onClick={() => updatePrefs({ showTodoColumn: true })}
              className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-1 text-2xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <PanelLeftOpenIcon className="size-3" />
              {todoCounts.all > 0 ? `展开待处理 (${todoCounts.all})` : "展开待处理"}
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden bg-background">
        {prefs.view === "board" ? (
          <div
            className={cn(
              "grid min-h-0 min-w-0 flex-1 grid-cols-1 gap-3.5 overflow-x-auto p-3.5",
              prefs.showTodoColumn ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3",
            )}
          >
            {/* Column 1: 待处理排队 */}
            {prefs.showTodoColumn ? (
              <section
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol("todo");
                }}
                onDragLeave={() => setDragOverCol((cur) => (cur === "todo" ? null : cur))}
                onDrop={(e) => onDropColumn(e, "todo")}
                className={cn(
                  "flex min-h-0 flex-col rounded-2xl border bg-muted/25 transition-colors",
                  dragOverCol === "todo"
                    ? "border-primary ring-1 ring-primary"
                    : "border-border/55",
                )}
              >
                <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2">
                  <span className="flex min-w-0 items-center gap-2 text-xs font-semibold tracking-tight text-foreground">
                    <span className="size-2 shrink-0 rounded-full bg-muted-foreground/70" />
                    <span className="truncate">{"待处理"}</span>
                    <span className="rounded-md bg-background/80 px-1.5 py-0.5 text-2xs font-medium tabular-nums text-muted-foreground">
                      {totalVisibleTodoCount}
                    </span>
                  </span>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label="新建任务"
                      onClick={() => setAddingTodo(true)}
                      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
                    >
                      <PlusIcon className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="收起待处理列"
                      onClick={() => updatePrefs({ showTodoColumn: false })}
                      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
                    >
                      <PanelLeftCloseIcon className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* Filter strip */}
                <div className="flex shrink-0 flex-nowrap items-center gap-1 overflow-x-auto border-b border-border/50 px-3 pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {(
                    [
                      ["all", "全部", todoCounts.all],
                      ["high", "高优", todoCounts.high],
                    ] as const
                  ).map(([cat, label, cnt]) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => updatePrefs({ todoCategory: cat as TodoColumnFilter })}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-2xs transition-colors",
                        prefs.todoCategory === cat
                          ? "bg-card font-medium text-foreground shadow-2xs"
                          : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
                      )}
                    >
                      <span>{label}</span>
                      <span className="tabular-nums opacity-65">{cnt}</span>
                    </button>
                  ))}
                </div>

                <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5">
                  {visibleManualTodos.map((todo) => {
                    const attCount = getQueuedTodoAttachmentCount(todo.id);
                    const modelTag = todo.modelSelection?.model
                      ? todo.modelSelection.model
                          .replace("gemini-4-", "g4-")
                          .replace("gpt-6.2-", "6.2-")
                      : "";
                    return (
                      <div
                        key={todo.id}
                        draggable
                        onDragStart={(e) => onDragStartTodo(e, todo)}
                        className={cn(
                          "group relative flex items-start gap-2.5 rounded-xl border border-border/65 bg-card px-3 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:border-border hover:shadow-xs",
                          todo.priority === "high" && "border-l-2 border-l-destructive",
                        )}
                      >
                        <button
                          type="button"
                          aria-label="自己干完了，勾掉"
                          onClick={() => {
                            handleDeleteTodo(todo.id);
                            toastManager.add({
                              type: "success",
                              title: `已勾掉待办：${todo.title.slice(0, 24)}`,
                            });
                          }}
                          className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-muted-foreground/40 text-transparent transition-colors hover:border-success hover:bg-success/15 hover:text-success"
                        >
                          <CheckIcon className="size-2.5" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[13px] leading-snug font-medium text-card-foreground">
                              {todo.title}
                            </span>
                            {todo.priority === "high" ? (
                              <span className="mt-1 size-1.5 shrink-0 rounded-full bg-destructive" />
                            ) : null}
                          </div>
                          {todo.prompt !== todo.title ? (
                            <p className="mt-1 line-clamp-2 text-2xs text-muted-foreground">
                              {todo.prompt}
                            </p>
                          ) : null}
                          <div className="mt-2 flex items-center justify-between gap-2 text-2xs text-muted-foreground">
                            <span className="flex min-w-0 items-center gap-1.5 truncate">
                              <span className="truncate">{`${todo.projectTitle} · ${shortenHost(todo.hostLabel)}`}</span>
                              {modelTag ? (
                                <span className="rounded bg-muted/70 px-1 py-0.5 font-mono text-[10px]">
                                  {modelTag}
                                </span>
                              ) : null}
                              {attCount > 0 ? (
                                <span className="rounded bg-primary/10 px-1 py-0.5 text-[10px] font-medium text-primary">
                                  {`附件 ${attCount}`}
                                </span>
                              ) : null}
                            </span>
                            <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                              <button
                                type="button"
                                onClick={() => void handleLaunchTodo(todo)}
                                className="inline-flex items-center gap-0.5 rounded-md bg-primary px-2 py-0.5 text-2xs font-medium text-primary-foreground hover:opacity-90"
                              >
                                <PlayIcon className="size-2.5" />
                                {"交给AI"}
                              </button>
                              <button
                                type="button"
                                aria-label="删除待办"
                                onClick={() => handleDeleteTodo(todo.id)}
                                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                              >
                                <Trash2Icon className="size-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {totalVisibleTodoCount === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center text-xs text-muted-foreground">
                      <span>{"还没有排队待办"}</span>
                      <span className="text-2xs opacity-70">
                        {"点右上角「+ 新建任务」加入队列，或拖到「正在处理」直接交给 AI"}
                      </span>
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            {/* Column 2: 正在处理 */}
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol("running");
              }}
              onDragLeave={() => setDragOverCol((cur) => (cur === "running" ? null : cur))}
              onDrop={(e) => onDropColumn(e, "running")}
              className={cn(
                "flex min-h-0 flex-col rounded-2xl border bg-muted/25 transition-colors",
                dragOverCol === "running" ? "border-info ring-1 ring-info" : "border-border/55",
              )}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
                <span className="flex items-center gap-2 text-xs font-semibold tracking-tight text-foreground">
                  <span className="size-2 animate-pulse rounded-full bg-info" />
                  {"正在处理"}
                  <span className="rounded-md bg-info/12 px-1.5 py-0.5 text-2xs font-medium tabular-nums text-info">
                    {runningItems.length}
                  </span>
                </span>
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
                {runningItems.map(renderThreadCard)}
                {runningItems.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center py-12 text-xs text-muted-foreground/80">
                    {"当前无运行中线程（把待处理拖进来即可启动）"}
                  </div>
                ) : null}
              </div>
            </section>

            {/* Column 3: 待我确认（绿色勾新完成 / 未查看 / 待确认 / 异常中断） */}
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol("confirm");
              }}
              onDragLeave={() => setDragOverCol((cur) => (cur === "confirm" ? null : cur))}
              onDrop={(e) => onDropColumn(e, "confirm")}
              className={cn(
                "flex min-h-0 flex-col rounded-2xl border bg-muted/25 transition-colors",
                dragOverCol === "confirm"
                  ? "border-success ring-1 ring-success"
                  : "border-border/55",
              )}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
                <span className="flex items-center gap-2 text-xs font-semibold tracking-tight text-foreground">
                  <CircleCheckIcon className="size-3.5 text-success" />
                  {"待我确认"}
                  <span className="rounded-md bg-success/12 px-1.5 py-0.5 text-2xs font-medium tabular-nums text-success">
                    {confirmItems.length}
                  </span>
                </span>
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
                {confirmItems.map(renderThreadCard)}
                {confirmItems.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-1 py-12 text-center text-xs text-muted-foreground/80">
                    <span>{"全部确认完毕，零积压"}</span>
                    <span className="text-2xs opacity-70">
                      {"AI 新跑完的任务会带绿勾出现在这里"}
                    </span>
                  </div>
                ) : null}
              </div>
            </section>

            {/* Column 4: 已看过 · 推进中（可轻量切换查看近 7 天已归档） */}
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol("viewed");
              }}
              onDragLeave={() => setDragOverCol((cur) => (cur === "viewed" ? null : cur))}
              onDrop={(e) => onDropColumn(e, "viewed")}
              className={cn(
                "flex min-h-0 flex-col rounded-2xl border bg-muted/25 transition-colors",
                dragOverCol === "viewed"
                  ? "border-primary ring-1 ring-primary"
                  : "border-border/55",
              )}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
                <div className="inline-flex items-center rounded-lg bg-background/70 p-0.5 text-2xs">
                  <button
                    type="button"
                    onClick={() => setCol4Mode("viewed")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-all",
                      col4Mode === "viewed"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{"已看过"}</span>
                    <span className="tabular-nums opacity-70">{viewedItems.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCol4Mode("archived")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-all",
                      col4Mode === "archived"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{"已归档"}</span>
                    <span className="tabular-nums opacity-70">{archivedItems.length}</span>
                  </button>
                </div>
                {col4Mode === "viewed" && stale3dCandidates.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleBatchSettleStale()}
                    className="rounded-md px-1.5 py-0.5 text-2xs text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
                  >
                    {`清理 >3天 (${stale3dCandidates.length})`}
                  </button>
                ) : null}
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
                {col4Items.map(renderThreadCard)}
                {col4Items.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-1 py-12 text-center text-xs text-muted-foreground/80">
                    <span>
                      {col4Mode === "viewed" ? "没有已看过的留存线程" : "近 7 天暂无已归档线程"}
                    </span>
                    <span className="text-2xs opacity-70">
                      {col4Mode === "viewed"
                        ? "看完「待我确认」后会自动移到这里，可继续跟进或归档"
                        : "点击卡片「归档」后可在这里随时恢复"}
                    </span>
                  </div>
                ) : null}
              </div>
            </section>
          </div>
        ) : prefs.view === "projects" ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
              {projectSummaries.map((proj) => {
                const runCnt = proj.items.filter((i) => i.isWorking).length;
                const prCnt = proj.items.reduce((s, i) => s + i.openPrCount, 0);
                const errCnt = proj.items.filter((i) => i.isError || i.needsInput).length;
                return (
                  <section
                    key={proj.key}
                    className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3.5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: proj.color }}
                        />
                        <span className="truncate text-sm font-semibold text-foreground">
                          {proj.title}
                        </span>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-2xs text-muted-foreground">
                          {proj.shortHost}
                        </span>
                      </div>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          void handleNewThread(scopeProjectRef(proj.environmentId, proj.projectId))
                        }
                      >
                        <PlusIcon className="size-3" />
                        {"新对话"}
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted-foreground">
                      {runCnt > 0 ? (
                        <span className="rounded-full bg-info/15 px-2 py-0.5 font-medium text-info">
                          {`运行中 ${runCnt}`}
                        </span>
                      ) : null}
                      {prCnt > 0 ? (
                        <span className="rounded-full bg-warning/15 px-2 py-0.5 font-medium text-warning">
                          {`Open PR ${prCnt}`}
                        </span>
                      ) : null}
                      {errCnt > 0 ? (
                        <span className="rounded-full bg-destructive/15 px-2 py-0.5 font-medium text-destructive">
                          {`待处理 ${errCnt}`}
                        </span>
                      ) : null}
                      <span>{`活跃 ${proj.items.length} 条`}</span>
                    </div>

                    <div className="flex flex-col divide-y divide-border/60 border-t border-border/60 pt-1">
                      {proj.items.slice(0, 6).map((item) => {
                        const isEditingRow = editingThreadKey === item.key;
                        return (
                          <div
                            key={item.key}
                            onClick={() => {
                              if (!isEditingRow) selectThreadPreview(item.key);
                            }}
                            onDoubleClick={() => {
                              if (!isEditingRow) openThread(item.thread);
                            }}
                            className={cn(
                              "group/proj-row flex cursor-pointer items-center justify-between gap-2 rounded px-1 py-1.5 text-xs transition-colors hover:text-primary",
                              previewKey === item.key ? "bg-primary/10 text-primary" : "",
                            )}
                          >
                            {isEditingRow ? (
                              <input
                                autoFocus
                                dir="auto"
                                aria-label="编辑对话名称"
                                defaultValue={item.thread.title}
                                onClick={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                onFocus={(e) => e.currentTarget.select()}
                                onBlur={(e) => commitCardRename(item, e.currentTarget.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                                    e.preventDefault();
                                    commitCardRename(item, e.currentTarget.value);
                                  } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    cancelCardRename();
                                  }
                                }}
                                className="min-w-0 flex-1 rounded border border-primary/60 bg-background px-1.5 py-0.5 text-xs font-medium text-foreground outline-none"
                              />
                            ) : (
                              <span className="flex min-w-0 items-center gap-1.5 truncate">
                                {item.isWorking ? (
                                  <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-info" />
                                ) : item.isError || item.needsInput ? (
                                  <span className="size-1.5 shrink-0 rounded-full bg-warning" />
                                ) : null}
                                <span className="truncate font-medium">{item.thread.title}</span>
                              </span>
                            )}
                            <span
                              className="flex shrink-0 items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {!isEditingRow ? (
                                <button
                                  type="button"
                                  aria-label="重命名对话"
                                  onClick={() => startCardRename(item.key)}
                                  className="hidden rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground group-hover/proj-row:inline-flex"
                                >
                                  <PencilIcon className="size-3" />
                                </button>
                              ) : null}
                              <span className="text-2xs text-muted-foreground">
                                {formatAge(item.ageHours)}
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/40 px-3.5 py-2 text-xs">
                <span className="text-muted-foreground">
                  {`活跃 ${runningItems.length + confirmItems.length + viewedItems.length} 条 · 已勾选 ${selectedKeys.size} 条`}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setSelectedKeys(new Set(stale3dCandidates.map((t) => t.key)))}
                  >
                    {`勾选 >3天 (${stale3dCandidates.length})`}
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={selectedKeys.size === 0}
                    onClick={() => void handleBatchSelected("snooze")}
                  >
                    {"批量暂缓 2天"}
                  </Button>
                  <Button
                    size="xs"
                    disabled={selectedKeys.size === 0}
                    onClick={() => void handleBatchSelected("settle")}
                  >
                    {"批量归档"}
                  </Button>
                </div>
              </div>
              <div className="min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto">
                {[...runningItems, ...confirmItems, ...viewedItems].map((item) => {
                  const checked = selectedKeys.has(item.key);
                  const isEditingRow = editingThreadKey === item.key;
                  return (
                    <div
                      key={item.key}
                      onClick={() => {
                        if (!isEditingRow) selectThreadPreview(item.key);
                      }}
                      onDoubleClick={() => {
                        if (!isEditingRow) openThread(item.thread);
                      }}
                      className={cn(
                        "group/list-row grid cursor-pointer grid-cols-[24px_minmax(0,1.6fr)_160px_80px_112px] items-center gap-3 px-3.5 py-2 text-xs hover:bg-muted/40",
                        previewKey === item.key ? "bg-primary/10" : "",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => {
                          setSelectedKeys((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.key)) next.delete(item.key);
                            else next.add(item.key);
                            return next;
                          });
                        }}
                      />
                      {isEditingRow ? (
                        <input
                          autoFocus
                          dir="auto"
                          aria-label="编辑对话名称"
                          defaultValue={item.thread.title}
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                          onFocus={(e) => e.currentTarget.select()}
                          onBlur={(e) => commitCardRename(item, e.currentTarget.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              commitCardRename(item, e.currentTarget.value);
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              e.stopPropagation();
                              cancelCardRename();
                            }
                          }}
                          className="min-w-0 rounded border border-primary/60 bg-background px-1.5 py-0.5 text-xs font-medium text-foreground outline-none"
                        />
                      ) : (
                        <span className="truncate font-medium text-foreground">
                          {item.thread.title}
                        </span>
                      )}
                      <span className="flex items-center gap-1.5 truncate text-muted-foreground">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: item.projectColor }}
                        />
                        {`${item.projectTitle} · ${item.shortHost}`}
                      </span>
                      <span className="text-right text-muted-foreground">
                        {formatAge(item.ageHours)}
                      </span>
                      <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label="重命名对话"
                          onClick={() => startCardRename(item.key)}
                          className="rounded border border-border p-1 text-muted-foreground hover:text-foreground"
                        >
                          <PencilIcon className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSettle(item)}
                          className="rounded border border-border px-2 py-0.5 text-2xs hover:border-success hover:text-success"
                        >
                          {"归档"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {addingTodo ? (
          <KanbanNewTaskModal
            projectOptions={activeProjects.map((p) => ({
              key: p.key,
              environmentId: p.project.environmentId,
              projectTitle: p.project.title,
              shortHost: shortenHost(p.hostLabel),
              label: `${p.project.title} · ${shortenHost(p.hostLabel)}`,
            }))}
            defaultProjectKey={defaultNewTaskProjectKey}
            onClose={() => setAddingTodo(false)}
            onQueueTask={handleQueueNewTask}
            onLaunchNow={(payload) => void handleLaunchNewTaskNow(payload)}
          />
        ) : previewItem ? (
          <KanbanPreviewDrawer
            key={previewItem.key}
            item={{
              key: previewItem.key,
              thread: previewItem.thread,
              projectTitle: previewItem.projectTitle,
              projectColor: previewItem.projectColor,
              hostLabel: previewItem.hostLabel,
              shortHost: previewItem.shortHost,
              isWorking: previewItem.isWorking,
              isSettled: previewItem.isSettled,
              isSnoozed: previewItem.isSnoozed,
              needsInput: previewItem.needsInput,
              isError: previewItem.isError,
              openPrCount: previewItem.openPrCount,
              ageLabel: formatAge(previewItem.ageHours),
              column: previewItem.column,
            }}
            {...(previewIndex >= 0 && orderedVisibleThreads.length > 1
              ? {
                  positionLabel: `${previewIndex + 1} / ${orderedVisibleThreads.length}`,
                  onPrev: () => stepPreview(-1),
                  onNext: () => stepPreview(1),
                }
              : {})}
            onClose={() => setPreviewKey(null)}
            onOpenFull={() => openThread(previewItem.thread)}
            onSettle={() => handleSettle(previewItem)}
            onUnsettle={() => handleUnsettle(previewItem)}
            onSnooze48h={() => handleSnooze48h(previewItem)}
            onTogglePin={() => handleTogglePin(previewItem)}
            onRename={(nextTitle) => handleRenameThread(previewItem, nextTitle)}
          />
        ) : null}
      </div>
    </SidebarInset>
  );
}
