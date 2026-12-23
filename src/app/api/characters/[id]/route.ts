import { bad, humanError, json, requireViewer } from "@/lib/auth";
import { isSafeImageRef } from "@/lib/images";
import { deleteCharacter, getCharacter, updateCharacter } from "@/lib/store";
import { LIMITS, patchHasBadType } from "@/lib/validate";

export const runtime = "nodejs";

const STRINGS = ["name", "title", "faction", "color", "avatar", "appearance", "personality", "speech", "secrets", "relationships"];

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("请求无效");
  if (patchHasBadType(body, STRINGS, ["defaultOnStage"], ["sortOrder"])) return bad("字段类型不正确");
  if (typeof body.name === "string" && !body.name.trim()) return bad("请填写角色姓名");
  if (typeof body.name === "string" && body.name.trim().length > LIMITS.name) return bad("角色姓名过长");
  if (typeof body.avatar === "string" && body.avatar.length > 4 && !isSafeImageRef(body.avatar)) return bad("头像地址无效");
  try {
    const updated = await updateCharacter(viewer.sub, id, body);
    if (!updated) return bad("角色不存在", 404);
    return json({ character: await getCharacter(viewer.sub, id) });
  } catch (error) {
    return bad(humanError(error, "保存失败"));
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const deleted = await deleteCharacter(viewer.sub, id);
  if (!deleted) return bad("角色不存在", 404);
  return json({ ok: true });
}
