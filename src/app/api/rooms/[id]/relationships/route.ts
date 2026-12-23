import { bad, humanError, json, requireViewer } from "@/lib/auth";
import { deleteRoomRelationship, getRoomBundle, upsertRoomRelationship } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const bundle = await getRoomBundle(viewer.sub, id);
  if (!bundle) return bad("剧组不存在", 404);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("请求无效");
  if (typeof body.fromId !== "string" || typeof body.toId !== "string") return bad("请选择关系两端");
  if (body.id != null && typeof body.id !== "string") return bad("关系编号无效");
  try {
    const relationship = await upsertRoomRelationship(viewer.sub, id, {
      id: typeof body.id === "string" ? body.id : undefined,
      fromId: body.fromId,
      toId: body.toId,
      relType: body.relType as "love" | "trust" | "hostile" | "secret" | undefined,
      label: typeof body.label === "string" ? body.label : "",
      attitude: typeof body.attitude === "string" ? body.attitude : "",
      isKey: body.isKey !== false,
    });
    return json({ relationship });
  } catch (error) {
    const message = humanError(error, "保存失败");
    return bad(message, message.includes("不存在") ? 404 : 400);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const bundle = await getRoomBundle(viewer.sub, id);
  if (!bundle) return bad("剧组不存在", 404);
  const relId = new URL(request.url).searchParams.get("relId");
  if (!relId) return bad("缺少关系编号");
  if (!bundle.relationships.some((rel) => rel.id === relId)) return bad("关系不存在", 404);
  const deleted = await deleteRoomRelationship(viewer.sub, relId);
  if (!deleted) return bad("关系不存在", 404);
  return json({ ok: true });
}
