import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, activityLog, deletedInvoices, attachments, installmentContracts, installments, invoiceCharges, invoiceLines, invoices, items, parties, stockMovements, vouchers } from "@/db/schema";
import type { AppState } from "@/lib/types";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { product?: string; state?: AppState };
    if (body.product !== "AL-TAJER PRO" || !body.state || !Array.isArray(body.state.items) || !Array.isArray(body.state.invoices)) throw new Error("الملف ليس نسخة احتياطية صالحة من التاجر برو");
    const state = body.state;
    await db.transaction(async (tx) => {
      await tx.delete(activityLog); await tx.delete(deletedInvoices); await tx.delete(attachments); await tx.delete(installments); await tx.delete(installmentContracts);
      await tx.delete(invoiceCharges); await tx.delete(invoiceLines); await tx.delete(stockMovements);
      await tx.delete(vouchers); await tx.delete(invoices); await tx.delete(parties); await tx.delete(items); await tx.delete(appSettings);
      if (state.items.length) await tx.insert(items).values(state.items.map((item) => ({ ...item, dozenPrice: item.dozenPrice ?? item.retailPrice * (item.piecesPerDozen ?? 12) * .92, piecesPerDozen: item.piecesPerDozen ?? 12, quickItem: Boolean(item.quickItem) })));
      if (state.parties.length) await tx.insert(parties).values(state.parties.map((party) => ({ ...party })));
      if (state.invoices.length) await tx.insert(invoices).values(state.invoices.map(({ lines: _lines, charges: _charges, createdAt: _createdAt, ...invoice }) => ({ ...invoice })));
      const lineRows = state.invoices.flatMap((invoice) => invoice.lines.map(({ id: _id, ...line }) => ({ ...line, invoiceId: invoice.id })));
      const chargeRows = state.invoices.flatMap((invoice) => invoice.charges.map(({ id: _id, ...charge }) => ({ ...charge, invoiceId: invoice.id })));
      if (lineRows.length) await tx.insert(invoiceLines).values(lineRows);
      if (chargeRows.length) await tx.insert(invoiceCharges).values(chargeRows);
      if (state.contracts.length) await tx.insert(installmentContracts).values(state.contracts.map(({ installments: _installments, invoiceNumber: _invoiceNumber, ...contract }) => ({ ...contract })));
      if (state.contracts.some((contract) => contract.installments.length)) await tx.insert(installments).values(state.contracts.flatMap((contract) => contract.installments.map((row) => ({ ...row }))));
      if (state.vouchers.length) await tx.insert(vouchers).values(state.vouchers.map((voucher) => ({ ...voucher })));
      if (state.movements.length) await tx.insert(stockMovements).values(state.movements.map((movement) => ({ ...movement })));
      if (state.attachments.length) await tx.insert(attachments).values(state.attachments.map((attachment) => ({ ...attachment })));
      if (state.activities?.length) await tx.insert(activityLog).values(state.activities.map(({ createdAt: _createdAt, ...row }) => ({ ...row })));
      if (state.deletions?.length) await tx.insert(deletedInvoices).values(state.deletions.map(({ deletedAt: _deletedAt, ...row }) => ({ ...row })));
      const settings = Object.entries(state.settings ?? {});
      if (settings.length) await tx.insert(appSettings).values(settings.map(([key, value]) => ({ key, value })));
      for (const table of ["items", "parties", "invoices", "invoice_lines", "invoice_charges", "installment_contracts", "installments", "vouchers", "stock_movements", "attachments", "activity_log", "deleted_invoices"]) {
        await tx.execute(sql.raw(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), (SELECT COUNT(*) > 0 FROM ${table}))`));
      }
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "فشلت استعادة النسخة" }, { status: 400 });
  }
}
