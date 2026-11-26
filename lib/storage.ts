import { DIFFICULTIES, GRADES, TONES, type Draft, type Session } from "@/lib/types";

const SESSION_KEY = "cabinet.session";
const DRAFT_KEY = "cabinet.draft";

export const EMPTY_DRAFT: Draft = {
  vacancyTitle: "",
  vacancyBrief: "",
  grade: null,
  difficulty: null,
  tone: null,
};

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === "string" && allowed.includes(value as T) ? (value as T) : null;
}

export function readDraft(raw: string | null): Draft {
  if (!raw) return EMPTY_DRAFT;
  try {
    const body = JSON.parse(raw) as Partial<Draft>;
    return {
      vacancyTitle: typeof body.vacancyTitle === "string" ? body.vacancyTitle : "",
      vacancyBrief: typeof body.vacancyBrief === "string" ? body.vacancyBrief : "",
      grade: oneOf(body.grade, GRADES),
      difficulty: oneOf(body.difficulty, DIFFICULTIES),
      tone: oneOf(body.tone, TONES),
    };
  } catch {
    return EMPTY_DRAFT;
  }
}

export function readStoredSession(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const body = JSON.parse(raw) as Session;
    if (!body || !Array.isArray(body.turns) || !body.vacancyTitle) return null;
    if (body.phase !== "interview" && body.phase !== "closing" && body.phase !== "debrief") return null;
    return body;
  } catch {
    return null;
  }
}

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function loadCabinet() {
  const store = storage();
  if (!store) return { draft: EMPTY_DRAFT, session: null };
  return {
    draft: readDraft(store.getItem(DRAFT_KEY)),
    session: readStoredSession(store.getItem(SESSION_KEY)),
  };
}

export function saveCabinet(draft: Draft, session: Session | null) {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(DRAFT_KEY, JSON.stringify(draft));
    if (session) store.setItem(SESSION_KEY, JSON.stringify(session));
    else store.removeItem(SESSION_KEY);
  } catch {
    // private mode can reject writes; the room still works for this tab
  }
}
