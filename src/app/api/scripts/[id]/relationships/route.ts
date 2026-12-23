import { bad, json, requireViewer } from "@/lib/auth";
import { deleteScriptRelationship, getScript, upsertScriptRelationship } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const script = await getScript(viewer.sub, id);
  if (!script) return bad("剧本不存在", 404);
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    fromId?: string;
    toId?: string;
    relType?: string;
    label?: string;
    attitude?: string;
    isKey?: boolean;
  };
  if (!body.fromId || !body.toId) return bad("请选择关系两端");
  const relationship = await upsertScriptRelationship(viewer.sub, id, {
    id: body.id,
    fromId: body.fromId,
    toId: body.toId,
    relType: body.relType as "love" | "trust" | "hostile" | "secret" | undefined,
    label: body.label,
    attitude: body.attitude,
    isKey: body.isKey,
  });
  return json({ relationship });
}

export async function DELETE(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const url = new URL(request.url);
  const relId = url.searchParams.get("relId");
  if (!relId) return bad("缺少关系编号");
  await deleteScriptRelationship(viewer.sub, relId);
  return json({ ok: true });
}
