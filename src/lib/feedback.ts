/** Zpětná vazba od uživatelů – společné typy a texty (server i klient). */

export const FEEDBACK_KINDS = [
  { value: "bug", label: "Chyba" },
  { value: "idea", label: "Nápad" },
  { value: "feedback", label: "Zpětná vazba" },
] as const;

export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]["value"];

export const FEEDBACK_LABEL: Record<FeedbackKind, string> = { bug: "Chyba", idea: "Nápad", feedback: "Zpětná vazba" };

export const FEEDBACK_MAX = 5000;

export interface FeedbackItem {
  id: string;
  user_id: string | null;
  author_name: string;
  author_email: string | null;
  author_role: string | null;
  kind: FeedbackKind;
  message: string;
  page: string | null;
  user_agent: string | null;
  resolved: boolean;
  created_at: string;
}
