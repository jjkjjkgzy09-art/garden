import { bad, json, requireViewer } from "@/lib/auth";
import { duplicateScript } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const next = await duplicateScript(viewer.sub, id);
  if (!next) return bad("剧本不存在", 404);
  return json({ id: next });
}
