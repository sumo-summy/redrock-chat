import { readUpload } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const mimeByExtension: Record<string, string> = { jpg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp" };

export async function GET(_request: Request, context: { params: Promise<{ name: string }> }) {
  const { name } = await context.params;
  const extension = name.split(".").at(-1)?.toLowerCase() || "";
  if (!mimeByExtension[extension]) return new Response("Not found", { status: 404 });
  try {
    const bytes = await readUpload("avatars", name);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": mimeByExtension[extension], "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
