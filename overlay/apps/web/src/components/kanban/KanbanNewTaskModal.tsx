/* oxlint-disable t3code/no-untranslated-copy -- community Chinese kanban frontend */
import type { EnvironmentId, ModelSelection } from "@t3tools/contracts";
import { FolderIcon, ListPlusIcon, SendHorizontalIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { toastManager } from "../ui/toast";
import {
  KanbanAttachButton,
  KanbanAttachmentTray,
  type KanbanStagedAttachment,
  extractClipboardFiles,
  extractDropFiles,
  revokeKanbanAttachments,
  stageKanbanFiles,
} from "./kanbanAttachments";
import { KanbanModelPicker, loadLastKanbanModel } from "./KanbanModelPicker";
import type { KanbanPriority } from "./kanbanStorage";

export interface NewTaskProjectOption {
  readonly key: string;
  readonly environmentId: EnvironmentId;
  readonly projectTitle: string;
  readonly shortHost: string;
  readonly label: string;
}

export interface NewTaskDraftPayload {
  readonly title: string;
  readonly prompt: string;
  readonly projectKey: string;
  readonly priority: KanbanPriority;
  readonly modelSelection: ModelSelection | null;
  readonly attachments: readonly KanbanStagedAttachment[];
}

interface KanbanNewTaskModalProps {
  readonly projectOptions: readonly NewTaskProjectOption[];
  readonly defaultProjectKey: string;
  readonly onClose: () => void;
  readonly onQueueTask: (payload: NewTaskDraftPayload) => void;
  readonly onLaunchNow: (payload: NewTaskDraftPayload) => void;
}

export function KanbanNewTaskModal({
  projectOptions,
  defaultProjectKey,
  onClose,
  onQueueTask,
  onLaunchNow,
}: KanbanNewTaskModalProps) {
  const initialProjectKey = defaultProjectKey || projectOptions[0]?.key || "";
  const initialEnvId =
    projectOptions.find((p) => p.key === initialProjectKey)?.environmentId ?? null;

  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [projectKey, setProjectKey] = useState(initialProjectKey);
  const [priority, setPriority] = useState<KanbanPriority>("normal");
  const [modelSelection, setModelSelection] = useState<ModelSelection | null>(() =>
    loadLastKanbanModel(initialEnvId),
  );
  const [attachments, setAttachments] = useState<readonly KanbanStagedAttachment[]>([]);
  const [dragOver, setDragOver] = useState(false);

  const attachmentsRef = useRef<readonly KanbanStagedAttachment[]>([]);
  const handedOffRef = useRef(false);

  const selectedProject =
    projectOptions.find((p) => p.key === projectKey) ?? projectOptions[0] ?? null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- revokes staged blob previews if modal closes without handing off
  useEffect(() => {
    return () => {
      if (!handedOffRef.current) {
        revokeKanbanAttachments(attachmentsRef.current);
      }
    };
  }, []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for Escape shortcut on window while modal is mounted
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleProjectChange = (nextKey: string) => {
    setProjectKey(nextKey);
    const nextEnv = projectOptions.find((p) => p.key === nextKey)?.environmentId ?? null;
    if (nextEnv !== selectedProject?.environmentId) {
      setModelSelection(loadLastKanbanModel(nextEnv));
    }
  };

  const addFiles = async (rawFiles: readonly File[]) => {
    if (rawFiles.length === 0) return;
    const { added, warnings } = await stageKanbanFiles(rawFiles, attachmentsRef.current.length);
    for (const warning of warnings) {
      toastManager.add({ type: "error", title: warning });
    }
    if (added.length > 0) {
      setAttachments((prev) => {
        const next = [...prev, ...added];
        attachmentsRef.current = next;
        return next;
      });
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target) revokeKanbanAttachments([target]);
      const next = prev.filter((a) => a.id !== id);
      attachmentsRef.current = next;
      return next;
    });
  };

  const canSubmit =
    Boolean(selectedProject) &&
    (title.trim().length > 0 || prompt.trim().length > 0 || attachments.length > 0);

  const buildPayload = (): NewTaskDraftPayload => ({
    title: title.trim(),
    prompt: prompt.trim(),
    projectKey: selectedProject?.key ?? "",
    priority,
    modelSelection,
    attachments,
  });

  const handleQueue = () => {
    if (!canSubmit) return;
    handedOffRef.current = true;
    onQueueTask(buildPayload());
  };

  const handleLaunch = () => {
    if (!canSubmit) return;
    handedOffRef.current = true;
    onLaunchNow(buildPayload());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="新建任务"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDragOver(true);
        }}
        onDragLeave={(e) => {
          if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget as Node)) return;
          setDragOver(false);
        }}
        onDrop={(e) => {
          const files = extractDropFiles(e.dataTransfer);
          if (files.length === 0) return;
          e.preventDefault();
          e.stopPropagation();
          setDragOver(false);
          void addFiles(files);
        }}
        className={cn(
          "flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl transition-all",
          dragOver ? "border-primary ring-2 ring-primary/30" : "border-border",
        )}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-3">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span>{"新建任务"}</span>
            {dragOver ? (
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-2xs font-medium text-primary">
                {"松开即可附加图片或文件"}
              </span>
            ) : null}
          </div>
          <Button size="icon-xs" variant="ghost" aria-label="关闭新建弹窗" onClick={onClose}>
            <XIcon className="size-4" />
          </Button>
        </div>

        {/* Main editor surface */}
        <div className="flex flex-col gap-3 px-5 py-4">
          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
            onPaste={(e) => {
              const files = extractClipboardFiles(e.clipboardData);
              if (files.length > 0) {
                e.preventDefault();
                void addFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleLaunch();
              }
            }}
            placeholder="任务标题（例如：排查接口报错、整理方案、优化交互…）"
            className="w-full bg-transparent text-base font-semibold text-foreground outline-none placeholder:text-muted-foreground/60"
          />

          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.currentTarget.value)}
            onPaste={(e) => {
              const files = extractClipboardFiles(e.clipboardData);
              if (files.length > 0) {
                e.preventDefault();
                void addFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleLaunch();
              }
            }}
            placeholder="补充详细要求，支持 Cmd+V 粘贴截图/文件或拖拽进来（Enter 立即创建，Shift+Enter 换行）…"
            className="min-h-24 w-full resize-none rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-ring focus:bg-background"
          />

          {attachments.length > 0 ? (
            <KanbanAttachmentTray attachments={attachments} onRemove={removeAttachment} />
          ) : null}

          {/* Project, Model, Priority controls */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <label className="inline-flex h-7.5 items-center gap-1.5 rounded-lg border border-border/80 bg-muted/40 px-2.5 text-xs text-foreground transition-colors hover:border-border hover:bg-muted/80">
              <FolderIcon className="size-3 shrink-0 text-muted-foreground" />
              <select
                value={selectedProject?.key ?? ""}
                onChange={(e) => handleProjectChange(e.currentTarget.value)}
                className="max-w-44 bg-transparent text-xs font-medium text-foreground outline-none"
              >
                {projectOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <KanbanModelPicker
              environmentId={selectedProject?.environmentId ?? null}
              value={modelSelection}
              onChange={setModelSelection}
              placement="top"
            />

            <div className="inline-flex h-7.5 items-center rounded-lg border border-border/70 bg-muted/35 p-0.5 text-2xs">
              {(
                [
                  ["high", "高优"],
                  ["normal", "普通"],
                  ["low", "低优"],
                ] as const
              ).map(([p, label]) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={cn(
                    "rounded-md px-2 py-0.5 font-medium transition-colors",
                    priority === p
                      ? p === "high"
                        ? "bg-destructive/15 text-destructive"
                        : "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-5 py-3">
          <div className="flex items-center gap-2">
            <KanbanAttachButton
              label="图片 / 文件"
              onFilesSelected={(files) => void addFiles(files)}
            />
            <span className="hidden text-2xs text-muted-foreground sm:inline">
              {"Enter 立即交给 AI · Shift+Enter 换行"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button size="xs" variant="outline" disabled={!canSubmit} onClick={handleQueue}>
              <ListPlusIcon className="size-3.5" />
              {"加入待处理队列"}
            </Button>
            <Button size="xs" disabled={!canSubmit} onClick={handleLaunch}>
              <SendHorizontalIcon className="size-3.5" />
              {"立即交给 AI"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
