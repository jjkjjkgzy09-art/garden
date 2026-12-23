import { bad, json, requireViewer } from "@/lib/auth";
import { isSafeImageRef } from "@/lib/images";
import { deleteRoom, getRoomBundle, updateRoom } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const bundle = await getRoomBundle(viewer.sub, id);
  if (!bundle) return bad("剧组不存在", 404);
  return json(bundle);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  for (const key of ["backgroundImage", "heroineAvatar"]) {
    if (typeof body[key] === "string" && !isSafeImageRef(body[key])) return bad("图片地址无效");
  }
  if (Array.isArray(body.onStageIds) && body.onStageIds.length > 40) return bad("在场角色过多");
  await updateRoom(viewer.sub, id, body);
  const bundle = await getRoomBundle(viewer.sub, id);
  if (!bundle) return bad("剧组不存在", 404);
  return json(bundle);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  await deleteRoom(viewer.sub, id);
  return json({ ok: true });
}
