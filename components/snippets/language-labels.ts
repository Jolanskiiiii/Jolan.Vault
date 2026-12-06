import { CODE_LANGUAGES, type CodeLanguage } from "@/types/models";

/**
 * Language display names and the server-side size rule, in a module with no
 * directive so Server Components, Client Components and the forms all read the
 * same values. The cap is enforced again in `lib/actions/snippets.ts`; the number
 * here only drives the counter text.
 */
export const LANGUAGE_LABELS: Record<CodeLanguage, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  tsx: "TSX",
  python: "Python",
  sql: "SQL",
  html: "HTML",
  css: "CSS",
  json: "JSON",
  bash: "Bash",
  git: "Git",
  yaml: "YAML",
  markdown: "Markdown",
};

export const LANGUAGE_LIST: readonly CodeLanguage[] = CODE_LANGUAGES;

export const CODE_CHAR_CAP = 40_000;

export function languageLabel(language: CodeLanguage): string {
  return LANGUAGE_LABELS[language] ?? language;
}
