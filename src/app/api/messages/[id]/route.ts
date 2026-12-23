import { bad, json, requireViewer } from "@/lib/auth";
import { updateMessage } from "@/lib/store";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as { content?: unknown } | null;
  if (!body || typeof body.content !== "string") return bad("内容必须是文字");
  if (body.content.length > 20000) return bad("内容过长");
  const updated = await updateMessage(viewer.sub, id, body.content);
  if (!updated) return bad("消息不存在", 404);
  return json({ ok: true });
}
