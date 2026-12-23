import { bad, json, requireViewer } from "@/lib/auth";
import { getRoomBundle, rewindFrom } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const bundle = await getRoomBundle(viewer.sub, id);
  if (!bundle) return bad("剧组不存在", 404);
  const body = (await request.json().catch(() => null)) as { messageId?: unknown } | null;
  if (!body || typeof body.messageId !== "string") return bad("请选择回退节点");
  if (!bundle.messages.some((message) => message.id === body.messageId)) return bad("消息不存在", 404);
  await rewindFrom(viewer.sub, id, body.messageId, true);
  return json(await getRoomBundle(viewer.sub, id));
}
