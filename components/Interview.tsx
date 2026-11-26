"use client";

import { useEffect, useRef, useState } from "react";
import { DIFFICULTY_LABEL, GRADE_LABEL, STANDING_LABEL, TONE_LABEL } from "@/lib/labels";
import { FAST_MODEL, type Session } from "@/lib/types";

export function Interview({
  session,
  pending,
  failed,
  freshIndex,
  onAnswer,
  onEnd,
  onRetry,
  onAgain,
}: {
  session: Session;
  pending: boolean;
  failed: boolean;
  freshIndex: number | null;
  onAnswer: (text: string) => Promise<void>;
  onEnd: () => void;
  onRetry: () => void;
  onAgain: () => void;
}) {
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const live = session.phase === "interview";
  const meta = [
    GRADE_LABEL[session.grade],
    DIFFICULTY_LABEL[session.difficulty],
    TONE_LABEL[session.tone],
    session.model === FAST_MODEL ? "быстрая модель" : "",
  ].filter(Boolean);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = session.phase === "debrief" ? 0 : node.scrollHeight;
  }, [session.turns.length, session.phase, session.debrief]);

  useEffect(() => {
    if (live && !pending) fieldRef.current?.focus();
  }, [live, pending, session.turns.length]);

  let questionNumber = 0;

  async function submit() {
    const text = draft.trim();
    if (text.length < 2 || pending) return;
    try {
      await onAnswer(text);
      setDraft("");
    } catch {
      /* the room keeps the typed answer and shows the quiet failure line */
    }
  }

  return (
    <main className={`room shell tone-${session.tone}`}>
      <header className="top">
        <h1 className="role">{session.vacancyTitle}</h1>
        <p className="kicker">{meta.join(" · ")}</p>
        {live && (
          <button className="end" type="button" onClick={onEnd} disabled={pending}>
            Закончить
          </button>
        )}
      </header>
      <div className="stage">
        <div className="scroll" ref={scrollRef}>
          {session.debrief && (
            <section className="debrief">
              <h2 className="standing">{STANDING_LABEL[session.debrief.standing]}</h2>
              <div className="block">
                <p className="kicker">Темы</p>
                <p>{session.debrief.covered.join(". ")}</p>
              </div>
              <div className="block">
                <p className="kicker">Пробелы</p>
                <p>{session.debrief.gaps.join(". ")}</p>
              </div>
              <div className="block">
                <p className="kicker">Дальше</p>
                <p>{session.debrief.nextTime}</p>
              </div>
              <button className="again" type="button" onClick={onAgain}>
                Ещё раз
              </button>
            </section>
          )}
          {session.phase === "closing" && !failed && <p className="kicker listen">Слушает</p>}
          {session.phase === "closing" && failed && (
            <p className="fail listen">
              Ответ не дошёл
              <button className="retry" type="button" onClick={onRetry}>
                Повторить ход
              </button>
            </p>
          )}
          {session.turns.map((turn, index) => {
            const label =
              turn.questionId === "close" ? null : turn.isFollowUp ? "уточнение" : `вопрос ${(questionNumber += 1)}`;
            const last = index === session.turns.length - 1;
            return (
              <article className="beat" key={`${turn.questionId}-${index}`}>
                <div className="left">
                  {label && <p className="kicker">{label}</p>}
                  <p className="hr" aria-live={last ? "polite" : undefined}>
                    {turn.hrText}
                  </p>
                  {turn.candidateText && (
                    <div className="you">
                      <p className="kicker">Вы</p>
                      <p>{turn.candidateText}</p>
                    </div>
                  )}
                </div>
                <div className="right">
                  {turn.modelAnswer && (
                    <aside className={index === freshIndex ? "note is-new" : "note"}>
                      <p className="kicker">Эталон · {GRADE_LABEL[session.grade]}</p>
                      <p className="answer-text">{turn.modelAnswer.text}</p>
                      <p className="why">{turn.modelAnswer.whyStronger}</p>
                    </aside>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        {live && (
          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="composer-stack">
              {failed && (
                <p className="fail">
                  Ответ не дошёл
                  <button className="retry" type="button" onClick={onRetry}>
                    Повторить ход
                  </button>
                </p>
              )}
              <label className="sr-only" htmlFor="answer">
                Ответ
              </label>
              <textarea
                id="answer"
                ref={fieldRef}
                className="answer"
                rows={2}
                value={draft}
                placeholder="Ответ"
                disabled={pending}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void submit();
                  }
                }}
              />
            </div>
            <button className="send" type="submit" disabled={pending || draft.trim().length < 2}>
              {pending ? "Слушает" : "Ответить"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
