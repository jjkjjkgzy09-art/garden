import { bad, humanError, requireViewer, json } from "@/lib/auth";
import { ensureSeeded, getSettings, listScripts } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    await ensureSeeded(viewer.sub);
    const [scripts, settings] = await Promise.all([listScripts(viewer.sub), getSettings(viewer.sub)]);
    return json({
      viewerName: viewer.name,
      scripts,
      settings: {
        provider: settings.provider,
        baseUrl: settings.baseUrl,
        model: settings.model,
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
        hasKey: settings.hasKey,
        keyHint: settings.keyHint,
      },
    });
  } catch (error) {
    return bad(humanError(error, "加载失败"), 500);
  }
}
