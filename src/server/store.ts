import "server-only";

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  activityLog,
  deletedInvoices,
  attachments,
  installmentContracts,
  installments,
  invoiceCharges,
  invoiceLines,
  invoices,
  items,
  parties,
  stockMovements,
  vouchers,
} from "@/db/schema";
import { seedItems, seedParties } from "@/lib/seed-data";
import type { AppState, InstallmentPlanInput, InvoicePayload } from "@/lib/types";

const isoDay = (offset = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
};

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function planRows(contractId: number, invoiceTotal: number, plan: InstallmentPlanInput) {
  const principal = Math.max(0, invoiceTotal - plan.downPayment);
  const totalWithMarkup = principal * (1 + plan.interestRate / 100);
  const regular = money(totalWithMarkup / plan.months);
  return Array.from({ length: plan.months }, (_, index) => {
    const due = new Date(`${plan.firstDueDate}T12:00:00`);
    due.setMonth(due.getMonth() + index);
    return {
      contractId,
      number: index + 1,
      dueDate: due.toISOString().slice(0, 10),
      amount: index === plan.months - 1 ? money(totalWithMarkup - regular * (plan.months - 1)) : regular,
      paidAmount: 0,
      paidAt: null as string | null,
    };
  });
}

export async function ensureSeed() {
  const existing = await db.select({ id: items.id }).from(items).limit(1);
  await db.insert(items).values(seedItems.map((item) => ({ ...item }))).onConflictDoNothing();
  await db.update(items).set({ dozenPrice: sql`ROUND((${items.retailPrice} * ${items.piecesPerDozen} * 0.92)::numeric, 2)` }).where(sql`${items.dozenPrice} <= 0`);
  if (existing.length) return;

  await db.transaction(async (tx) => {
    await tx.insert(parties).values(seedParties.map((party) => ({ ...party })));
    const dbItems = await tx.select().from(items);
    const dbParties = await tx.select().from(parties);
    const byCode = new Map(dbItems.map((item) => [item.code, item]));
    const customer = dbParties.find((party) => party.code === "CUS-003")!;
    const cashCustomer = dbParties.find((party) => party.code === "CUS-001")!;
    const supplier = dbParties.find((party) => party.code === "SUP-001")!;

    const seedInvoices = [
      { number: "S-2026-001241", kind: "sale", party: customer, method: "cash", offset: 0, lines: [{ code: "SCH-001", qty: 3, price: 18 }, { code: "SCH-004", qty: 4, price: 34 }] },
      { number: "S-2026-001242", kind: "sale", party: cashCustomer, method: "transfer", offset: 0, lines: [{ code: "SCH-006", qty: 12, price: 7 }, { code: "OFF-009", qty: 2, price: 25 }] },
      { number: "S-2026-001243", kind: "sale", party: customer, method: "credit", offset: -1, lines: [{ code: "OFF-001", qty: 2, price: 225 }, { code: "OFF-007", qty: 8, price: 20 }] },
      { number: "P-2026-000386", kind: "purchase", party: supplier, method: "credit", offset: -2, lines: [{ code: "SCH-017", qty: 12, price: 310 }, { code: "TOY-004", qty: 12, price: 135 }] },
      { number: "S-2026-001244", kind: "sale", party: customer, method: "installment", offset: -12, lines: [{ code: "TOY-003", qty: 2, price: 162 }, { code: "TOY-002", qty: 3, price: 130.5 }] },
    ] as const;

    for (const seed of seedInvoices) {
      const lines = seed.lines.map((line) => {
        const item = byCode.get(line.code)!;
        return { item, qty: line.qty, price: line.price, gross: line.qty * line.price };
      });
      const subtotal = money(lines.reduce((sum, line) => sum + line.gross, 0));
      const paid = seed.method === "cash" || seed.method === "transfer" ? subtotal : seed.method === "installment" ? money(subtotal * 0.2) : 0;
      const [invoice] = await tx.insert(invoices).values({
        number: seed.number,
        kind: seed.kind,
        partyId: seed.party.id,
        partyName: seed.party.name,
        priceTier: seed.method === "installment" ? "wholesale" : "retail",
        paymentMethod: seed.method,
        status: "posted",
        subtotal,
        grandTotal: subtotal,
        paid,
        salesperson: "أحمد محمد",
        invoiceDate: isoDay(seed.offset),
        notes: seed.method === "installment" ? "تعاقد تقسيط محل مع ضامن" : "",
      }).returning();
      await tx.insert(invoiceLines).values(lines.map(({ item, qty, price, gross }) => ({
        invoiceId: invoice.id,
        itemId: item.id,
        itemName: item.name,
        barcode: item.barcode,
        qty,
        unit: item.unit,
        unitPrice: price,
        net: gross,
        cost: item.purchasePrice,
      })));
      if (seed.method === "installment") {
        const plan: InstallmentPlanInput = {
          downPayment: paid,
          interestRate: 12,
          months: 6,
          firstDueDate: isoDay(-5),
          guarantorName: "محمود حسن علي",
          guarantorNationalId: "29001011234567",
          guarantorPhone: "01011223344",
        };
        const [contract] = await tx.insert(installmentContracts).values({
          invoiceId: invoice.id,
          customerName: customer.name,
          ...plan,
          total: subtotal,
        }).returning();
        const rows = planRows(contract.id, subtotal, plan);
        rows[0].paidAmount = rows[0].amount;
        rows[0].paidAt = isoDay(-4);
        await tx.insert(installments).values(rows);
      }
    }
    await tx.insert(vouchers).values([
      { number: "RV-2026-000781", type: "receipt", partyName: customer.name, amount: 750, account: "131-الصندوق", notes: "تحصيل من رصيد آجل", voucherDate: isoDay(0) },
      { number: "EX-2026-000219", type: "expense", partyName: "مصروفات تشغيل", amount: 240, account: "511-مصروفات المحل", notes: "نقل بضاعة ومصروفات عمال", voucherDate: isoDay(0) },
      { number: "PV-2026-000164", type: "payment", partyName: supplier.name, amount: 3000, account: "131-الصندوق", notes: "دفعة من حساب المورد", voucherDate: isoDay(-1) },
    ]);
    await tx.insert(appSettings).values([
      { key: "storeName", value: "مؤسسة التاجر للتوريدات التجارية" },
      { key: "licenseStatus", value: "trial" },
      { key: "fiscalYear", value: "2026" },
    ]).onConflictDoNothing();
  });
}

