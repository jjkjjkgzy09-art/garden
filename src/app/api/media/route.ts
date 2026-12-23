import { bad, humanError, json, requireViewer } from "@/lib/auth";
import { decodeImage, mediaUrl } from "@/lib/images";
import { saveMedia } from "@/lib/store";

export const runtime = "nodejs";

const MAX_BYTES = 3_500_000;

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return bad("请选择图片文件");
  if (file.size > MAX_BYTES) return bad("图片请小于 3.5MB");
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = decodeImage(bytes);
  if (!mime) return bad("图片无法识别，请换一张 JPG、PNG、WEBP 或 GIF");
  try {
    const id = await saveMedia(viewer.sub, mime, bytes);
    return json({ id, url: mediaUrl(id) });
  } catch (error) {
    return bad(humanError(error, "上传失败"));
  }
}
