import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { sql } from "./db";

const PREFIX = "enc:v1:";
const cache = globalThis as unknown as { gardenEncKey?: Buffer };

function hashKey(raw: string): Buffer {
  return createHash("sha256").update(raw).digest();
}

async function persistedKey(): Promise<string> {
  const existing = await sql<{ value: string }>("select value from app_secrets where name = $1", [
    "settings_encryption_key",
  ]);
  if (existing[0]?.value) return existing[0].value;
  const created = randomBytes(32).toString("hex");
  await sql(
    `insert into app_secrets (name, value) values ($1, $2)
     on conflict (name) do nothing`,
    ["settings_encryption_key", created],
  );
  const rows = await sql<{ value: string }>("select value from app_secrets where name = $1", [
    "settings_encryption_key",
  ]);
  if (!rows[0]?.value) throw new Error("无法准备加密密钥");
  return rows[0].value;
}

async function keyBytes(): Promise<Buffer> {
  if (cache.gardenEncKey) return cache.gardenEncKey;
  const raw = process.env.SETTINGS_ENCRYPTION_KEY?.trim() ?? "";
  if (raw) {
    cache.gardenEncKey = hashKey(raw);
    return cache.gardenEncKey;
  }
  if (process.env.NODE_ENV === "production") {
    cache.gardenEncKey = hashKey(await persistedKey());
    return cache.gardenEncKey;
  }
  cache.gardenEncKey = hashKey("garden-dev-only-not-for-production");
  return cache.gardenEncKey;
}

export async function encryptSecret(plain: string): Promise<string> {
  if (!plain) return "";
  if (plain.startsWith(PREFIX)) return plain;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await keyBytes(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export async function decryptSecret(stored: string): Promise<string> {
  if (!stored) return "";
  if (!stored.startsWith(PREFIX)) return stored;
  const parts = stored.slice(PREFIX.length).split(".");
  if (parts.length !== 3) throw new Error("API Key 无法解密");
  const [ivText, tagText, dataText] = parts;
  const decipher = createDecipheriv("aes-256-gcm", await keyBytes(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataText, "base64url")), decipher.final()]).toString("utf8");
}

export function maskSecret(plain: string): string {
  if (!plain) return "";
  return `••••${plain.slice(-4)}`;
}