export async function getState(): Promise<AppState> {
  await ensureSeed();
  const [itemRows, partyRows, invoiceRows, lineRows, chargeRows, contractRows, installmentRows, voucherRows, movementRows, attachmentRows, settingRows, activityRows, deletionRows] = await Promise.all([
    db.select().from(items).orderBy(asc(items.code)),
    db.select().from(parties).orderBy(asc(parties.code)),
    db.select().from(invoices).orderBy(desc(invoices.id)),
    db.select().from(invoiceLines).orderBy(asc(invoiceLines.id)),
    db.select().from(invoiceCharges).orderBy(asc(invoiceCharges.id)),
    db.select().from(installmentContracts).orderBy(desc(installmentContracts.id)),
    db.select().from(installments).orderBy(asc(installments.number)),
    db.select().from(vouchers).orderBy(desc(vouchers.id)),
    db.select().from(stockMovements).orderBy(desc(stockMovements.id)),
    db.select().from(attachments).orderBy(desc(attachments.id)),
    db.select().from(appSettings),
    db.select().from(activityLog).orderBy(desc(activityLog.id)).limit(200),
    db.select().from(deletedInvoices).orderBy(desc(deletedInvoices.id)).limit(100),
  ]);
  return {
    items: itemRows,
    parties: partyRows.map((party) => ({ ...party, type: party.type as "customer" | "supplier" })),
    invoices: invoiceRows.map((invoice) => ({
      ...invoice,
      kind: invoice.kind as "sale" | "purchase" | "sale_return",
      priceTier: invoice.priceTier as AppState["invoices"][number]["priceTier"],
      paymentMethod: invoice.paymentMethod as AppState["invoices"][number]["paymentMethod"],
      status: invoice.status as AppState["invoices"][number]["status"],
      createdAt: invoice.createdAt.toISOString(),
      lines: lineRows.filter((line) => line.invoiceId === invoice.id),
      charges: chargeRows.filter((charge) => charge.invoiceId === invoice.id),
    })),
    contracts: contractRows.map((contract) => ({
      ...contract,
      invoiceNumber: invoiceRows.find((invoice) => invoice.id === contract.invoiceId)?.number,
      installments: installmentRows.filter((row) => row.contractId === contract.id),
    })),
    vouchers: voucherRows.map((voucher) => ({ ...voucher, type: voucher.type as AppState["vouchers"][number]["type"] })),
    movements: movementRows.map((movement) => ({ ...movement, type: movement.type as AppState["movements"][number]["type"] })),
    attachments: attachmentRows,
    settings: Object.fromEntries(settingRows.map((setting) => [setting.key, setting.value])),
    activities: activityRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    deletions: deletionRows.map((row) => ({ ...row, deletedAt: row.deletedAt.toISOString() })),
  };
}

