import { bad, json, requireViewer } from "@/lib/auth";
import { updateMessage } from "@/lib/store";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { content?: string };
  if (typeof body.content !== "string" || body.content.length > 20000) return bad("内容无效");
  await updateMessage(viewer.sub, id, body.content);
  return json({ ok: true });
}
