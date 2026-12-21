import { ImageResponse } from "next/og";
import { Logo } from "@/components/Logo";

/** /icons/192, /icons/512 và /icons/512m (maskable, có vùng an toàn) */
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size: raw } = await params;
  const maskable = raw.endsWith("m");
  const n = Number(raw.replace(/m$/, ""));
  const size = [180, 192, 512].includes(n) ? n : 192;
  return new ImageResponse(<Logo size={size} padded={maskable} />, {
    width: size,
    height: size,
    headers: { "Cache-Control": "public, max-age=604800, immutable" },
  });
}