export async function saveInvoice(payload: InvoicePayload) {
  if (!payload.lines.some((line) => line.itemId && line.qty > 0)) throw new Error("أضف صنفاً واحداً على الأقل بكمية صحيحة");
  if (payload.paymentMethod === "installment" && !payload.plan) throw new Error("بيانات جدول التقسيط مطلوبة");
  if (payload.plan && (payload.plan.months < 1 || payload.plan.months > 60)) throw new Error("عدد الأقساط يجب أن يكون بين 1 و60");

  return db.transaction(async (tx) => {
    const cleanLines = payload.lines.filter((line) => line.itemId && line.itemName && line.qty > 0).map((line) => {
      const gross = line.qty * line.unitPrice;
      const discount = Math.min(gross, Math.max(0, line.discountValue));
      return { ...line, discountValue: money(discount), net: money(gross - discount), cost: line.cost || 0 };
    });
    const subtotal = money(cleanLines.reduce((sum, line) => sum + line.qty * line.unitPrice, 0));
    const lineDiscounts = money(cleanLines.reduce((sum, line) => sum + line.discountValue, 0));
    const charges = payload.charges.filter((charge) => charge.account).map((charge) => ({
      ...charge,
      addition: money(charge.addition),
      deduction: money(charge.deduction),
    }));
    const additions = money(charges.reduce((sum, charge) => sum + charge.addition + subtotal * charge.additionPercent / 100, 0));
    const deductions = money(charges.reduce((sum, charge) => sum + charge.deduction + subtotal * charge.deductionPercent / 100, 0));
    const grandTotal = money(Math.max(0, subtotal - lineDiscounts + additions - deductions));
    const previous = payload.id ? (await tx.select().from(invoices).where(eq(invoices.id, payload.id)).limit(1))[0] : undefined;
    const previousLines = previous ? await tx.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, previous.id)) : [];

    const stockDelta = new Map<number, number>();
    const applyDelta = (itemId: number | null, qty: number, factor: number, kind: string, direction: 1 | -1) => {
      if (!itemId) return;
      const saleEffect = kind === "sale" ? -1 : 1;
      stockDelta.set(itemId, (stockDelta.get(itemId) ?? 0) + direction * saleEffect * qty * factor);
    };
    if (previous?.status === "posted") previousLines.forEach((line) => applyDelta(line.itemId, line.qty, line.unitFactor, previous.kind, -1));
    if (payload.status === "posted") cleanLines.forEach((line) => applyDelta(line.itemId, line.qty, line.unitFactor, payload.kind, 1));

    for (const [itemId, delta] of stockDelta) {
      if (Math.abs(delta) < 0.000001) continue;
      const [item] = await tx.select().from(items).where(eq(items.id, itemId)).for("update");
      if (!item) throw new Error("أحد الأصناف لم يعد موجوداً");
      if (item.stock + delta < -0.000001) throw new Error(`الرصيد لا يسمح بالصرف: ${item.name} — المتاح ${item.stock}`);
      await tx.update(items).set({ stock: money(item.stock + delta) }).where(eq(items.id, itemId));
    }

    const paid = payload.status !== "posted" ? 0 : payload.paymentMethod === "installment" ? money(payload.plan?.downPayment ?? 0) : ["cash", "transfer", "wallet", "card", "bank", "check"].includes(payload.paymentMethod) ? (payload.paid > 0 ? money(payload.paid) : grandTotal) : money(payload.paid);
    const values = {
      number: payload.number, kind: payload.kind, partyId: payload.partyId, partyName: payload.partyName || "عميل نقدي",
      priceTier: payload.priceTier, paymentMethod: payload.paymentMethod, status: payload.status,
      subtotal, lineDiscounts, additions, deductions, grandTotal, paid, notes: payload.notes,
      salesperson: payload.salesperson, cashAccount: payload.cashAccount, warehouse: payload.warehouse, invoiceDate: payload.invoiceDate,
    };
    let invoiceId: number;
    if (previous) {
      await tx.update(invoices).set(values).where(eq(invoices.id, previous.id));
      invoiceId = previous.id;
      await tx.delete(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId));
      await tx.delete(invoiceCharges).where(eq(invoiceCharges.invoiceId, invoiceId));
      await tx.delete(attachments).where(eq(attachments.invoiceId, invoiceId));
    } else {
      const [created] = await tx.insert(invoices).values(values).returning();
      invoiceId = created.id;
    }
    await tx.insert(invoiceLines).values(cleanLines.map((line) => ({
      invoiceId, itemId: line.itemId, itemName: line.itemName, barcode: line.barcode, qty: line.qty,
      unit: line.unit, unitFactor: line.unitFactor, unitPrice: line.unitPrice,
      discountPercent: line.discountPercent, discountValue: line.discountValue, net: line.net, cost: line.cost,
    })));
    if (charges.length) await tx.insert(invoiceCharges).values(charges.map((charge) => ({ ...charge, invoiceId })));
    if (payload.attachments?.length) await tx.insert(attachments).values(payload.attachments.slice(0, 5).map((file) => ({ invoiceId, name: file.name.slice(0, 160), dataUrl: file.dataUrl })));

    if (payload.paymentMethod === "installment" && payload.status === "posted" && payload.plan) {
      const oldContract = await tx.select().from(installmentContracts).where(eq(installmentContracts.invoiceId, invoiceId)).limit(1);
      if (oldContract.length) {
        const paidRows = await tx.select().from(installments).where(eq(installments.contractId, oldContract[0].id));
        if (paidRows.some((row) => row.paidAmount > 0)) throw new Error("لا يمكن إعادة بناء جدول تقسيط عليه تحصيلات؛ أنشئ تسوية بدلاً من تعديل العقد");
        await tx.delete(installments).where(eq(installments.contractId, oldContract[0].id));
      }
      await tx.delete(installmentContracts).where(eq(installmentContracts.invoiceId, invoiceId));
      const [contract] = await tx.insert(installmentContracts).values({
        invoiceId, customerName: payload.partyName, ...payload.plan, total: grandTotal,
      }).returning();
      await tx.insert(installments).values(planRows(contract.id, grandTotal, payload.plan));
    }
    await tx.insert(activityLog).values({ action: previous ? "تعديل فاتورة" : payload.status === "held" ? "حفظ مسودة" : "حفظ فاتورة", entity: "invoice", reference: payload.number, details: `${payload.kind} — ${grandTotal} ج.م — ${payload.partyName}`, actor: payload.salesperson });
    return { id: invoiceId, grandTotal };
  });
}

