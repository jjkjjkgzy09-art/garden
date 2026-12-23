import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "花园",
    short_name: "花园",
    description: "花园：多角色群像剧本房，支持十五人以上同台调度。",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F7F8",
    theme_color: "#F7F7F8",
    lang: "zh-CN",
  };
}
