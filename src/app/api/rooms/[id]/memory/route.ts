import { bad, json, requireViewer } from "@/lib/auth";
import { organizeMemory } from "@/lib/chat";
import { getRoomBundle } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  try {
    await organizeMemory(viewer.sub, id);
    const bundle = await getRoomBundle(viewer.sub, id);
    if (!bundle) return bad("剧组不存在", 404);
    return json(bundle);
  } catch (error) {
    return bad(error instanceof Error ? error.message : "整理失败");
  }
}