export async function deleteInvoice(id: number, reason: string) {
  if (reason.trim().length < 3) throw new Error("سبب الحذف مطلوب ويجب ألا يقل عن 3 أحرف");
  return db.transaction(async (tx) => {
    const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, id));
    if (!invoice) throw new Error("الفاتورة غير موجودة");
    const lines = await tx.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, id));
    if (invoice.status === "posted") {
      for (const line of lines) {
        if (!line.itemId) continue;
        const delta = (invoice.kind === "sale" ? 1 : -1) * line.qty * line.unitFactor;
        await tx.update(items).set({ stock: sql`${items.stock} + ${delta}` }).where(eq(items.id, line.itemId));
      }
    }
    const contracts = await tx.select().from(installmentContracts).where(eq(installmentContracts.invoiceId, id));
    if (contracts.length) {
      const paidInstallments = await tx.select().from(installments).where(inArray(installments.contractId, contracts.map((contract) => contract.id)));
      if (paidInstallments.some((row) => row.paidAmount > 0)) throw new Error("لا يمكن حذف فاتورة تقسيط عليها تحصيلات؛ راجع سندات القبض أولاً");
      await tx.delete(installments).where(inArray(installments.contractId, contracts.map((contract) => contract.id)));
    }
    await tx.delete(installmentContracts).where(eq(installmentContracts.invoiceId, id));
    await Promise.all([
      tx.delete(invoiceLines).where(eq(invoiceLines.invoiceId, id)),
      tx.delete(invoiceCharges).where(eq(invoiceCharges.invoiceId, id)),
      tx.delete(attachments).where(eq(attachments.invoiceId, id)),
    ]);
    const snapshot = { ...invoice, lines, charges: await tx.select().from(invoiceCharges).where(eq(invoiceCharges.invoiceId, id)) };
    await tx.insert(deletedInvoices).values({ invoiceId: id, number: invoice.number, reason: reason.trim(), payloadJson: JSON.stringify(snapshot), deletedBy: "أحمد محمد" });
    await tx.insert(activityLog).values({ action: "حذف آمن", entity: "invoice", reference: invoice.number, details: reason.trim(), actor: "أحمد محمد" });
    await tx.delete(invoices).where(eq(invoices.id, id));
  });
}

