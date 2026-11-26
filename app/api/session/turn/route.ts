import { InterviewError, publicError, readSession, runTurn } from "@/lib/interview";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const session = readSession(body.session);
    const candidateText = typeof body.candidateText === "string" ? body.candidateText.trim() : "";
    if (candidateText.length < 2) throw new InterviewError(400, "short_answer");
    const result = await runTurn({ session, candidateText: candidateText.slice(0, 8000) });
    return Response.json(result);
  } catch (error) {
    const fail = publicError(error);
    return Response.json({ error: fail.error }, { status: fail.status });
  }
}
