"use client";

import { useEffect, useRef, useState } from "react";
import { Interview } from "@/components/Interview";
import { Setup } from "@/components/Setup";
import { applyCandidateTurn, createSession } from "@/lib/reduce";
import { EMPTY_DRAFT, loadCabinet, saveCabinet } from "@/lib/storage";
import type { DebriefResult, Draft, Session, StartResult, TurnResult } from "@/lib/types";

type Op = "start" | "turn" | "debrief";

export default function Page() {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [session, setSession] = useState<Session | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [freshIndex, setFreshIndex] = useState<number | null>(null);
  const lastCall = useRef<{ op: Op; input: unknown } | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const debriefStarted = useRef(false);
  const inflight = useRef(0);
  const skipSave = useRef(true);
  sessionRef.current = session;

  useEffect(() => {
    const stored = loadCabinet();
    setDraft(stored.draft);
    setSession(stored.session);
  }, []);

  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    saveCabinet(draft, session);
  }, [draft, session]);

  async function post<T>(op: Op, input: unknown, viaRetry = false): Promise<T> {
    lastCall.current = { op, input };
    inflight.current += 1;
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch(viaRetry ? "/api/session/retry" : `/api/session/${op}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(viaRetry ? { op, input } : input),
      });
      const data = (await response.json()) as T & { error?: string };
      if (!response.ok) throw new Error(data.error || "failed");
      return data;
    } catch (error) {
      setFailed(true);
      throw error;
    } finally {
      inflight.current -= 1;
      if (inflight.current === 0) setPending(false);
    }
  }

  async function loadDebrief(current: Session, viaRetry = false) {
    const result = await post<DebriefResult>("debrief", { session: current }, viaRetry);
    setSession({ ...current, model: result.model, phase: "debrief", debrief: result.debrief });
  }

  useEffect(() => {
    if (!session || session.phase !== "closing" || session.debrief || debriefStarted.current) return;
    debriefStarted.current = true;
    void loadDebrief(session).catch(() => undefined);
    // resume a closing session once after reload
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.phase, session?.id]);

  async function begin(input: {
    sessionId: string;
    vacancyTitle: string;
    vacancyBrief: string;
    grade: NonNullable<Draft["grade"]>;
    difficulty: NonNullable<Draft["difficulty"]>;
    tone: NonNullable<Draft["tone"]>;
  }, viaRetry = false) {
    const result = await post<StartResult>("start", input, viaRetry);
    debriefStarted.current = false;
    setFreshIndex(null);
    setSession(
      createSession({
        id: input.sessionId,
        vacancyTitle: input.vacancyTitle,
        vacancyBrief: input.vacancyBrief,
        grade: input.grade,
        difficulty: input.difficulty,
        tone: input.tone,
        result,
      }),
    );
  }

  async function start() {
    if (!draft.grade || !draft.difficulty || !draft.tone || !draft.vacancyTitle.trim()) return;
    await begin({
      sessionId: crypto.randomUUID(),
      vacancyTitle: draft.vacancyTitle.trim(),
      vacancyBrief: draft.vacancyBrief.trim(),
      grade: draft.grade,
      difficulty: draft.difficulty,
      tone: draft.tone,
    });
  }

  async function answer(text: string, viaRetry = false) {
    const current = sessionRef.current;
    if (!current) return;
    const openIndex = current.turns.findIndex((turn) => turn.candidateText === null && turn.questionId !== "close");
    const result = await post<TurnResult>("turn", { session: current, candidateText: text }, viaRetry);
    const next = applyCandidateTurn(current, text, result);
    setFreshIndex(openIndex);
    setSession(next);
    if (next.phase === "closing") {
      debriefStarted.current = true;
      await loadDebrief(next);
    }
  }

  async function end() {
    const current = sessionRef.current;
    if (!current) return;
    debriefStarted.current = true;
    const closing = { ...current, phase: "closing" as const };
    setSession(closing);
    await loadDebrief(closing);
  }

  async function retry() {
    const call = lastCall.current;
    if (!call) return;
    if (call.op === "start") {
      await begin(call.input as Parameters<typeof begin>[0], true);
      return;
    }
    if (call.op === "turn") {
      const text = (call.input as { candidateText?: string }).candidateText;
      if (text) await answer(text, true);
      return;
    }
    const current = sessionRef.current;
    if (current) await loadDebrief(current, true);
  }

  function again() {
    const current = sessionRef.current;
    if (current) {
      setDraft({
        vacancyTitle: current.vacancyTitle,
        vacancyBrief: current.vacancyBrief,
        grade: current.grade,
        difficulty: current.difficulty,
        tone: current.tone,
      });
    }
    debriefStarted.current = false;
    setFailed(false);
    setFreshIndex(null);
    setSession(null);
  }

  if (!session) {
    return (
      <Setup
        draft={draft}
        pending={pending}
        failed={failed}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        onStart={() => void start().catch(() => undefined)}
        onRetry={() => void retry().catch(() => undefined)}
      />
    );
  }

  return (
    <Interview
      session={session}
      pending={pending}
      failed={failed}
      freshIndex={freshIndex}
      onAnswer={answer}
      onEnd={() => void end().catch(() => undefined)}
      onRetry={() => void retry().catch(() => undefined)}
      onAgain={again}
    />
  );
}
