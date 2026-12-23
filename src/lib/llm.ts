import https from "node:https";
import { resolvePublicHost } from "./ssrf";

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

export function explainLlmError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (/401|403|invalid.*key|incorrect api key|unauthorized/i.test(message)) return "API Key 无效";
  if (/ENOTFOUND|EAI_AGAIN|无法解析|不可达|ECONNREFUSED|certificate/i.test(message)) return "地址不可达";
  if (/timeout|Timeout|aborted|超时/i.test(message)) return "模型请求超时";
  if (/内网|https|接口地址/.test(message)) return message;
  if (message) return message.startsWith("模型") || message.includes("失败") ? message : `模型报错：${message}`;
  return "模型报错";
}

async function postJson(urlText: string, apiKey: string, body: unknown, timeoutMs: number): Promise<{ status: number; text: string }> {
  const { url, address } = await resolvePublicHost(urlText);
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const request = https.request(
      {
        host: address,
        port: url.port ? Number(url.port) : 443,
        servername: url.hostname,
        path: `${url.pathname}${url.search}`,
        method: "POST",
        headers: {
          host: url.host,
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
          "content-length": Buffer.byteLength(payload),
        },
        timeout: timeoutMs,
      },
      (response) => {
        if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400) {
          reject(new Error("接口地址发生了跳转，已拒绝"));
          response.resume();
          return;
        }
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        response.on("end", () => resolve({ status: response.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8") }));
      },
    );
    request.on("timeout", () => {
      request.destroy();
      reject(new Error("模型请求超时"));
    });
    request.on("error", (error) => reject(error));
    request.write(payload);
    request.end();
  });
}

export async function testLlm(config: LlmConfig): Promise<string> {
  try {
    const response = await postJson(
      completionsUrl(config.baseUrl),
      config.apiKey,
      {
        model: config.model,
        temperature: 0,
        max_tokens: 16,
        messages: [{ role: "user", content: "只回复：连接成功" }],
      },
      20000,
    );
    if (response.status === 401 || response.status === 403) throw new Error("API Key 无效");
    if (response.status < 200 || response.status >= 300) throw new Error(`模型报错（${response.status}）`);
    const data = JSON.parse(response.text) as { choices?: Array<{ message?: { content?: string } }> };
    return data.choices?.[0]?.message?.content?.trim() || "连接成功";
  } catch (error) {
    throw new Error(explainLlmError(error));
  }
}

export async function completeLlm(config: LlmConfig, messages: ChatTurn[]): Promise<string> {
  try {
    const response = await postJson(
      completionsUrl(config.baseUrl),
      config.apiKey,
      {
        model: config.model,
        temperature: config.temperature,
        max_tokens: config.maxTokens,
        stream: false,
        messages,
      },
      120000,
    );
    if (response.status === 401 || response.status === 403) throw new Error("API Key 无效");
    if (response.status < 200 || response.status >= 300) throw new Error(`模型报错（${response.status}）`);
    const data = JSON.parse(response.text) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) throw new Error("模型没有返回内容");
    return text;
  } catch (error) {
    throw new Error(explainLlmError(error));
  }
}

export async function streamLlm(config: LlmConfig, messages: ChatTurn[], onDelta: (text: string) => void): Promise<string> {
  const text = await completeLlm(config, messages);
  onDelta(text);
  return text;
}
