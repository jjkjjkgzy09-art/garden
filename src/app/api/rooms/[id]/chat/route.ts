import { bad, requireViewer } from "@/lib/auth";
import { runDirector } from "@/lib/chat";
import { getRoomBundle } from "@/lib/store";
import { asIdList } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const bundle = await getRoomBundle(viewer.sub, id);
  if (!bundle) return bad("剧组不存在", 404);
  const body = (await request.json().catch(() => null)) as {
    mode?: unknown;
    text?: unknown;
    focusIds?: unknown;
    clientMessageId?: unknown;
  } | null;
  if (!body) return bad("请求无效");
  if (body.mode != null && body.mode !== "continue" && body.mode !== "speak" && body.mode !== "regenerate") {
    return bad("操作无效");
  }
  if (body.text != null && typeof body.text !== "string") return bad("内容必须是文字");
  if (body.clientMessageId != null && typeof body.clientMessageId !== "string") return bad("消息编号无效");
  const mode = body.mode === "continue" || body.mode === "regenerate" ? body.mode : "speak";
  try {
    const allowed = new Set(bundle.characters.map((character) => character.id));
    const focusIds = body.focusIds == null ? [] : asIdList(body.focusIds, "点名名单", allowed);
    return runDirector({
      owner: viewer.sub,
      roomId: id,
      mode,
      userText: typeof body.text === "string" ? body.text : "",
      focusIds,
      clientMessageId: typeof body.clientMessageId === "string" ? body.clientMessageId : "",
    });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "生成失败");
  }
}
