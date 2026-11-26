import { publicError, readSettings, runStart } from "@/lib/interview";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const result = await runStart(readSettings(body));
    return Response.json(result);
  } catch (error) {
    const fail = publicError(error);
    return Response.json({ error: fail.error }, { status: fail.status });
  }
}
