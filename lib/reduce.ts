import {
  QUESTION_LIMIT,
  type Difficulty,
  type Grade,
  type ModelId,
  type Session,
  type StartResult,
  type Tone,
  type TurnResult,
} from "@/lib/types";

export function createSession(input: {
  id: string;
  vacancyTitle: string;
  vacancyBrief: string;
  grade: Grade;
  difficulty: Difficulty;
  tone: Tone;
  result: StartResult;
}): Session {
  return {
    id: input.id,
    vacancyTitle: input.vacancyTitle,
    vacancyBrief: input.vacancyBrief,
    grade: input.grade,
    difficulty: input.difficulty,
    tone: input.tone,
    model: input.result.model,
    questionCount: 1,
    questionLimit: QUESTION_LIMIT[input.difficulty],
    phase: "interview",
    debrief: null,
    turns: [
      {
        questionId: "q1",
        hrText: input.result.hr.utterance,
        isFollowUp: false,
        candidateText: null,
        modelAnswer: null,
      },
    ],
  };
}

export function applyCandidateTurn(session: Session, candidateText: string, result: TurnResult): Session {
  const openIndex = session.turns.findIndex(
    (turn) => turn.candidateText === null && turn.questionId !== "close",
  );
  if (openIndex === -1) return session;

  const turns = session.turns.map((turn, index) =>
    index === openIndex
      ? {
          ...turn,
          candidateText,
          modelAnswer: {
            text: result.modelAnswer.text,
            whyStronger: result.modelAnswer.whyStronger,
          },
        }
      : turn,
  );

  if (result.hr.endsSession) {
    turns.push({
      questionId: "close",
      hrText: result.hr.utterance,
      isFollowUp: false,
      candidateText: null,
      modelAnswer: null,
    });
    return { ...session, turns, model: result.model, phase: "closing" };
  }

  const isFollowUp = result.hr.isFollowUp;
  turns.push({
    questionId: isFollowUp ? session.turns[openIndex].questionId : result.hr.questionId,
    hrText: result.hr.utterance,
    isFollowUp,
    candidateText: null,
    modelAnswer: null,
  });

  return {
    ...session,
    turns,
    model: result.model,
    questionCount: isFollowUp ? session.questionCount : session.questionCount + 1,
    phase: "interview",
  };
}

export function withModel(session: Session, model: ModelId): Session {
  return session.model === model ? session : { ...session, model };
}
