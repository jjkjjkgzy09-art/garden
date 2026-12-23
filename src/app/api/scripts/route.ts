import { json, requireViewer } from "@/lib/auth";
import { createBlankScript, listScripts } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return json({ scripts: await listScripts(viewer.sub) });
}

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => ({}))) as { title?: string };
  const id = await createBlankScript(viewer.sub, body.title?.trim() || "未命名剧本");
  return json({ id });
}
