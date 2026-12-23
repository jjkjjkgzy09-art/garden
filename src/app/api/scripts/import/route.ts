import { bad, humanError, json, requireViewer } from "@/lib/auth";
import { importScript } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const payload = await request.json().catch(() => null);
  if (!payload) return bad("导入文件不是有效的 JSON");
  try {
    const id = await importScript(viewer.sub, payload);
    return json({ id });
  } catch (error) {
    return bad(humanError(error, "导入失败，没有写入任何内容"));
  }
}
