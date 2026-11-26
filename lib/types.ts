export const PRIMARY_MODEL = "grok-4.7";
export const FAST_MODEL = "grok-4.3";

export const GRADES = ["intern", "junior", "middle", "senior", "lead"] as const;
export const DIFFICULTIES = ["gentle", "medium", "hard"] as const;
export const TONES = ["polite", "blunt"] as const;

export type Grade = (typeof GRADES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type Tone = (typeof TONES)[number];
export type ModelId = typeof PRIMARY_MODEL | typeof FAST_MODEL;
export type Standing = "below" | "at" | "above";
export type Phase = "interview" | "closing" | "debrief";

export type ModelAnswer = {
  text: string;
  whyStronger: string;
};

export type Turn = {
  questionId: string;
  hrText: string;
  isFollowUp: boolean;
  candidateText: string | null;
  modelAnswer: ModelAnswer | null;
};

export type Debrief = {
  standing: Standing;
  covered: string[];
  gaps: string[];
  nextTime: string;
};

export type Session = {
  id: string;
  vacancyTitle: string;
  vacancyBrief: string;
  grade: Grade;
  difficulty: Difficulty;
  tone: Tone;
  model: ModelId;
  questionCount: number;
  questionLimit: 5 | 8 | 12;
  turns: Turn[];
  phase: Phase;
  debrief: Debrief | null;
};

export type Draft = {
  vacancyTitle: string;
  vacancyBrief: string;
  grade: Grade | null;
  difficulty: Difficulty | null;
  tone: Tone | null;
};

export type HrPayload = {
  utterance: string;
  questionId: string;
  isFollowUp: boolean;
  endsSession: boolean;
};

export type TurnResult = {
  model: ModelId;
  hr: HrPayload;
  modelAnswer: {
    forQuestionId: string;
    text: string;
    whyStronger: string;
  };
};

export type StartResult = {
  model: ModelId;
  hr: HrPayload;
};

export type DebriefResult = {
  model: ModelId;
  debrief: Debrief;
};

export const QUESTION_LIMIT: Record<Difficulty, 5 | 8 | 12> = {
  gentle: 5,
  medium: 8,
  hard: 12,
};

export const ANSWER_LIMIT: Record<Grade, number> = {
  intern: 1200,
  junior: 1200,
  middle: 1800,
  senior: 1800,
  lead: 2200,
};

export function isGrade(value: unknown): value is Grade {
  return typeof value === "string" && GRADES.includes(value as Grade);
}

export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === "string" && DIFFICULTIES.includes(value as Difficulty);
}

export function isTone(value: unknown): value is Tone {
  return typeof value === "string" && TONES.includes(value as Tone);
}

export function isModelId(value: unknown): value is ModelId {
  return value === PRIMARY_MODEL || value === FAST_MODEL;
}
