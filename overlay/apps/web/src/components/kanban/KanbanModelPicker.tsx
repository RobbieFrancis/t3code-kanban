/* oxlint-disable t3code/no-untranslated-copy -- personal Chinese kanban fork */
import { useAtomValue } from "@effect/atom-react";
import type {
  EnvironmentId,
  ModelSelection,
  ProviderOptionDescriptor,
  ProviderOptionSelection,
  ServerProviderModel,
} from "@t3tools/contracts";
import {
  createModelSelection,
  getProviderOptionCurrentValue,
  getProviderOptionDescriptors,
} from "@t3tools/shared/model";
import { CheckIcon, ChevronDownIcon, CpuIcon, SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import {
  deriveProviderInstanceEntries,
  isProviderInstancePickerReady,
  type ProviderInstanceEntry,
} from "../../providerInstances";
import { environmentServerConfigsAtom } from "../../state/server";

const LAST_MODEL_STORAGE_KEY = "t3code:kanban:last-model:v1";

const EFFORT_OPTION_IDS = new Set([
  "thought_level",
  "reasoningEffort",
  "effort",
  "reasoning_effort",
]);

function readLastModelMap(): Record<string, ModelSelection> {
  try {
    const raw = localStorage.getItem(LAST_MODEL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, ModelSelection>) : {};
  } catch {
    return {};
  }
}

export function loadLastKanbanModel(environmentId: EnvironmentId | null): ModelSelection | null {
  if (!environmentId) return null;
  const map = readLastModelMap();
  return map[environmentId] ?? null;
}

export function saveLastKanbanModel(
  environmentId: EnvironmentId | null,
  selection: ModelSelection | null,
): void {
  if (!environmentId || !selection) return;
  try {
    const map = readLastModelMap();
    map[environmentId] = selection;
    localStorage.setItem(LAST_MODEL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function formatEffortShort(value: string): string {
  switch (value.toLowerCase()) {
    case "low":
      return "低";
    case "medium":
      return "中";
    case "high":
      return "高";
    case "xhigh":
      return "超高";
    case "max":
      return "最大";
    case "ultra":
    case "ultrathink":
      return "极限";
    default:
      return value;
  }
}

interface EffortOptionInfo {
  readonly descriptor: Extract<ProviderOptionDescriptor, { readonly type: "select" }>;
  readonly currentValue: string;
}

function resolveEffortOption(
  model: ServerProviderModel | null,
  selection: ModelSelection | null,
): EffortOptionInfo | null {
  if (!model?.capabilities) return null;
  const descriptors = getProviderOptionDescriptors({
    caps: model.capabilities,
    selections: selection?.options,
  });
  for (const desc of descriptors) {
    if (desc.type === "select" && EFFORT_OPTION_IDS.has(desc.id) && desc.options.length > 0) {
      const current = getProviderOptionCurrentValue(desc, selection);
      const currentStr =
        typeof current === "string" && current
          ? current
          : (desc.options.find((o) => o.isDefault)?.id ?? desc.options[0]!.id);
      return { descriptor: desc, currentValue: currentStr };
    }
  }
  return null;
}

function buildDefaultOptionsForModel(
  model: ServerProviderModel,
): ReadonlyArray<ProviderOptionSelection> {
  if (!model.capabilities) return [];
  const descriptors = getProviderOptionDescriptors({ caps: model.capabilities });
  const defaults: ProviderOptionSelection[] = [];
  for (const desc of descriptors) {
    if (desc.type === "select" && EFFORT_OPTION_IDS.has(desc.id) && desc.options.length > 0) {
      const def = desc.options.find((o) => o.isDefault)?.id ?? desc.options[0]!.id;
      defaults.push({ id: desc.id, value: def });
    }
  }
  return defaults;
}

interface KanbanModelPickerProps {
  readonly environmentId: EnvironmentId | null;
  readonly value: ModelSelection | null;
  readonly onChange: (next: ModelSelection) => void;
  readonly placement?: "top" | "bottom";
  readonly compact?: boolean;
  readonly disabled?: boolean;
}

export function KanbanModelPicker({
  environmentId,
  value,
  onChange,
  placement = "top",
  compact = false,
  disabled = false,
}: KanbanModelPickerProps) {
  const configs = useAtomValue(environmentServerConfigsAtom);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const serverConfig = environmentId ? configs.get(environmentId) : undefined;
  const providers: readonly ProviderInstanceEntry[] = serverConfig
    ? deriveProviderInstanceEntries(serverConfig.providers).filter(
        (entry) =>
          (isProviderInstancePickerReady(entry) || entry.enabled) && entry.models.length > 0,
      )
    : [];

  const totalModelCount = providers.reduce(
    (acc, p) => acc + p.models.filter((m) => m.isLegacy !== true).length,
    0,
  );

  // Close on outside click or Escape
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- dismisses floating model popover on outside click while open
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  let activeMatch: {
    readonly provider: ProviderInstanceEntry;
    readonly model: ServerProviderModel | null;
  } | null = null;
  if (value) {
    for (const provider of providers) {
      if (provider.instanceId !== value.instanceId) continue;
      const model = provider.models.find((m) => m.slug === value.model) ?? null;
      activeMatch = { provider, model };
      break;
    }
  }

  const effortInfo = resolveEffortOption(activeMatch?.model ?? null, value);

  const q = query.trim().toLowerCase();
  const filteredProviders = providers
    .map((provider) => {
      const visibleModels = provider.models
        .filter((m) => m.isLegacy !== true)
        .filter((m) => {
          if (!q) return true;
          return (
            m.name.toLowerCase().includes(q) ||
            m.slug.toLowerCase().includes(q) ||
            provider.displayName.toLowerCase().includes(q)
          );
        });
      return { provider, models: visibleModels };
    })
    .filter((group) => group.models.length > 0);

  const displayModelLabel = activeMatch?.model
    ? (activeMatch.model.shortName ?? activeMatch.model.name)
    : value?.model
      ? value.model
      : "默认模型";

  const displayProviderLabel = activeMatch?.provider.displayName ?? "";

  const handleSelectModel = (provider: ProviderInstanceEntry, model: ServerProviderModel) => {
    const sameModel = value?.instanceId === provider.instanceId && value?.model === model.slug;
    const next = sameModel
      ? value
      : createModelSelection(provider.instanceId, model.slug, buildDefaultOptionsForModel(model));
    onChange(next);
    saveLastKanbanModel(environmentId, next);
    setOpen(false);
    setQuery("");
  };

  const handleSelectEffort = (optionId: string, nextValue: string) => {
    if (!value) return;
    const prevOpts = (value.options ?? []).filter((o) => o.id !== optionId);
    const next = createModelSelection(value.instanceId, value.model, [
      ...prevOpts,
      { id: optionId, value: nextValue },
    ]);
    onChange(next);
    saveLastKanbanModel(environmentId, next);
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-1">
      <button
        type="button"
        disabled={disabled || providers.length === 0}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "inline-flex max-w-56 items-center gap-1.5 rounded-lg border border-border/80 bg-muted/40 text-foreground transition-colors hover:border-border hover:bg-muted/80 disabled:opacity-50",
          compact ? "h-7 px-2 text-2xs" : "h-7.5 px-2.5 text-xs",
        )}
      >
        <CpuIcon className="size-3 shrink-0 text-primary" />
        <span className="truncate font-medium">{displayModelLabel}</span>
        {displayProviderLabel && !compact ? (
          <span className="hidden shrink-0 text-2xs text-muted-foreground sm:inline">
            {displayProviderLabel}
          </span>
        ) : null}
        <ChevronDownIcon className="size-3 shrink-0 text-muted-foreground" />
      </button>

      {effortInfo ? (
        <div
          className="inline-flex h-7 items-center rounded-lg border border-border/70 bg-muted/35 p-0.5 text-2xs"
          role="group"
          aria-label="思考深度"
        >
          {effortInfo.descriptor.options.slice(0, 4).map((opt) => {
            const active = effortInfo.currentValue === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectEffort(effortInfo.descriptor.id, opt.id)}
                className={cn(
                  "rounded-md px-1.5 py-0.5 font-medium transition-colors",
                  active
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {formatEffortShort(opt.id)}
              </button>
            );
          })}
        </div>
      ) : null}

      {open ? (
        <div
          className={cn(
            "absolute left-0 z-50 flex w-72 flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl",
            placement === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          {totalModelCount > 8 ? (
            <div className="flex items-center gap-1.5 border-b border-border/70 px-2.5 py-2">
              <SearchIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.currentTarget.value)}
                placeholder="搜索模型或平台…"
                className="w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
              />
            </div>
          ) : null}

          <div className="max-h-72 overflow-y-auto p-1.5">
            {filteredProviders.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                {"当前机器暂无匹配模型"}
              </div>
            ) : (
              filteredProviders.map(({ provider, models }) => (
                <div key={provider.instanceId} className="mb-1.5 last:mb-0">
                  <div className="flex items-center justify-between px-2 py-1 text-2xs font-medium text-muted-foreground">
                    <span>{provider.displayName}</span>
                    {provider.status !== "ready" ? (
                      <span className="text-warning">{provider.status}</span>
                    ) : null}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {models.map((model) => {
                      const selected =
                        value?.instanceId === provider.instanceId && value?.model === model.slug;
                      return (
                        <button
                          key={`${provider.instanceId}:${model.slug}`}
                          type="button"
                          onClick={() => handleSelectModel(provider, model)}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                            selected
                              ? "bg-primary/10 font-medium text-foreground"
                              : "text-foreground/90 hover:bg-muted/70",
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate">{model.name}</div>
                            {model.slug !== model.name ? (
                              <div className="truncate font-mono text-2xs text-muted-foreground">
                                {model.slug}
                              </div>
                            ) : null}
                          </div>
                          {selected ? (
                            <CheckIcon className="size-3.5 shrink-0 text-primary" />
                          ) : model.isDefault ? (
                            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground">
                              {"默认"}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
