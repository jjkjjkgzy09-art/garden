import { bad, json, requireViewer } from "@/lib/auth";
import { deleteRoomRelationship, getRoomBundle, upsertRoomRelationship } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const bundle = await getRoomBundle(viewer.sub, id);
  if (!bundle) return bad("剧组不存在", 404);
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    fromId?: string;
    toId?: string;
    relType?: "love" | "trust" | "hostile" | "secret";
    label?: string;
    attitude?: string;
    isKey?: boolean;
  };
  if (!body.fromId || !body.toId) return bad("请选择关系两端");
  try {
    const relationship = await upsertRoomRelationship(viewer.sub, id, {
      id: body.id,
      fromId: body.fromId,
      toId: body.toId,
      relType: body.relType,
      label: body.label,
      attitude: body.attitude,
      isKey: body.isKey,
    });
    return json({ relationship });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "保存失败");
  }
}

export async function DELETE(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const relId = new URL(request.url).searchParams.get("relId");
  if (!relId) return bad("缺少关系编号");
  await deleteRoomRelationship(viewer.sub, relId);
  return json({ ok: true });
}
