import { NextRequest, NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { isValidEan13 } from "@/lib/erp-utils";
import { items } from "@/db/schema";
import type { Item } from "@/lib/types";

export async function POST(request: NextRequest) {
  try {
    const item = await request.json() as Partial<Item>;
    if (!item.name?.trim() || !item.code || !item.barcode) throw new Error("اسم الصنف والكود والباركود حقول مطلوبة");
    if (!isValidEan13(item.barcode)) throw new Error("باركود EAN-13 غير صالح؛ استخدم زر التوليد التلقائي");
    const duplicate = await db.select({ code: items.code }).from(items).where(and(eq(items.barcode, item.barcode), ne(items.code, item.code))).limit(1);
    if (duplicate.length) throw new Error(`الباركود مستخدم بالفعل مع الصنف ${duplicate[0].code}`);
    const values = {
      code: item.code, barcode: item.barcode, name: item.name.trim(), category: item.category || "عام",
      purchasePrice: Number(item.purchasePrice) || 0, retailPrice: Number(item.retailPrice) || 0,
      wholesalePrice: Number(item.wholesalePrice) || 0, halfWholesalePrice: Number(item.halfWholesalePrice) || 0,
      dozenPrice: Number(item.dozenPrice) || 0, piecesPerDozen: Math.max(1, Number(item.piecesPerDozen) || 12), quickItem: Boolean(item.quickItem),
      stock: Number(item.stock) || 0, minStock: Number(item.minStock) || 0, unit: item.unit || "قطعة",
      expiryDate: item.expiryDate || null,
    };
    const [saved] = await db.insert(items).values(values).onConflictDoUpdate({ target: items.code, set: values }).returning();
    return NextResponse.json(saved);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر حفظ الصنف" }, { status: 400 });
  }
}
