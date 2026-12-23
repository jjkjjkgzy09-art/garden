import { bad, humanError, json, requireViewer } from "@/lib/auth";
import { getScript, insertCharacter } from "@/lib/store";
import { LIMITS, asBoolean, asImage, asString } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const script = await getScript(viewer.sub, id);
  if (!script) return bad("剧本不存在", 404);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("请求无效");
  try {
    const names = Array.isArray(body.names)
      ? body.names.map((item) => {
          if (typeof item !== "string") throw new Error("角色姓名必须是文字");
          return item.trim();
        }).filter(Boolean)
      : [asString(body.name, "角色姓名", LIMITS.name).trim()].filter(Boolean);
    if (names.length === 0) return bad("请填写角色姓名");
    if (names.some((name) => name.length > LIMITS.name)) return bad("角色姓名过长");
    const created = [];
    for (const name of names.slice(0, 20)) {
      created.push(
        await insertCharacter(viewer.sub, id, {
          name,
          title: asString(body.title, "角色身份", LIMITS.short),
          faction: asString(body.faction, "角色阵营", LIMITS.short, "配角") || "配角",
          color: asString(body.color, "角色颜色", 20, "#c4a574") || "#c4a574",
          avatar: asImage(body.avatar, "角色头像", name.slice(0, 1)),
          appearance: asString(body.appearance, "外貌", LIMITS.field),
          personality: asString(body.personality, "性格", LIMITS.field),
          speech: asString(body.speech, "口吻", LIMITS.field),
          secrets: asString(body.secrets, "秘密", LIMITS.field),
          relationships: asString(body.relationships, "人物关系", LIMITS.field),
          defaultOnStage: asBoolean(body.defaultOnStage, "默认在场", false),
        }),
      );
    }
    return json({ characters: created });
  } catch (error) {
    return bad(humanError(error, "新增失败"));
  }
}
