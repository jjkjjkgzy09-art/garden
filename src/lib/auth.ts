import { requireIdentity } from "../../cursor/identity.js";

export type Viewer = {
  sub: string;
  stage: string;
  name: string;
  kind: string;
};

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const stage = identity.stage === "preview" ? "preview" : "production";
  return {
    sub: `${identity.sub}::${stage}`,
    stage,
    name: identity.name || "",
    kind: identity.kind,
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
