import { PWA_ICONS } from "@/lib/pwa-icons";

// Prerendered at build time, so the icons ship inside .next (the Docker image has no public/).
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(PWA_ICONS).map((file) => ({ file }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const data = PWA_ICONS[(await params).file];
  return new Response(Buffer.from(data, "base64"), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
  });
}
