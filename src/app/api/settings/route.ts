import { bad, json, requireViewer } from "@/lib/auth";
import { assertSafeHttpsUrl } from "@/lib/ssrf";
import { getSettings, saveSettings } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const settings = await getSettings(viewer.sub);
  return json({
    provider: settings.provider,
    baseUrl: settings.baseUrl,
    model: settings.model,
    temperature: settings.temperature,
    maxTokens: settings.maxTokens,
    hasKey: settings.hasKey,
    keyHint: settings.keyHint,
  });
}

export async function PUT(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : undefined;
  if (baseUrl) {
    try {
      await assertSafeHttpsUrl(baseUrl);
    } catch (error) {
      return bad(error instanceof Error ? error.message : "接口地址无效");
    }
  }
  const settings = await saveSettings(viewer.sub, {
    provider: typeof body.provider === "string" ? body.provider : undefined,
    baseUrl,
    apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
    model: typeof body.model === "string" ? body.model : undefined,
    temperature: typeof body.temperature === "number" ? body.temperature : undefined,
    maxTokens: typeof body.maxTokens === "number" ? body.maxTokens : undefined,
    clearKey: body.clearKey === true,
  });
  return json(settings);
}
