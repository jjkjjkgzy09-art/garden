import { assertSafeHttpsUrl } from "./ssrf";

export type ChatTurn = { role: "system" | "user" | "assistant"; content: string };

export type LlmConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
};

function completionsUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
}

export async function testLlm(config: LlmConfig): Promise<string> {
  await assertSafeHttpsUrl(config.baseUrl);
  const response = await fetch(completionsUrl(config.baseUrl), {
    method: "POST",
    redirect: "error",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0,
      max_tokens: 16,
      messages: [{ role: "user", content: "只回复：连接成功" }],
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`连接失败（${response.status}）`);
  }
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content?.trim() || "连接成功";
}

export async function streamLlm(
  config: LlmConfig,
  messages: ChatTurn[],
  onDelta: (text: string) => void,
): Promise<string> {
  await assertSafeHttpsUrl(config.baseUrl);
  const response = await fetch(completionsUrl(config.baseUrl), {
    method: "POST",
    redirect: "error",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: config.temperature,
      max_tokens: config.maxTokens,
      stream: true,
      messages,
    }),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok || !response.body) {
    throw new Error(`模型请求失败（${response.status}）`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n");
    buffer = parts.pop() ?? "";
    for (const raw of parts) {
      const line = raw.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
        };
        const delta = json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.message?.content ?? "";
        if (delta) {
          full += delta;
          onDelta(delta);
        }
      } catch {
        // ignore malformed keep-alive chunks
      }
    }
  }
  return full;
}

export function simulateReply(input: {
  heroineName: string;
  onStageNames: string[];
  focusNames: string[];
  userText: string;
  mode: "continue" | "speak";
}): string {
  const names = (input.focusNames.length ? input.focusNames : input.onStageNames).slice(0, 3);
  const speaker = names[0] || "在场众人";
  const second = names[1];
  const action =
    input.mode === "continue"
      ? "灯花轻轻爆了一下，席间的谈话停了半息。"
      : `众人听见${input.heroineName}开口，目光不约而同地落过来。`;
  const lines = [
    "【预演｜尚未接入模型】",
    "",
    action,
    "",
    `${speaker}：「我在。」`,
  ];
  if (second) {
    lines.push("", `${second}看了${speaker}一眼，没有立刻接话。`);
  }
  if (input.userText.trim()) {
    lines.push("", `这一幕先记下你的话，等接入 API 后再由角色按人设回应。`);
  } else {
    lines.push("", "夜色未散，下一句仍留给你。");
  }
  return lines.join("\n");
}
