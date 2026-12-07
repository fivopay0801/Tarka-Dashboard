import { en } from "./en";
import { hi } from "./hi";
import { mr } from "./mr";

export type Language = "en" | "hi" | "mr";

export const LANGUAGES: Array<{ code: Language; label: string; nativeLabel: string }> = [
  { code: "en", label: "English", nativeLabel: "English" },
  { code: "hi", label: "Hindi", nativeLabel: "हिंदी" },
  { code: "mr", label: "Marathi", nativeLabel: "मराठी" },
];

const dictionaries: Record<Language, Record<string, Record<string, string>>> = {
  en,
  hi,
  mr,
};

export function getTranslation(lang: Language, path: string, fallback?: string): string {
  const [section, key] = path.split(".");
  if (!section || !key) return fallback || path;
  return dictionaries[lang]?.[section]?.[key] || dictionaries.en?.[section]?.[key] || fallback || path;
}
