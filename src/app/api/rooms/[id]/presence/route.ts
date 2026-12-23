import { bad, json, requireViewer } from "@/lib/auth";
import { addMessage, getRoomBundle, updateRoom } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const bundle = await getRoomBundle(viewer.sub, id);
  if (!bundle) return bad("剧组不存在", 404);
  const body = (await request.json().catch(() => null)) as { characterId?: unknown; action?: unknown } | null;
  if (!body || typeof body.characterId !== "string") return bad("请选择角色");
  if (body.action !== "enter" && body.action !== "leave") return bad("操作无效");
  const character = bundle.characters.find((item) => item.id === body.characterId);
  if (!character) return bad("角色不存在", 404);
  const onStage = new Set(bundle.room.onStageIds);
  const pending = new Set(bundle.room.pendingSpeakerIds);
  if (body.action === "enter") {
    if (onStage.has(character.id)) return bad("该角色已经在场");
    onStage.add(character.id);
    pending.add(character.id);
  } else {
    if (!onStage.has(character.id)) return bad("该角色已经离场");
    onStage.delete(character.id);
    pending.delete(character.id);
  }
  const present = [...onStage];
  await updateRoom(viewer.sub, id, { onStageIds: present, pendingSpeakerIds: [...pending] });
  await addMessage(
    viewer.sub,
    id,
    "system",
    body.action === "enter" ? `${character.name} 来了` : `${character.name} 离开了`,
    {
      speakerId: "director",
      speakerName: "场控",
      presentCharacterIds: body.action === "enter" ? present : [...present, character.id],
      kind: "notice",
    },
  );
  return json(await getRoomBundle(viewer.sub, id));
}
