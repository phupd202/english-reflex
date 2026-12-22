import type { MetadataRoute } from "next";

/**
 * iPhone dùng apple-touch-icon (/apple-icon, PNG 180px — iOS bắt buộc PNG).
 * Các trình duyệt khác dùng icon SVG (1 file, mọi kích thước).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "English Reflex",
    short_name: "Reflex",
    description: "Lướt để lấy lại phản xạ tiếng Anh",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f3ee",
    theme_color: "#f6f3ee",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
