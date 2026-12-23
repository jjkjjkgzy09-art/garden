import { isSafeImageRef } from "./images";

export const LIMITS = {
  title: 50,
  tags: 200,
  longText: 20000,
  name: 40,
  short: 80,
  field: 4000,
  message: 20000,
  thought: 4000,
  roomName: 40,
  characters: 40,
  rooms: 40,
  messages: 2000,
  relationships: 400,
  scripts: 20,
};

export function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label}格式无效`);
  return value as Record<string, unknown>;
}

export function asString(value: unknown, label: string, max: number, fallback = ""): string {
  if (value == null) return fallback;
  if (typeof value !== "string") throw new Error(`${label}必须是文字`);
  if (value.length > max) throw new Error(`${label}过长`);
  return value;
}

export function asRequiredString(value: unknown, label: string, max: number): string {
  const text = asString(value, label, max).trim();
  if (!text) throw new Error(`请填写${label}`);
  return text;
}

export function asBoolean(value: unknown, label: string, fallback = false): boolean {
  if (value == null) return fallback;
  if (typeof value !== "boolean") throw new Error(`${label}必须是开关`);
  return value;
}

export function asNumber(value: unknown, label: string, fallback: number, min: number, max: number): number {
  if (value == null) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label}必须是数字`);
  if (value < min || value > max) throw new Error(`${label}超出范围`);
  return value;
}

export function asImage(value: unknown, label: string, fallback = ""): string {
  const text = asString(value, label, 500, fallback).trim();
  if (text && text.length > 4 && !isSafeImageRef(text) && !/^[\p{L}\p{N}]$/u.test(text)) {
    throw new Error(`${label}无效`);
  }
  if (text && !isSafeImageRef(text) && text.length > 4) throw new Error(`${label}无效`);
  return text;
}

export function asIdList(value: unknown, label: string, allowed?: Set<string>): string[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new Error(`${label}必须是名单`);
  if (value.length > LIMITS.characters) throw new Error(`${label}人数过多`);
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) throw new Error(`${label}含有无效角色`);
    if (seen.has(item)) throw new Error(`${label}含有重复角色`);
    if (allowed && !allowed.has(item)) throw new Error(`${label}含有不存在的角色`);
    seen.add(item);
    ids.push(item);
  }
  return ids;
}

export function patchHasBadType(body: Record<string, unknown>, strings: string[], booleans: string[] = [], numbers: string[] = []): string | null {
  for (const key of strings) {
    if (key in body && typeof body[key] !== "string") return `${key} 必须是文字`;
  }
  for (const key of booleans) {
    if (key in body && typeof body[key] !== "boolean") return `${key} 必须是开关`;
  }
  for (const key of numbers) {
    if (key in body && (typeof body[key] !== "number" || !Number.isFinite(body[key] as number))) return `${key} 必须是数字`;
  }
  return null;
}
