import type { Difficulty, Grade, Standing, Tone } from "@/lib/types";

export const GRADE_LABEL: Record<Grade, string> = {
  intern: "Стажёр",
  junior: "Junior",
  middle: "Middle",
  senior: "Senior",
  lead: "Team Lead",
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  gentle: "Щадящий",
  medium: "Средний",
  hard: "Сложный",
};

export const TONE_LABEL: Record<Tone, string> = {
  polite: "Вежливый",
  blunt: "Грубый",
};

export const STANDING_LABEL: Record<Standing, string> = {
  below: "Ниже грейда",
  at: "На грейде",
  above: "Выше планки вопросов",
};
