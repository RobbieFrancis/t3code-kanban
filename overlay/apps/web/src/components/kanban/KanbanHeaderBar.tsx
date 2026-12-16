/* oxlint-disable t3code/no-untranslated-copy -- personal Chinese kanban fork */
import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId } from "@t3tools/contracts";
import type { RefObject } from "react";
import {
  BellIcon,
  BellOffIcon,
  FolderKanbanIcon,
  KanbanSquareIcon,
  ListIcon,
  PanelLeftOpenIcon,
  PlusIcon,
  SearchIcon,
  TagIcon,
  XIcon,
} from "lucide-react";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import type {
  KanbanCollection,
  KanbanPrefs,
  KanbanScopeFilter,
  KanbanViewMode,
} from "./kanbanStorage";
import { collectionStatusLabel, shortenHost } from "./kanbanTypes";

export interface KanbanHeaderEnvironment {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly connection: { readonly phase: string };
}

export interface KanbanHeaderProjectOption {
  readonly key: string;
  readonly project: EnvironmentProject;
  readonly hostLabel: string;
}

export interface KanbanHeaderBarProps {
  readonly prefs: KanbanPrefs;
  readonly updatePrefs: (patch: Partial<KanbanPrefs>) => void;
  readonly search: string;
  readonly setSearch: (value: string) => void;
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly environments: readonly KanbanHeaderEnvironment[];
  readonly envCounts: ReadonlyMap<string, number>;
  readonly activeProjects: readonly KanbanHeaderProjectOption[];
  readonly collections: readonly KanbanCollection[];
  readonly addingCollection: boolean;
  readonly setAddingCollection: (value: boolean) => void;
  readonly colName: string;
  readonly setColName: (value: string) => void;
  readonly onCreateCollection: () => void;
  readonly onCycleCollectionStatus: (id: string) => void;
  readonly onDeleteCollection: (id: string) => void;
  readonly onOpenNewTask: () => void;
  readonly todoCollapsedCount: number;
}

export function KanbanHeaderBar({
  prefs,
  updatePrefs,
  search,
  setSearch,
  searchInputRef,
  environments,
  envCounts,
  activeProjects,
  collections,
  addingCollection,
  setAddingCollection,
  colName,
  setColName,
  onCreateCollection,
  onCycleCollectionStatus,
  onDeleteCollection,
  onOpenNewTask,
  todoCollapsedCount,
}: KanbanHeaderBarProps) {
  return (
    <>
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
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              aria-label="搜索线程、项目或待办 (/)"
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

          <Button size="xs" aria-label="新建任务 (N)" onClick={onOpenNewTask}>
            <PlusIcon className="size-3.5" />
            {"新建任务"}
          </Button>
        </div>
      </WorkspacePageHeader>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-background/90 px-4 py-2 backdrop-blur-xs">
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
                  onClick={() => onCycleCollectionStatus(c.id)}
                  className="rounded bg-background/70 px-1 text-2xs hover:text-foreground"
                >
                  {collectionStatusLabel(c.status)}
                </button>
                <button
                  type="button"
                  aria-label="删除专题"
                  onClick={() => onDeleteCollection(c.id)}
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
                  if (e.key === "Enter") onCreateCollection();
                  if (e.key === "Escape") setAddingCollection(false);
                }}
                placeholder="专题名，如 v2.0"
                className="h-6.5 w-28 rounded-md border border-ring bg-card px-2 text-2xs outline-none"
              />
              <Button size="xs" onClick={onCreateCollection}>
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
              {todoCollapsedCount > 0 ? `展开待处理 (${todoCollapsedCount})` : "展开待处理"}
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}
