import { bad, humanError, json, requireViewer } from "@/lib/auth";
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
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("请求无效");
  if (body.provider != null && typeof body.provider !== "string") return bad("服务商必须是文字");
  if (body.model != null && typeof body.model !== "string") return bad("模型名必须是文字");
  if (body.apiKey != null && typeof body.apiKey !== "string") return bad("API Key 必须是文字");
  if (body.temperature != null && typeof body.temperature !== "number") return bad("温度必须是数字");
  if (body.maxTokens != null && typeof body.maxTokens !== "number") return bad("长度必须是数字");
  const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : undefined;
  if (body.baseUrl != null && typeof body.baseUrl !== "string") return bad("接口地址必须是文字");
  if (baseUrl) {
    try {
      await assertSafeHttpsUrl(baseUrl);
    } catch (error) {
      return bad(error instanceof Error ? error.message : "接口地址无效");
    }
  }
  try {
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
  } catch (error) {
    return bad(humanError(error, "保存失败"));
  }
}
