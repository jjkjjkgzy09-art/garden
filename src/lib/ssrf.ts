import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

export function isPrivateIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === "::1" || normalized === "0.0.0.0" || normalized === "::") return true;
  if (normalized.startsWith("fe80:") || normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice(7);
    if (isIP(mapped) === 4) return isPrivateIp(mapped);
    return true;
  }
  if (isIP(normalized) !== 4) return isIP(normalized) === 6 ? false : true;
  const n = ipv4ToInt(normalized);
  const ranges: Array<[number, number]> = [
    [ipv4ToInt("0.0.0.0"), ipv4ToInt("0.255.255.255")],
    [ipv4ToInt("10.0.0.0"), ipv4ToInt("10.255.255.255")],
    [ipv4ToInt("127.0.0.0"), ipv4ToInt("127.255.255.255")],
    [ipv4ToInt("169.254.0.0"), ipv4ToInt("169.254.255.255")],
    [ipv4ToInt("172.16.0.0"), ipv4ToInt("172.31.255.255")],
    [ipv4ToInt("192.168.0.0"), ipv4ToInt("192.168.255.255")],
    [ipv4ToInt("100.64.0.0"), ipv4ToInt("100.127.255.255")],
  ];
  return ranges.some(([start, end]) => n >= start && n <= end);
}

export async function resolvePublicHost(raw: string): Promise<{ url: URL; address: string }> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("接口地址无效");
  }
  if (url.protocol !== "https:") throw new Error("接口地址必须使用 https");
  if (url.username || url.password) throw new Error("接口地址不能包含账号信息");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("接口地址不可指向本机");
  }
  if (isIP(host)) {
    if (isPrivateIp(host)) throw new Error("接口地址不可指向内网");
    return { url, address: host };
  }
  const records = await lookup(host, { all: true });
  if (records.length === 0) throw new Error("接口地址无法解析");
  for (const record of records) {
    if (isPrivateIp(record.address)) throw new Error("接口地址不可指向内网");
  }
  return { url, address: records[0].address };
}

export async function assertSafeHttpsUrl(raw: string): Promise<URL> {
  return (await resolvePublicHost(raw)).url;
}
