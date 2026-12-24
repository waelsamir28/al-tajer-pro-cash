import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-static";

export async function GET() {
  const html = await readFile(path.join(process.cwd(), "Keygen", "AlTajerPro_Keygen.html"), "utf8");
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Disposition": "inline; filename=AlTajerPro_Keygen.html", "Cache-Control": "no-store" } });
}
