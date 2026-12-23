import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function isPrivateIp(ip: string): boolean {
  if (ip === "::1" || ip === "0.0.0.0") return true;
  if (ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("::ffff:")) {
    const mapped = ip.startsWith("::ffff:") ? ip.slice(7) : "";
    if (mapped && isIP(mapped) === 4) return isPrivateIp(mapped);
    if (!mapped) return true;
  }
  if (isIP(ip) !== 4) return false;
  const n = ipv4ToInt(ip);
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

export async function assertSafeHttpsUrl(raw: string): Promise<URL> {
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
    return url;
  }
  const records = await lookup(host, { all: true });
  if (records.length === 0) throw new Error("接口地址无法解析");
  for (const record of records) {
    if (isPrivateIp(record.address)) throw new Error("接口地址不可指向内网");
  }
  return url;
}
