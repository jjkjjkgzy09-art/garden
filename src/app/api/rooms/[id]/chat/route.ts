import { requireViewer } from "@/lib/auth";
import { runDirector } from "@/lib/chat";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    mode?: "continue" | "speak" | "regenerate";
    text?: string;
    focusIds?: string[];
  };
  const mode = body.mode === "continue" || body.mode === "regenerate" ? body.mode : "speak";
  return runDirector({
    owner: viewer.sub,
    roomId: id,
    mode,
    userText: body.text,
    focusIds: Array.isArray(body.focusIds) ? body.focusIds.slice(0, 8) : [],
  });
}
