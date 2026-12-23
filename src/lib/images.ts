const MEDIA_PREFIX = "/api/media/";

export function isSafeImageRef(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === "") return true;
  if (trimmed.startsWith(MEDIA_PREFIX)) {
    return /^\/api\/media\/[0-9a-f-]{36}$/i.test(trimmed);
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function mediaUrl(id: string): string {
  return `${MEDIA_PREFIX}${id}`;
}

export function decodeImage(bytes: Uint8Array): string | null {
  const mime = sniffImage(bytes);
  if (!mime) return null;
  if (mime === "image/png") {
    if (bytes.length < 24) return null;
    const width = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
    const height = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
    if (width < 1 || height < 1 || width > 8000 || height > 8000) return null;
  }
  if (mime === "image/jpeg") {
    if (bytes.length < 20) return null;
    let foundSof = false;
    for (let i = 2; i < bytes.length - 8; i += 1) {
      if (bytes[i] === 0xff && (bytes[i + 1] === 0xc0 || bytes[i + 1] === 0xc2)) {
        const height = (bytes[i + 5] << 8) | bytes[i + 6];
        const width = (bytes[i + 7] << 8) | bytes[i + 8];
        if (width < 1 || height < 1 || width > 8000 || height > 8000) return null;
        foundSof = true;
        break;
      }
    }
    if (!foundSof) return null;
  }
  if (mime === "image/gif" && bytes.length < 10) return null;
  if (mime === "image/webp" && bytes.length < 16) return null;
  return mime;
}

export function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  return null;
}
