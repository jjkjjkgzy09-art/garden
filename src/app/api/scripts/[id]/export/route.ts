import { bad, requireViewer } from "@/lib/auth";
import { exportScript } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const payload = await exportScript(viewer.sub, id);
  if (!payload) return bad("剧本不存在", 404);
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="script-${id}.json"`,
      "cache-control": "private, no-store",
    },
  });
}
