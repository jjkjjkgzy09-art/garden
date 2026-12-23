"use client";

import { useRef, useState } from "react";
import { isImageAvatar, uploadImage } from "@/lib/client";

type Props = {
  value: string;
  onChange: (value: string) => void;
  shape?: "circle" | "cover";
  fallback?: string;
  color?: string;
  label: string;
};

async function compress(file: File, maxEdge: number, square: boolean): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  if (square) {
    const side = Math.min(width, height);
    canvas.width = Math.min(maxEdge, side);
    canvas.height = canvas.width;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    const sx = (bitmap.width - Math.min(bitmap.width, bitmap.height)) / 2;
    const sy = (bitmap.height - Math.min(bitmap.width, bitmap.height)) / 2;
    const src = Math.min(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, sx, sy, src, src, 0, 0, canvas.width, canvas.height);
  } else {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!blob) return file;
  return new File([blob], "upload.jpg", { type: "image/jpeg" });
}

function CameraIcon() {
  return (
    <svg className="camera" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path
        d="M8.2 7.2 9.4 5.4A1.6 1.6 0 0 1 10.7 4.7h2.6c.5 0 1 .3 1.3.7l1.2 1.8H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9.2a2 2 0 0 1 2-2h2.2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13" r="3.1" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function Portrait({
  value,
  fallback,
  color,
  size = 44,
}: {
  value: string;
  fallback: string;
  color?: string;
  size?: number;
}) {
  if (isImageAvatar(value)) {
    return <img className="portrait" src={value} alt="" style={{ width: size, height: size }} />;
  }
  return (
    <span className="portrait badge" style={{ width: size, height: size, background: color || "#E8E8ED" }}>
      {(value || fallback || "?").slice(0, 1)}
    </span>
  );
}

export function ImageField({ value, onChange, shape = "circle", fallback = "图", color, label }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const prepared = await compress(file, shape === "circle" ? 640 : 1600, shape === "circle");
      const url = await uploadImage(prepared);
      onChange(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "上传失败");
    } finally {
      setBusy(false);
    }
  }

  const uploaded = isImageAvatar(value);

  return (
    <div className="image-field">
      <button type="button" className={`upload-tile ${shape}`} onClick={() => inputRef.current?.click()} disabled={busy} aria-label={label}>
        {uploaded ? (
          shape === "circle" ? (
            <Portrait value={value} fallback={fallback} color={color} size={72} />
          ) : (
            <img src={value} alt="" />
          )
        ) : (
          <CameraIcon />
        )}
      </button>
      <div className="image-field-controls">
        <span className="field-label">{busy ? "上传中…" : label}</span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            void onFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <input
          className="input"
          placeholder="或粘贴图片 URL"
          value={uploaded && !value.startsWith("/api/media/") ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
        {value ? (
          <button type="button" className="text-btn" onClick={() => onChange("")}>
            清除图片
          </button>
        ) : null}
        {error ? <p className="error-text">{error}</p> : null}
      </div>
    </div>
  );
}
