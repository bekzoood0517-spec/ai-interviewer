import { normalizeDebrief, normalizeStart, normalizeTurn } from "../lib/interview";
import { applyCandidateTurn, createSession } from "../lib/reduce";
import type { Session } from "../lib/types";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const start = normalizeStart({
  hr: { utterance: "Почему флористика?", questionId: "nope", isFollowUp: true, endsSession: true },
});
assert(start.hr.questionId === "q1" && start.hr.isFollowUp === false && start.hr.endsSession === false, "start ids");

let session: Session = createSession({
  id: "s",
  vacancyTitle: "флорист",
  vacancyBrief: "",
  grade: "intern",
  difficulty: "gentle",
  tone: "polite",
  result: { model: "grok-4.7", hr: start.hr },
});

for (let step = 1; step <= 4; step += 1) {
  const raw = normalizeTurn(
    session,
    {
      hr: { utterance: `Вопрос ${step + 1}`, questionId: "x", isFollowUp: false, endsSession: false },
      modelAnswer: { forQuestionId: session.turns.at(-1)?.questionId, text: "Эталон", whyStronger: "Конкретнее" },
    },
    false,
  );
  assert(raw.hr.endsSession === false, `step ${step} should continue`);
  session = applyCandidateTurn(session, "Мой ответ", { ...raw, model: "grok-4.7" });
}

assert(session.questionCount === 5, `count ${session.questionCount}`);
const last = normalizeTurn(
  session,
  {
    hr: { utterance: "Ещё один", questionId: "x", isFollowUp: true, endsSession: false },
    modelAnswer: { forQuestionId: "q5", text: "Финал", whyStronger: "Короче" },
  },
  false,
);
assert(last.hr.endsSession === true, "limit closes the session");
session = applyCandidateTurn(session, "Последний", { ...last, model: "grok-4.3" });
assert(session.phase === "closing", "phase closing");
assert(session.model === "grok-4.3", "model sticks to fast");
assert(session.turns.filter((turn) => turn.modelAnswer).length === 5, "five etalons");
assert(session.turns[0].modelAnswer?.text === "Эталон", "first etalon stays on first question");

let follow = createSession({
  id: "f",
  vacancyTitle: "backend",
  vacancyBrief: "платежи",
  grade: "senior",
  difficulty: "hard",
  tone: "blunt",
  result: { model: "grok-4.7", hr: { utterance: "Где риск?", questionId: "q1", isFollowUp: false, endsSession: false } },
});
const followRaw = normalizeTurn(
  follow,
  {
    hr: { utterance: "Какой именно риск?", questionId: "other", isFollowUp: true, endsSession: false },
    modelAnswer: { forQuestionId: "q1", text: "Риск в сверке.", whyStronger: "Назван механизм" },
  },
  false,
);
assert(followRaw.hr.isFollowUp && followRaw.hr.questionId === "q1", "follow-up keeps the question");
follow = applyCandidateTurn(follow, "Лаг", { ...followRaw, model: "grok-4.7" });
assert(follow.questionCount === 1, "follow-up does not spend the limit");

let mismatched = false;
try {
  normalizeTurn(
    follow,
    {
      hr: { utterance: "Дальше", questionId: "q2", isFollowUp: false, endsSession: false },
      modelAnswer: { forQuestionId: "q9", text: "Ответ", whyStronger: "Точнее" },
    },
    false,
  );
} catch {
  mismatched = true;
}
assert(mismatched, "wrong question is rejected once");
const coerced = normalizeTurn(
  follow,
  {
    hr: { utterance: "Дальше", questionId: "q2", isFollowUp: false, endsSession: false },
    modelAnswer: { forQuestionId: "q9", text: "Ответ", whyStronger: "Точнее" },
  },
  true,
);
assert(coerced.modelAnswer.forQuestionId === "q1", "second pass keeps the open question");

const debrief = normalizeDebrief({
  standing: "at",
  covered: ["смета", "сезон"],
  gaps: ["поставщики", "порча"],
  nextTime: "Повторить один заказ от заявки до выдачи.",
});
assert(debrief.standing === "at" && debrief.gaps.length === 2, "debrief shape");

console.log("ok");
