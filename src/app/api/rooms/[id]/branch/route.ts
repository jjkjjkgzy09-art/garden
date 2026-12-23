import { bad, json, requireViewer } from "@/lib/auth";
import { branchRoom } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { messageId?: string; name?: string };
  if (!body.messageId) return bad("请选择分叉节点");
  const roomId = await branchRoom(viewer.sub, id, body.messageId, body.name?.trim() || "");
  if (!roomId) return bad("无法从此处分叉", 404);
  return json({ id: roomId });
}
