import { bad, json, requireViewer } from "@/lib/auth";
import { isSafeImageRef } from "@/lib/images";
import { deleteScript, getScript, updateScript } from "@/lib/store";

export const runtime = "nodejs";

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
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  for (const key of ["coverImage", "heroineAvatar"]) {
    if (typeof body[key] === "string" && !isSafeImageRef(body[key])) return bad("图片地址无效");
  }
  await updateScript(viewer.sub, id, body);
  return json({ script: await getScript(viewer.sub, id) });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  await deleteScript(viewer.sub, id);
  return json({ ok: true });
}
