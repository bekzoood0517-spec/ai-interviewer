import { generateRaw, temperatureFor, withFallback, ModelError } from "@/lib/grok";
import { debriefSystem, debriefUserPrompt, startUserPrompt, systemInstruction, turnUserPrompt } from "@/lib/prompt";
import {
  ANSWER_LIMIT,
  PRIMARY_MODEL,
  type Debrief,
  type DebriefResult,
  type Difficulty,
  type Grade,
  type ModelId,
  type Session,
  type Standing,
  type StartResult,
  type Tone,
  type TurnResult,
  isDifficulty,
  isGrade,
  isModelId,
  isTone,
} from "@/lib/types";

const HR_SCHEMA = {
  type: "object",
  properties: {
    utterance: { type: "string" },
    questionId: { type: "string" },
    isFollowUp: { type: "boolean" },
    endsSession: { type: "boolean" },
  },
  required: ["utterance", "questionId", "isFollowUp", "endsSession"],
};

const START_SCHEMA = {
  type: "object",
  properties: { hr: HR_SCHEMA },
  required: ["hr"],
};

const TURN_SCHEMA = {
  type: "object",
  properties: {
    hr: HR_SCHEMA,
    modelAnswer: {
      type: "object",
      properties: {
        forQuestionId: { type: "string" },
        text: { type: "string" },
        whyStronger: { type: "string" },
      },
      required: ["forQuestionId", "text", "whyStronger"],
    },
  },
  required: ["hr", "modelAnswer"],
};

const DEBRIEF_SCHEMA = {
  type: "object",
  properties: {
    standing: { type: "string", enum: ["below", "at", "above"] },
    covered: { type: "array", items: { type: "string" } },
    gaps: { type: "array", items: { type: "string" } },
    nextTime: { type: "string" },
  },
  required: ["standing", "covered", "gaps", "nextTime"],
};

export class InterviewError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ModelError("bad_shape", false);
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown, max: number, field: string) {
  if (typeof value !== "string") throw new ModelError(`empty_${field}`, false);
  const text = value.trim();
  if (!text) throw new ModelError(`empty_${field}`, false);
  if (text.length > max) throw new ModelError(`long_${field}`, false);
  return text;
}

function readHr(value: unknown) {
  const hr = asRecord(value);
  return {
    utterance: asString(hr.utterance, 900, "hr"),
    questionId: typeof hr.questionId === "string" ? hr.questionId : "",
    isFollowUp: hr.isFollowUp === true,
    endsSession: hr.endsSession === true,
  };
}

function clip(value: unknown, max: number) {
  const text = typeof value === "string" ? value.trim() : "";
  return text.slice(0, max);
}

export function normalizeStart(raw: unknown): Omit<StartResult, "model"> {
  const hr = readHr(asRecord(raw).hr);
  return {
    hr: { ...hr, questionId: "q1", isFollowUp: false, endsSession: false },
  };
}

export function normalizeTurn(session: Session, raw: unknown, allowIdMismatch: boolean): Omit<TurnResult, "model"> {
  const body = asRecord(raw);
  const hr = readHr(body.hr);
  const answer = asRecord(body.modelAnswer);
  const open = [...session.turns].reverse().find((turn) => turn.candidateText === null && turn.questionId !== "close");
  if (!open) throw new InterviewError(400, "no_open_question");

  const forQuestionId = typeof answer.forQuestionId === "string" ? answer.forQuestionId : "";
  if (!allowIdMismatch && forQuestionId !== open.questionId) {
    throw new ModelError("wrong_question", false);
  }

  const modelAnswer = {
    forQuestionId: open.questionId,
    text: asString(answer.text, ANSWER_LIMIT[session.grade], "answer"),
    whyStronger: asString(answer.whyStronger, 180, "why"),
  };

  const followUps = session.turns.filter((turn) => turn.questionId === open.questionId && turn.isFollowUp).length;
  const atLimit = session.questionCount >= session.questionLimit;
  const endsSession = hr.endsSession || atLimit;
  const isFollowUp = !endsSession && hr.isFollowUp && followUps < 2;
  const questionId = endsSession ? "close" : isFollowUp ? open.questionId : `q${session.questionCount + 1}`;

  return {
    hr: {
      utterance: hr.utterance,
      questionId,
      isFollowUp,
      endsSession,
    },
    modelAnswer,
  };
}

function asStanding(value: unknown): Standing {
  if (value === "below" || value === "at" || value === "above") return value;
  throw new ModelError("bad_standing", false);
}

export function normalizeDebrief(raw: unknown): Debrief {
  const body = asRecord(raw);
  const covered = Array.isArray(body.covered) ? body.covered.map((item) => clip(item, 180)).filter(Boolean) : [];
  const gaps = Array.isArray(body.gaps) ? body.gaps.map((item) => clip(item, 180)).filter(Boolean) : [];
  if (covered.length < 2 || covered.length > 5) throw new ModelError("bad_covered", false);
  if (gaps.length < 2 || gaps.length > 3) throw new ModelError("bad_gaps", false);
  return {
    standing: asStanding(body.standing),
    covered,
    gaps,
    nextTime: asString(body.nextTime, 800, "next"),
  };
}

function preferredModel(value: unknown): ModelId {
  return isModelId(value) ? value : PRIMARY_MODEL;
}

