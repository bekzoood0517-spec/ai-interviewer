import { InterviewError, publicError, readSession, readSettings, runDebrief, runStart, runTurn } from "@/lib/interview";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const input = body.input;
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new InterviewError(400, "bad_op");
    }
    const payload = input as Record<string, unknown>;
    if (body.op === "start") return Response.json(await runStart(readSettings(payload)));
    if (body.op === "turn") {
      const session = readSession(payload.session);
      const candidateText = typeof payload.candidateText === "string" ? payload.candidateText.trim() : "";
      if (candidateText.length < 2) throw new InterviewError(400, "short_answer");
      return Response.json(await runTurn({ session, candidateText: candidateText.slice(0, 8000) }));
    }
    if (body.op === "debrief") return Response.json(await runDebrief(readSession(payload.session)));
    throw new InterviewError(400, "bad_op");
  } catch (error) {
    const fail = publicError(error);
    return Response.json({ error: fail.error }, { status: fail.status });
  }
}
