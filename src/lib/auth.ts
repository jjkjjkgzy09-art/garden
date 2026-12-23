import { getIdentity } from "../../cursor/identity.js";

export type Viewer = {
  sub: string;
  stage: string;
  name: string;
  kind: string;
};

function unauthorized(): Response {
  return Response.json(
    { error: "未登录" },
    { status: 401, headers: { "cache-control": "private, no-store" } },
  );
}

function allowDevMock(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.ALLOW_DEV_MOCK_VIEWER === "1";
}

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  const identity = await getIdentity(request);
  if (!identity.verified) return unauthorized();
  if (identity.simulated && !allowDevMock()) return unauthorized();
  if (identity.kind !== "person") return unauthorized();
  if (typeof identity.sub !== "string" || identity.sub === "") return unauthorized();
  const stage = identity.stage === "preview" ? "preview" : "production";
  return {
    sub: `${identity.sub}::${stage}`,
    stage,
    name: identity.name || "",
    kind: "person",
  };
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function bad(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export function humanError(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : "";
  if (!message) return fallback;
  if (/relation|column|syntax|duplicate key|violates|ECONN|fetch failed/i.test(message)) return fallback;
  return message;
}
