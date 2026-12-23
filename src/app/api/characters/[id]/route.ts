import { bad, json, requireViewer } from "@/lib/auth";
import { isSafeImageRef } from "@/lib/images";
import { deleteCharacter, updateCharacter } from "@/lib/store";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof body.avatar === "string" && body.avatar.length > 4 && !isSafeImageRef(body.avatar)) {
    return bad("头像地址无效");
  }
  await updateCharacter(viewer.sub, id, body);
  return json({ ok: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  await deleteCharacter(viewer.sub, id);
  return json({ ok: true });
}
