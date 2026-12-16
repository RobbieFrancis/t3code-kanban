import { useLocale } from "gt-react";

export type KanbanLang = "zh" | "en";

export function detectKanbanLang(locale?: string | null): KanbanLang {
  const raw =
    locale ||
    (typeof document !== "undefined" ? document.documentElement.lang : "") ||
    (typeof navigator !== "undefined" ? navigator.language : "") ||
    "zh";
  return raw.toLowerCase().startsWith("zh") ? "zh" : "en";
}

export function useKanbanLang(): KanbanLang {
  const locale = useLocale();
  return detectKanbanLang(locale);
}

export function tk(lang: KanbanLang, zh: string, en: string): string {
  return lang === "zh" ? zh : en;
}
