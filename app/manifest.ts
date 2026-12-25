import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Sổ thu chi cá nhân",
    short_name: "Sổ thu chi",
    description: "Quản lý thu chi, ví, ngân sách và báo cáo tài chính cá nhân",
    lang: "vi",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f7f6",
    theme_color: "#f4f7f6",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
