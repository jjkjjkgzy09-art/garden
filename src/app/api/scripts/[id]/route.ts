import { bad, json, requireViewer } from "@/lib/auth";
import { isSafeImageRef } from "@/lib/images";
import { deleteScript, getScript, updateScript } from "@/lib/store";
import { LIMITS, patchHasBadType } from "@/lib/validate";

export const runtime = "nodejs";

const STRINGS = [
  "title",
  "coverColor",
  "coverImage",
  "tags",
  "worldbuilding",
  "hiddenPlot",
  "heroineName",
  "heroineIdentity",
  "heroinePersonality",
  "heroineGoals",
  "heroineAvatar",
  "writingStyle",
  "openingScene",
];

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const script = await getScript(viewer.sub, id);
  if (!script) return bad("剧本不存在", 404);
  return json({ script });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("请求无效");
  const badType = patchHasBadType(body, STRINGS);
  if (badType) return bad("字段类型不正确");
  if (typeof body.title === "string") {
    if (!body.title.trim()) return bad("请填写剧本标题");
    if (body.title.trim().length > LIMITS.title) return bad("剧本标题请控制在 50 字以内");
    body.title = body.title.trim();
  }
  for (const key of ["coverImage", "heroineAvatar"]) {
    if (typeof body[key] === "string" && body[key] && !isSafeImageRef(body[key])) return bad("图片地址无效");
  }
  const updated = await updateScript(viewer.sub, id, body);
  if (!updated) return bad("剧本不存在", 404);
  return json({ script: await getScript(viewer.sub, id) });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const deleted = await deleteScript(viewer.sub, id);
  if (!deleted) return bad("剧本不存在", 404);
  return json({ ok: true });
}
