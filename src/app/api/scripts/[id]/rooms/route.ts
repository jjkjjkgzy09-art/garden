import { bad, json, requireViewer } from "@/lib/auth";
import { createRoom } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { name?: string };
  try {
    const roomId = await createRoom(viewer.sub, id, body.name?.trim() || "新剧组");
    if (!roomId) return bad("剧本不存在", 404);
    return json({ id: roomId });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "创建失败");
  }
}
