import { bad, json, requireViewer } from "@/lib/auth";
import { isSafeImageRef } from "@/lib/images";
import { getScript, insertCharacter } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const script = await getScript(viewer.sub, id);
  if (!script) return bad("剧本不存在", 404);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const names = Array.isArray(body.names)
    ? body.names.map(String).map((n) => n.trim()).filter(Boolean)
    : [String(body.name ?? "").trim()].filter(Boolean);
  if (names.length === 0) return bad("请填写角色姓名");
  if (typeof body.avatar === "string" && !isSafeImageRef(body.avatar) && body.avatar.length > 4) {
    return bad("头像地址无效");
  }
  try {
    const created = [];
    for (const name of names.slice(0, 20)) {
      created.push(
        await insertCharacter(viewer.sub, id, {
          name,
          title: String(body.title ?? ""),
          faction: String(body.faction ?? "配角"),
          color: String(body.color ?? "#c4a574"),
          avatar: String(body.avatar ?? name.slice(0, 1)),
          appearance: String(body.appearance ?? ""),
          personality: String(body.personality ?? ""),
          speech: String(body.speech ?? ""),
          secrets: String(body.secrets ?? ""),
          relationships: String(body.relationships ?? ""),
          defaultOnStage: Boolean(body.defaultOnStage),
        }),
      );
    }
    return json({ characters: created });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "新增失败");
  }
}
