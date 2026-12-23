import { bad, humanError, json, requireViewer } from "@/lib/auth";
import { isSafeImageRef } from "@/lib/images";
import { deleteRoom, getRoomBundle, updateRoom } from "@/lib/store";
import { asIdList, patchHasBadType } from "@/lib/validate";

export const runtime = "nodejs";

const STRINGS = [
  "name",
  "sceneNote",
  "memoryEvents",
  "memoryRelations",
  "memoryForeshadow",
  "backgroundImage",
  "heroineName",
  "heroineIdentity",
  "heroinePersonality",
  "heroineGoals",
  "heroineAvatar",
  "worldbuilding",
  "writingStyle",
];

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
  const bundle = await getRoomBundle(viewer.sub, id);
  if (!bundle) return bad("剧组不存在", 404);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("请求无效");
  if (patchHasBadType(body, STRINGS, [], ["bgDim", "bgBlur"])) return bad("字段类型不正确");
  if (typeof body.name === "string" && !body.name.trim()) return bad("请填写剧组名");
  for (const key of ["backgroundImage", "heroineAvatar"]) {
    if (typeof body[key] === "string" && body[key] && !isSafeImageRef(body[key])) return bad("图片地址无效");
  }
  try {
    if ("onStageIds" in body) {
      const allowed = new Set(bundle.characters.map((character) => character.id));
      body.onStageIds = asIdList(body.onStageIds, "在场名单", allowed);
    }
    if ("pendingSpeakerIds" in body) {
      const allowed = new Set(bundle.characters.map((character) => character.id));
      body.pendingSpeakerIds = asIdList(body.pendingSpeakerIds, "待发言名单", allowed);
    }
    const updated = await updateRoom(viewer.sub, id, body);
    if (!updated) return bad("剧组不存在", 404);
    return json(await getRoomBundle(viewer.sub, id));
  } catch (error) {
    return bad(humanError(error, "保存失败"));
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const deleted = await deleteRoom(viewer.sub, id);
  if (!deleted) return bad("剧组不存在", 404);
  return json({ ok: true });
}