export async function payInstallment(id: number, amount: number) {
  if (!(amount > 0)) throw new Error("أدخل مبلغ تحصيل صحيحاً");
  return db.transaction(async (tx) => {
    const [installment] = await tx.select().from(installments).where(eq(installments.id, id)).for("update");
    if (!installment) throw new Error("القسط غير موجود");
    const remaining = money(installment.amount - installment.paidAmount);
    if (remaining <= 0) throw new Error("هذا القسط مسدد بالكامل");
    const paid = Math.min(remaining, amount);
    await tx.update(installments).set({ paidAmount: money(installment.paidAmount + paid), paidAt: isoDay() }).where(eq(installments.id, id));
    const [contract] = await tx.select().from(installmentContracts).where(eq(installmentContracts.id, installment.contractId));
    const serial = Date.now().toString().slice(-7);
    await tx.insert(vouchers).values({ number: `RV-${serial}`, type: "receipt", partyName: contract.customerName, amount: paid, account: "131-الصندوق", notes: `إيصال سداد القسط ${installment.number} من عقد ${contract.id}`, voucherDate: isoDay() });
    return { paid, remaining: money(remaining - paid), receiptNumber: `RV-${serial}` };
  });
}

export async function adjustStock(itemId: number, type: "stocktake" | "damaged", qty: number, reason: string) {
  if (!(qty >= 0)) throw new Error("الكمية غير صحيحة");
  return db.transaction(async (tx) => {
    const [item] = await tx.select().from(items).where(eq(items.id, itemId)).for("update");
    if (!item) throw new Error("الصنف غير موجود");
    const nextStock = type === "stocktake" ? qty : item.stock - qty;
    if (nextStock < 0) throw new Error("كمية التوالف أكبر من الرصيد المتاح");
    await tx.update(items).set({ stock: nextStock, damaged: type === "damaged" ? item.damaged + qty : item.damaged }).where(eq(items.id, itemId));
    await tx.insert(stockMovements).values({ itemId, type, qty, reason, movementDate: isoDay() });
  });
}
