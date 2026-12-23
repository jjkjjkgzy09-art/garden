import { bad, json, requireViewer } from "@/lib/auth";
import { testLlm } from "@/lib/llm";
import { getSettings } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const settings = await getSettings(viewer.sub);
  if (!settings.apiKey) return bad("请先保存 API Key");
  try {
    const reply = await testLlm({
      baseUrl: settings.baseUrl,
      apiKey: settings.apiKey,
      model: settings.model,
      temperature: settings.temperature,
      maxTokens: settings.maxTokens,
    });
    return json({ ok: true, reply });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "测试失败");
  }
}
