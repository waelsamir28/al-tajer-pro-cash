import { getState } from "@/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await getState();
    return Response.json({ ok: true, database: "postgresql", items: state.items.length, invoices: state.invoices.length, contracts: state.contracts.length, version: "1.0.0" });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
