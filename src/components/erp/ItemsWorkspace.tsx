"use client";

import { useEffect, useMemo, useState } from "react";
import { Archive, Barcode, Boxes, Check, ClipboardCheck, Edit3, PackagePlus, Printer, Search, ShieldAlert, Trash2 } from "lucide-react";
import { BarcodeLabel, BarcodeSvg, ClassicButton, EmptyState, Field, Modal, PrintPreview } from "./Ui";
import { fmt, generateEan13, isValidEan13, num } from "@/lib/erp-utils";
import type { AppState, Item } from "@/lib/types";
import { STORE } from "@/lib/seed-data";

interface Props { state: AppState; onRefresh: () => Promise<void>; notify: (message: string, type?: "success" | "error" | "info") => void; labelOnly?: boolean; initialItemId?: number }

type ItemDraft = Omit<Item, "id" | "damaged"> & { id?: number };
const blankItem = (count: number): ItemDraft => ({ code: `ITM-${String(count + 1).padStart(4, "0")}`, barcode: "", name: "", category: "الأدوات المدرسية", purchasePrice: 0, retailPrice: 0, wholesalePrice: 0, halfWholesalePrice: 0, dozenPrice: 0, piecesPerDozen: 12, quickItem: false, stock: 0, minStock: 5, unit: "قطعة", expiryDate: null });

