import type { Metadata, Viewport } from "next";
import { Noto_Sans_SC } from "next/font/google";
import "./globals.css";

const sans = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F7F7F8",
};

export const metadata: Metadata = {
  title: "花园",
  applicationName: "花园",
  description: "花园：多角色群像剧本房，支持十五人以上同台调度。",
  appleWebApp: {
    title: "花园",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body className={sans.className}>{children}</body>
    </html>
  );
}
