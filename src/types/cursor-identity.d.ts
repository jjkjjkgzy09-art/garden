declare module "*/cursor/identity.js" {
  export function requireIdentity(request: Request): Promise<
    | Response
    | {
        verified: true;
        sub: string;
        name: string;
        kind: string;
        stage?: string;
      }
  >;
  export function getIdentity(request: Request): Promise<unknown>;
}