async function complete<T>(input: {
  preferred: ModelId;
  sessionId: string;
  system: string;
  promptFor: (correction?: string) => string;
  temperature: number;
  difficulty: Difficulty;
  schema: Record<string, unknown>;
  accept: (raw: unknown, allowMismatch: boolean) => T;
}) {
  let correction: string | undefined;
  let mismatches = 0;
  return withFallback({
    preferred: input.preferred,
    sessionId: input.sessionId,
    run: async (model) => {
      const raw = await generateRaw({
        model,
        system: input.system,
        user: input.promptFor(correction),
        temperature: input.temperature,
        difficulty: input.difficulty,
        schema: input.schema,
        sessionId: input.sessionId,
      });
      try {
        return input.accept(raw, mismatches > 0);
      } catch (error) {
        if (error instanceof ModelError) {
          correction = error.code;
          if (error.code === "wrong_question") mismatches += 1;
        } else {
          correction = "bad_shape";
        }
        throw error instanceof ModelError ? error : new ModelError("bad_shape", false);
      }
    },
  });
}

export async function runStart(input: {
  sessionId: string;
  vacancyTitle: string;
  vacancyBrief: string;
  grade: Grade;
  difficulty: Difficulty;
  tone: Tone;
}): Promise<StartResult> {
  const { value, model } = await complete({
    preferred: PRIMARY_MODEL,
    sessionId: input.sessionId,
    system: systemInstruction(input),
    promptFor: (correction) =>
      correction ? `${startUserPrompt()}\nПредыдущий ответ отклонён: ${correction}.` : startUserPrompt(),
    temperature: temperatureFor("interview", input.difficulty),
    difficulty: input.difficulty,
    schema: START_SCHEMA,
    accept: (raw) => normalizeStart(raw),
  });
  return { ...value, model };
}

export async function runTurn(input: { session: Session; candidateText: string }): Promise<TurnResult> {
  const session = input.session;
  const { value, model } = await complete({
    preferred: preferredModel(session.model),
    sessionId: session.id,
    system: systemInstruction(session),
    promptFor: (correction) => turnUserPrompt(session, input.candidateText, correction),
    temperature: temperatureFor("interview", session.difficulty),
    difficulty: session.difficulty,
    schema: TURN_SCHEMA,
    accept: (raw, allowMismatch) => normalizeTurn(session, raw, allowMismatch),
  });
  return { ...value, model };
}

export async function runDebrief(session: Session): Promise<DebriefResult> {
  const { value, model } = await complete({
    preferred: preferredModel(session.model),
    sessionId: session.id,
    system: debriefSystem(session),
    promptFor: (correction) => debriefUserPrompt(session, correction),
    temperature: temperatureFor("debrief", session.difficulty),
    difficulty: session.difficulty,
    schema: DEBRIEF_SCHEMA,
    accept: (raw) => normalizeDebrief(raw),
  });
  return { debrief: value, model };
}

export function readSettings(body: Record<string, unknown>) {
  const vacancyTitle = clip(body.vacancyTitle, 180);
  const vacancyBrief = clip(body.vacancyBrief, 8000);
  if (!vacancyTitle || !isGrade(body.grade) || !isDifficulty(body.difficulty) || !isTone(body.tone)) {
    throw new InterviewError(400, "bad_settings");
  }
  const sessionId = typeof body.sessionId === "string" && body.sessionId.length < 80 ? body.sessionId : "session";
  return {
    sessionId,
    vacancyTitle,
    vacancyBrief,
    grade: body.grade,
    difficulty: body.difficulty,
    tone: body.tone,
  };
}

export function readSession(value: unknown): Session {
  const body = asRecord(value);
  if (!isGrade(body.grade) || !isDifficulty(body.difficulty) || !isTone(body.tone)) {
    throw new InterviewError(400, "bad_session");
  }
  if (!Array.isArray(body.turns) || body.turns.length === 0 || body.turns.length > 40) {
    throw new InterviewError(400, "bad_session");
  }
  const turns = body.turns.map((item) => {
    const turn = asRecord(item);
    const hrText = clip(turn.hrText, 1200);
    if (!hrText || typeof turn.questionId !== "string") throw new InterviewError(400, "bad_session");
    const candidateText = typeof turn.candidateText === "string" ? clip(turn.candidateText, 8000) : null;
    let modelAnswer = null;
    if (turn.modelAnswer) {
      const answer = asRecord(turn.modelAnswer);
      const text = clip(answer.text, 3000);
      const whyStronger = clip(answer.whyStronger, 240);
      if (text) modelAnswer = { text, whyStronger };
    }
    return {
      questionId: turn.questionId.slice(0, 40),
      hrText,
      isFollowUp: turn.isFollowUp === true,
      candidateText: candidateText || null,
      modelAnswer,
    };
  });

  const questionLimit = body.difficulty === "gentle" ? 5 : body.difficulty === "hard" ? 12 : 8;
  const questionCount = typeof body.questionCount === "number" && body.questionCount > 0 ? Math.min(body.questionCount, 12) : 1;

  return {
    id: typeof body.id === "string" ? body.id.slice(0, 80) : "session",
    vacancyTitle: clip(body.vacancyTitle, 180) || "Вакансия",
    vacancyBrief: clip(body.vacancyBrief, 8000),
    grade: body.grade,
    difficulty: body.difficulty,
    tone: body.tone,
    model: preferredModel(body.model),
    questionCount,
    questionLimit,
    turns,
    phase: body.phase === "debrief" || body.phase === "closing" ? body.phase : "interview",
    debrief: null,
  };
}

export function publicError(error: unknown) {
  if (error instanceof InterviewError) return { status: error.status, error: error.message };
  if (error instanceof ModelError) return { status: 502, error: error.code };
  return { status: 502, error: "failed" };
}