export default function ItemsWorkspace({ state, onRefresh, notify, labelOnly = false, initialItemId }: Props) {
  const [view, setView] = useState<"list" | "card" | "stocktake" | "damaged">(labelOnly ? "list" : "list");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("الكل");
  const [selected, setSelected] = useState<Item | null>(state.items[0] ?? null);
  const [draft, setDraft] = useState<ItemDraft>(blankItem(state.items.length));
  const [labelItem, setLabelItem] = useState<Item | null>(null);
  const [labelCount, setLabelCount] = useState(6);
  const [labelSize, setLabelSize] = useState<"38x25" | "50x25">("38x25");
  const [labelPriceTier, setLabelPriceTier] = useState<"retail" | "wholesale">("retail");
  const [busy, setBusy] = useState(false);
  const [stockQty, setStockQty] = useState(0);
  const [stockReason, setStockReason] = useState("جرد دوري للمخزن الرئيسي");
  const categories = ["الكل", ...new Set(state.items.map((item) => item.category))];
  const filtered = useMemo(() => state.items.filter((item) => (category === "الكل" || item.category === category) && `${item.name} ${item.code} ${item.barcode}`.toLowerCase().includes(query.toLowerCase())), [category, query, state.items]);

  const freshItem = () => ({ ...blankItem(state.items.length), barcode: generateEan13(state.items.map((item) => item.barcode)) });
  useEffect(() => {
    if (!initialItemId) return;
    const item = state.items.find((row) => row.id === initialItemId);
    if (item) { setDraft({ ...item }); setSelected(item); setView("card"); }
  }, [initialItemId, state.items]);
  useEffect(() => {
    if (view === "card" && !draft.barcode) setDraft((current) => ({ ...current, barcode: generateEan13(state.items.map((item) => item.barcode)) }));
  }, [view]);
  useEffect(() => {
    if (view === "card" && draft.dozenPrice === 0 && draft.retailPrice > 0) setDraft((current) => ({ ...current, dozenPrice: Math.round(current.retailPrice * current.piecesPerDozen * .92 * 100) / 100 }));
  }, [draft.retailPrice, draft.piecesPerDozen, draft.dozenPrice, view]);

  const saveItem = async () => {
    if (!draft.barcode) { notify("ولّد الباركود أو أدخل باركود المصنع أولاً", "error"); return; }
    if (!isValidEan13(draft.barcode)) { notify("الباركود يجب أن يكون EAN-13 صحيحاً بخانة تحقق سليمة", "error"); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/items", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error);
      await onRefresh(); notify(`تم حفظ بطاقة الصنف ${draft.name}`, "success"); setView("list");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر الحفظ", "error"); }
    finally { setBusy(false); }
  };

  const adjust = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const response = await fetch("/api/stock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemId: selected.id, type: view, qty: stockQty, reason: stockReason }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error);
      await onRefresh(); notify(view === "stocktake" ? "تم اعتماد رصيد الجرد وتسجيل الحركة" : "تم صرف التوالف وتحديث الرصيد", "success"); setStockQty(0);
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر تنفيذ الحركة", "error"); }
    finally { setBusy(false); }
  };

  const openLabels = (item: Item) => { setLabelItem(item); setLabelCount(6); };
  const update = <K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  return <div className="module-page items-page">
    <div className="module-heading"><div><span className="module-icon"><Boxes size={20} /></span><div><h2>{labelOnly ? "مولد وطباعة الباركود" : "الأصناف والمخازن"}</h2><p>{labelOnly ? "ملصقات EAN-13 قابلة للمسح بمقاسات حرارية قياسية" : "تعريف الأصناف والأسعار والأرصدة وحدود الطلب والصلاحية"}</p></div></div><div className="heading-metrics"><span>إجمالي الأصناف <b>{state.items.length}</b></span><span className="warning">نواقص <b>{state.items.filter((item) => item.stock <= item.minStock).length}</b></span></div></div>
    {!labelOnly && <div className="sub-tabs"><button className={view === "list" ? "active" : ""} onClick={() => setView("list")}><Archive size={14} /> دليل الأصناف</button><button className={view === "card" ? "active" : ""} onClick={() => { setDraft(freshItem()); setView("card"); }}><PackagePlus size={14} /> بطاقة صنف</button><button className={view === "stocktake" ? "active" : ""} onClick={() => setView("stocktake")}><ClipboardCheck size={14} /> جرد المخزن</button><button className={view === "damaged" ? "active" : ""} onClick={() => setView("damaged")}><ShieldAlert size={14} /> التوالف</button></div>}

    {(view === "list" || labelOnly) && <>
      <div className="list-toolbar"><div className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="بحث بالاسم أو الكود أو الباركود..." /></div><select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((row) => <option key={row}>{row}</option>)}</select>{!labelOnly && <ClassicButton variant="primary" onClick={() => { setDraft(freshItem()); setView("card"); }}><PackagePlus size={14} /> صنف جديد</ClassicButton>}<span className="record-count">{filtered.length} سجل</span></div>
      <div className="data-grid-scroll module-grid"><table className="data-grid"><thead><tr><th>الكود</th><th>الباركود</th><th>اسم الصنف</th><th>المجموعة</th><th>الوحدة</th><th>سعر الشراء</th><th>قطاعي</th><th>جملة</th><th>الرصيد</th><th>حد الطلب</th><th>الصلاحية</th><th>إجراءات</th></tr></thead><tbody>{filtered.map((item) => <tr key={item.id} className={`${selected?.id === item.id ? "active-row" : ""} ${item.stock <= item.minStock ? "low-stock-row" : ""}`} onClick={() => setSelected(item)}><td dir="ltr">{item.code}</td><td dir="ltr" className="mono">{item.barcode}</td><td><b>{item.name}</b>{item.damaged > 0 && <small className="damaged-mark">توالف: {num(item.damaged)}</small>}</td><td>{item.category}</td><td>{item.unit}</td><td>{fmt(item.purchasePrice)}</td><td>{fmt(item.retailPrice)}</td><td>{fmt(item.wholesalePrice)}</td><td className={item.stock <= item.minStock ? "stock-low" : "stock-ok"}>{num(item.stock)}</td><td>{num(item.minStock)}</td><td>{item.expiryDate || "بدون"}</td><td><div className="row-actions"><button title="تعديل" onClick={(event) => { event.stopPropagation(); setDraft({ ...item }); setView("card"); }}><Edit3 size={14} /></button><button title="ملصقات باركود" onClick={(event) => { event.stopPropagation(); openLabels(item); }}><Barcode size={15} /></button></div></td></tr>)}</tbody></table>{!filtered.length && <EmptyState icon={<Search size={30} />} title="لا توجد أصناف مطابقة" text="غيّر عبارة البحث أو المجموعة لعرض نتائج أخرى." />}</div>
    </>}

    {view === "card" && <div className="item-card-layout"><section className="classic-panel"><div className="panel-caption">بيانات التعريف والباركود</div><div className="form-grid three"><Field label="كود الصنف"><input dir="ltr" value={draft.code} onChange={(event) => update("code", event.target.value)} /></Field><Field label="المجموعة"><select value={draft.category} onChange={(event) => update("category", event.target.value)}>{categories.filter((row) => row !== "الكل").map((row) => <option key={row}>{row}</option>)}<option>عام</option></select></Field><Field label="وحدة الأساس"><select value={draft.unit} onChange={(event) => update("unit", event.target.value)}><option>قطعة</option><option>كيس</option><option>علبة</option><option>زجاجة</option><option>كرتونة</option></select></Field><Field label="اسم الصنف" className="span-two"><input value={draft.name} onChange={(event) => update("name", event.target.value)} placeholder="الاسم التجاري والوزن أو الحجم" /></Field><Field label="تاريخ الصلاحية"><input type="date" value={draft.expiryDate ?? ""} onChange={(event) => update("expiryDate", event.target.value || null)} /></Field><Field label="الباركود" className="span-two"><div className="joined-input"><input dir="ltr" maxLength={13} value={draft.barcode} onChange={(event) => update("barcode", event.target.value.replace(/\D/g, ""))} placeholder="EAN-13" /><button onClick={() => update("barcode", generateEan13(state.items.map((item) => item.barcode)))} title="توليد تلقائي"><Barcode size={16} /> توليد</button></div></Field><div className={`barcode-validation ${isValidEan13(draft.barcode) ? "valid" : ""}`}>{isValidEan13(draft.barcode) ? <><Check size={14} /> EAN-13 صالح</> : "أدخل 13 رقماً بخانة تحقق صحيحة"}</div></div></section><section className="classic-panel"><div className="panel-caption">الأسعار والرصيد</div><div className="form-grid three">{([{ key: "purchasePrice", label: "سعر الشراء" }, { key: "retailPrice", label: "سعر بيع القطعة" }, { key: "dozenPrice", label: "سعر بيع الدستة" }, { key: "piecesPerDozen", label: "عدد القطع بالدستة" }, { key: "wholesalePrice", label: "سعر الجملة" }, { key: "halfWholesalePrice", label: "سعر نصف الجملة" }, { key: "stock", label: "الرصيد الافتتاحي" }, { key: "minStock", label: "حد إعادة الطلب" }] as const).map((field) => <Field key={field.key} label={field.label}><input type="number" min="0" step="0.01" value={draft[field.key]} onChange={(event) => update(field.key, Number(event.target.value))} /></Field>)}</div><div className="margin-indicator"><span>هامش القطاعي</span><b>{draft.purchasePrice ? fmt((draft.retailPrice - draft.purchasePrice) / draft.purchasePrice * 100) : "0.00"}%</b><span>هامش الجملة</span><b>{draft.purchasePrice ? fmt((draft.wholesalePrice - draft.purchasePrice) / draft.purchasePrice * 100) : "0.00"}%</b></div></section><label className="quick-item-check"><input type="checkbox" checked={draft.quickItem} onChange={(event) => update("quickItem", event.target.checked)} /><span><b>صنف سريع (بدون باركود)</b><small>إظهاره كزر مباشر في شبكة البيع السريع</small></span></label><div className="item-card-barcode">{isValidEan13(draft.barcode) && <BarcodeSvg value={draft.barcode} height={42} />}</div><div className="item-card-actions"><ClassicButton variant="primary" disabled={busy} onClick={() => void saveItem()}><Check size={15} /> حفظ بطاقة الصنف</ClassicButton><ClassicButton onClick={() => update("barcode", generateEan13(state.items.map((item) => item.barcode)))}><Barcode size={15} /> باركود تلقائي</ClassicButton><ClassicButton onClick={() => setView("list")}>رجوع للدليل</ClassicButton></div></div>}

    {(view === "stocktake" || view === "damaged") && <div className="stock-adjust-layout"><section className="classic-panel"><div className="panel-caption">{view === "stocktake" ? "محضر جرد وتسوية رصيد" : "إذن صرف توالف"}</div><div className="form-grid"><Field label="الصنف"><select value={selected?.id ?? ""} onChange={(event) => { const item = state.items.find((row) => row.id === Number(event.target.value)); setSelected(item ?? null); setStockQty(view === "stocktake" ? item?.stock ?? 0 : 0); }}>{state.items.map((item) => <option value={item.id} key={item.id}>{item.code} — {item.name}</option>)}</select></Field><div className="stock-current"><span>الرصيد الدفتري الحالي</span><b>{num(selected?.stock ?? 0)} {selected?.unit}</b></div><Field label={view === "stocktake" ? "الرصيد الفعلي بالجرد" : "كمية التوالف المصروفة"}><input autoFocus type="number" min="0" max={view === "damaged" ? selected?.stock : undefined} value={stockQty} onChange={(event) => setStockQty(Number(event.target.value))} /></Field><Field label="البيان / السبب"><textarea value={stockReason} onChange={(event) => setStockReason(event.target.value)} /></Field><div className="adjust-difference"><span>{view === "stocktake" ? "فرق التسوية" : "الرصيد بعد الصرف"}</span><strong>{num(view === "stocktake" ? stockQty - (selected?.stock ?? 0) : (selected?.stock ?? 0) - stockQty)}</strong></div><ClassicButton variant="primary" disabled={busy || !selected} onClick={() => void adjust()}><Check size={15} /> اعتماد الحركة</ClassicButton></div></section><section className="classic-panel movement-history"><div className="panel-caption">آخر حركات الجرد والتوالف</div>{state.movements.length ? <table className="data-grid"><thead><tr><th>التاريخ</th><th>الصنف</th><th>النوع</th><th>الكمية</th><th>البيان</th></tr></thead><tbody>{state.movements.slice(0, 12).map((move) => <tr key={move.id}><td>{move.movementDate}</td><td>{state.items.find((item) => item.id === move.itemId)?.name}</td><td>{move.type === "stocktake" ? "جرد" : "توالف"}</td><td>{num(move.qty)}</td><td>{move.reason}</td></tr>)}</tbody></table> : <EmptyState icon={<ClipboardCheck size={30} />} title="لا توجد حركات يدوية" text="ستظهر هنا محاضر الجرد وأذون التوالف بعد اعتمادها." />}</section></div>}

    {labelItem && <PrintPreview title="مصمم ملصقات الباركود" onClose={() => setLabelItem(null)} paper={labelSize === "38x25" ? "label38" : "label50"}><div className="label-designer no-print"><Field label="الصنف"><select value={labelItem.id} onChange={(event) => setLabelItem(state.items.find((item) => item.id === Number(event.target.value)) ?? null)}>{state.items.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field><Field label="عدد الملصقات"><input type="number" min="1" max="100" value={labelCount} onChange={(event) => setLabelCount(Math.max(1, Math.min(100, Number(event.target.value))))} /></Field><Field label="مقاس الملصق"><select value={labelSize} onChange={(event) => setLabelSize(event.target.value as "38x25" | "50x25")}><option value="38x25">38 × 25 مم</option><option value="50x25">50 × 25 مم</option></select></Field><Field label="السعر المطبوع"><select value={labelPriceTier} onChange={(event) => setLabelPriceTier(event.target.value as "retail" | "wholesale")}><option value="retail">قطاعي</option><option value="wholesale">جملة</option></select></Field></div><div className="labels-sheet">{Array.from({ length: labelCount }, (_, index) => <BarcodeLabel key={index} storeName={STORE.shopName} itemName={labelItem.name} barcode={labelItem.barcode} price={labelPriceTier === "retail" ? labelItem.retailPrice : labelItem.wholesalePrice} size={labelSize} />)}</div></PrintPreview>}
  </div>;
}
