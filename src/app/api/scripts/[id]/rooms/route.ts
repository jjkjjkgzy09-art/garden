import { bad, humanError, json, requireViewer } from "@/lib/auth";
import { createRoom, getScript } from "@/lib/store";
import { asIdList } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const script = await getScript(viewer.sub, id);
  if (!script) return bad("剧本不存在", 404);
  const body = (await request.json().catch(() => ({}))) as { name?: unknown; onStageIds?: unknown };
  if (body.name != null && typeof body.name !== "string") return bad("剧组名必须是文字");
  try {
    const allowed = new Set(script.characters.map((character) => character.id));
    const onStageIds = body.onStageIds == null ? undefined : asIdList(body.onStageIds, "在场名单", allowed);
    const roomId = await createRoom(viewer.sub, id, typeof body.name === "string" ? body.name : "", onStageIds);
    if (!roomId) return bad("剧本不存在", 404);
    return json({ id: roomId });
  } catch (error) {
    return bad(humanError(error, "创建失败"));
  }
}
