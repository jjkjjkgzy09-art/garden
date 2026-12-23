import { bad, humanError, json, requireViewer } from "@/lib/auth";
import { createBlankScript, listScripts } from "@/lib/store";
import { LIMITS } from "@/lib/validate";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return json({ scripts: await listScripts(viewer.sub) });
}

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => null)) as { title?: unknown } | null;
  if (!body || typeof body !== "object") return bad("请求无效");
  if (body.title != null && typeof body.title !== "string") return bad("剧本标题必须是文字");
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return bad("请填写剧本标题");
  if (title.length > LIMITS.title) return bad("剧本标题请控制在 50 字以内");
  try {
    const id = await createBlankScript(viewer.sub, title);
    return json({ id });
  } catch (error) {
    return bad(humanError(error, "创建失败"));
  }
}
