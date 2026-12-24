"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, BarChart3, Barcode, BellRing, Boxes, Calculator, CalendarClock, Check,
  ChevronDown, ChevronLeft, CircleHelp, Clock3, Database, FilePlus2, FileText, HardDrive,
  Headphones, Keyboard, LockKeyhole, LogOut, Maximize2, Minimize2, Minus, PackageSearch,
  PanelLeftClose, PanelLeftOpen, PauseCircle, PlayCircle, Printer, ReceiptText, Save,
  Settings2, ShieldCheck, ShoppingCart, Square, Store, UsersRound, Wallet, Wifi, X,
} from "lucide-react";
import InvoiceWorkspace from "./InvoiceWorkspace";
import ItemsWorkspace from "./ItemsWorkspace";
import PartiesWorkspace from "./PartiesWorkspace";
import InstallmentsWorkspace from "./InstallmentsWorkspace";
import VouchersWorkspace from "./VouchersWorkspace";
import PosWorkspace from "./PosWorkspace";
import ReportsWorkspace from "./ReportsWorkspace";
import SupportWorkspace from "./SupportWorkspace";
import SettingsWorkspace from "./AdvancedSettingsWorkspace";
import { defaultSettings, parseSettings, settingsCssVariables, type ProgramSettings } from "@/lib/settings";
import { ClassicButton, Modal } from "./Ui";
import { downloadJson, today } from "@/lib/erp-utils";
import { STORE } from "@/lib/seed-data";
import type { AppState, ModuleId } from "@/lib/types";

interface Tab { id: string; module: ModuleId; title: string; minimized?: boolean }
interface Toast { id: number; message: string; type: "success" | "error" | "info" }
const titles: Record<ModuleId, string> = { sales: "مبيعات", purchases: "مشتريات", pos: "نقطة بيع (كاشير)", items: "بطاقة صنف", parties: "العملاء والموردون", installments: "الأقساط المستحقة", vouchers: "الصندوق والسندات", reports: "التقارير", barcode: "طباعة الباركود", support: "الدعم الفني", activation: "تفعيل البرنامج", settings: "إعدادات البرنامج", shortages: "كشف النواقص" };

const menuItems: { label: string; entries: { label: string; module?: ModuleId; action?: string; divider?: boolean }[] }[] = [
  { label: "ملف", entries: [{ label: "فاتورة مبيعات جديدة", module: "sales" }, { label: "فاتورة مشتريات جديدة", module: "purchases" }, { label: "النسخ الاحتياطي والاستعادة", module: "support" }, { label: "إنهاء جلسة العمل", action: "exit", divider: true }] },
  { label: "بطاقات", entries: [{ label: "بطاقة صنف", module: "items" }, { label: "بطاقة عميل / مورد", module: "parties" }, { label: "بطاقات الأقساط والضامن", module: "installments" }] },
  { label: "فواتير", entries: [{ label: "فاتورة مبيعات", module: "sales" }, { label: "فاتورة مشتريات", module: "purchases" }, { label: "نقطة بيع سريعة", module: "pos" }] },
  { label: "سندات", entries: [{ label: "سند قبض / صرف / مصروف", module: "vouchers" }, { label: "حركة الصندوق اليومية", module: "reports" }] },
  { label: "أصناف", entries: [{ label: "دليل الأصناف والمخازن", module: "items" }, { label: "مولد وطباعة الباركود", module: "barcode" }, { label: "تقرير النواقص", module: "reports" }] },
  { label: "حسابات", entries: [{ label: "كشف حساب تفصيلي", module: "parties" }, { label: "الأرباح الحقيقية", module: "reports" }, { label: "الصندوق والسندات", module: "vouchers" }] },
  { label: "عملاء وموردين", entries: [{ label: "دليل العملاء والموردين", module: "parties" }, { label: "التقسيط والتحصيل", module: "installments" }] },
  { label: "تقسيط", entries: [{ label: "العقود والأقساط المستحقة", module: "installments" }, { label: "فاتورة تقسيط جديدة", module: "sales" }, { label: "تقرير المديونيات", module: "reports" }] },
  { label: "نقطة بيع (كاشير)", entries: [{ label: "فتح شاشة الكاشير", module: "pos" }, { label: "فاتورة مبيعات تفصيلية", module: "sales" }] },
  { label: "تقارير", entries: [{ label: "مركز التقارير", module: "reports" }, { label: "الأصناف والنواقص", module: "items" }, { label: "الأقساط المستحقة", module: "installments" }] },
  { label: "أدوات", entries: [{ label: "آلة حاسبة", action: "calculator" }, { label: "النسخ الاحتياطي والتشخيص", module: "support" }, { label: "إعدادات البرنامج والمظهر", module: "settings" }, { label: "تفعيل البرنامج", module: "activation" }] },
  { label: "الدعم الفني والتفعيل", entries: [{ label: "الدعم الفني — م/ وائل الجمال", module: "support" }, { label: "تفعيل البرنامج وكود الجهاز", module: "activation" }] },
];

export default function AlTajerApp() {
  const [state, setState] = useState<AppState | null>(null);
  const [liveSettings, setLiveSettings] = useState<ProgramSettings>(() => structuredClone(defaultSettings));
  const [splash, setSplash] = useState(true);
  const [editItemId, setEditItemId] = useState<number | undefined>();
  const settingsDirty = useRef(false);
  const [loadError, setLoadError] = useState("");
  const [tabs, setTabs] = useState<Tab[]>([{ id: "sales-1", module: "sales", title: "مبيعات 1" }]);
  const [activeId, setActiveId] = useState("sales-1");
  const [command, setCommand] = useState({ name: "", tick: 0 });
  const [menu, setMenu] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [clock, setClock] = useState<Date | null>(null);
  const [sidebar, setSidebar] = useState(true);
  const [maximized, setMaximized] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [exited, setExited] = useState(false);
  const [backupOnExit, setBackupOnExit] = useState(true);
  const [trialDays, setTrialDays] = useState(15);
  const tabCounter = useRef(1);
  const toastCounter = useRef(0);

  const notify = useCallback((message: string, type: Toast["type"] = "info") => {
    const id = ++toastCounter.current;
    setToasts((current) => [...current.slice(-3), { id, message, type }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 3800);
  }, []);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/state", { cache: "no-store" });
    const data = await response.json() as AppState & { error?: string };
    if (!response.ok) throw new Error(data.error || "فشل تحميل قاعدة البيانات");
    setState(data); if (!settingsDirty.current) setLiveSettings(parseSettings(data.settings.programSettings)); setLoadError("");
  }, []);

  useEffect(() => { void refresh().catch((error) => setLoadError(error instanceof Error ? error.message : "فشل الاتصال")); }, [refresh]);
  useEffect(() => {
    setClock(new Date()); const timer = window.setInterval(() => setClock(new Date()), 1000);
    const splashTimer = window.setTimeout(() => setSplash(false), 5000);
    const savedSidebar = localStorage.getItem("altajer-sidebar"); if (savedSidebar === "closed") setSidebar(false);
    const first = localStorage.getItem("altajer-first-run");
    if (!first) localStorage.setItem("altajer-first-run", Date.now().toString());
    else setTrialDays(Math.max(0, 15 - Math.floor((Date.now() - Number(first)) / 86400000)));
    return () => { window.clearInterval(timer); window.clearTimeout(splashTimer); };
  }, []);

  const openModule = useCallback((module: ModuleId, forceNew = false) => {
    setTabs((current) => {
      const existing = !forceNew && current.find((tab) => tab.module === module);
      if (existing) { setActiveId(existing.id); setMaximized(false); return current.map((tab) => tab.id === existing.id ? { ...tab, minimized: false } : tab); }
      if (module === "sales") tabCounter.current += 1;
      const id = `${module}-${Date.now()}-${tabCounter.current}`;
      const title = module === "sales" ? `مبيعات ${tabCounter.current}` : titles[module];
      setActiveId(id); setMaximized(false);
      return [...current, { id, module, title }];
    });
    setMenu(null);
  }, []);

  const runAction = (action?: string) => {
    if (action === "calculator") setCalculatorOpen(true);
    if (action === "exit") setExitOpen(true);
    setMenu(null);
  };
  const issue = (name: string) => setCommand((current) => ({ name, tick: current.tick + 1 }));
  const closeTab = (id: string) => {
    setTabs((current) => {
      const next = current.filter((tab) => tab.id !== id);
      if (!next.length) return [{ id: `sales-${Date.now()}`, module: "sales", title: "مبيعات 1" }];
      if (id === activeId) setActiveId(next[Math.max(0, current.findIndex((tab) => tab.id === id) - 1)]?.id ?? next[0].id);
      return next;
    });
    setMaximized(false);
  };
  const toggleMinimize = (id: string) => setTabs((current) => current.map((tab) => tab.id === id ? { ...tab, minimized: !tab.minimized } : tab));
  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const documentCommands = activeTab && ["sales", "purchases", "pos"].includes(activeTab.module);
  const lowStock = state?.items.filter((item) => item.stock <= item.minStock).length ?? 0;
  const dueToday = state?.contracts.flatMap((contract) => contract.installments).filter((row) => row.dueDate === today() && row.paidAmount < row.amount).length ?? 0;
  const licensed = state?.settings.licenseStatus === "lifetime" || state?.settings.licenseStatus === "year";

  const exitSession = () => {
    if (backupOnExit && state) downloadJson(`AlTajerPro-Exit-Backup-${today()}.json`, { product: "AL-TAJER PRO", version: STORE.version, createdAt: new Date().toISOString(), state });
    setExitOpen(false); setExited(true);
  };

  const content = (tab: Tab) => {
    if (!state) return null;
    const active = tab.id === activeId;
    const common = { state, onRefresh: refresh, notify };
    switch (tab.module) {
      case "sales": case "purchases": return <InvoiceWorkspace {...common} settings={liveSettings} kind={tab.module === "sales" ? "sale" : "purchase"} command={command} active={active} onClose={() => closeTab(tab.id)} onOpenParties={() => openModule("parties")} onOpenItems={(itemId) => { setEditItemId(itemId); openModule("items"); }} />;
      case "items": return <ItemsWorkspace {...common} initialItemId={editItemId} />;
      case "barcode": return <ItemsWorkspace {...common} labelOnly />;
      case "parties": return <PartiesWorkspace {...common} />;
      case "installments": return <InstallmentsWorkspace {...common} />;
      case "vouchers": return <VouchersWorkspace {...common} />;
      case "pos": return <PosWorkspace {...common} settings={liveSettings} command={command} active={active} />;
      case "reports": return <ReportsWorkspace state={state} notify={notify} />;
      case "shortages": return <ReportsWorkspace state={state} notify={notify} initialReport="stock" />;
      case "settings": return <SettingsWorkspace value={liveSettings} onPreview={(next) => { settingsDirty.current = true; setLiveSettings(next); }} onSaved={async () => { settingsDirty.current = false; await refresh(); }} notify={notify} />;
      case "support": return <SupportWorkspace {...common} />;
      case "activation": return <SupportWorkspace {...common} activationOnly />;
    }
  };

  if (splash) return <SplashScreen logo={liveSettings.logoVisible ? liveSettings.logoData : ""} storeName={liveSettings.storeName} background={liveSettings.loginBackground} />;
  if (exited) return <div className="exited-screen" style={liveSettings.lockBackground ? { backgroundImage: `linear-gradient(#0b3e55bb,#0b3e55dd),url(${liveSettings.lockBackground})`, backgroundSize: "cover" } : undefined}><div className="boot-logo">AT</div><h1>تم إنهاء جلسة العمل بأمان</h1><p>{backupOnExit ? "تم تنزيل نسخة احتياطية قبل الخروج." : "تم الخروج دون إنشاء نسخة إضافية."}</p><ClassicButton variant="primary" onClick={() => { setExited(false); void refresh(); }}>تشغيل التاجر برو مجدداً</ClassicButton><small>AL-TAJER PRO — م/ وائل الجمال</small></div>;
  if (!state) return <div className="app-boot"><div className="boot-brand"><div className="boot-logo">AT</div><div><h1>التاجر برو</h1><b>AL-TAJER PRO</b></div></div>{loadError ? <div className="boot-error"><AlertTriangle size={25} /><p>{loadError}</p><ClassicButton onClick={() => void refresh().catch((error) => setLoadError(String(error)))}>إعادة الاتصال</ClassicButton></div> : <><div className="boot-progress"><i /></div><p>تهيئة قاعدة البيانات وتحميل مساحة العمل...</p></>}<small>تصميم وتنفيذ: م/ وائل الجمال · الدعم الفني 01222355769</small></div>;

  return <div className={`app-shell ${sidebar ? "" : "sidebar-collapsed"} ${liveSettings.visibility.shortcuts ? "" : "hide-shortcuts"} button-animation-${liveSettings.buttons.animation} menu-animation-${liveSettings.menu.animation} menu-style-${liveSettings.menu.cardStyle} ${liveSettings.buttons.unified ? "unified-buttons" : ""}`} data-theme={liveSettings.theme} data-day-mode={liveSettings.dayMode} dir="rtl" style={{ ...settingsCssVariables(liveSettings), fontFamily: liveSettings.fontFamily } as React.CSSProperties}>
    <header className="app-titlebar"><div className="app-identity"><span className="mini-logo">{liveSettings.logoVisible && liveSettings.logoData ? <img src={liveSettings.logoData} alt="شعار المحل" /> : "AT"}</span><b>التاجر برو</b><span dir="ltr">AL-TAJER PRO</span><i>إدارة المتاجر والتقسيط ونقاط البيع</i></div><div className="titlebar-meta"><span>السنة المالية <b>{STORE.fiscalYear}</b></span><span>المستخدم <b>أحمد محمد — مدير النظام</b></span><button className={`license-badge ${licensed ? "activated" : "trial"}`} onClick={() => openModule("activation")}><ShieldCheck size={13} />{licensed ? "نسخة مفعلة" : `تجريبية: متبقي ${trialDays} يوم`}</button><div className="window-controls"><button title="تصغير المستند النشط" onClick={() => activeTab && toggleMinimize(activeTab.id)}><Minus size={13} /></button><button title="تكبير / استعادة" onClick={() => setMaximized(!maximized)}><Square size={11} /></button><button onClick={() => setExitOpen(true)}><X size={14} /></button></div></div></header>
    <nav className="menu-strip" aria-label="القائمة الرئيسية">{menuItems.map((item) => <div className="menu-root" key={item.label}><button className={menu === item.label ? "open" : ""} onClick={() => setMenu(menu === item.label ? null : item.label)}>{item.label}</button>{menu === item.label && <div className="menu-dropdown">{item.entries.map((entry) => <button className={entry.divider ? "divider" : ""} key={entry.label} onClick={() => entry.module ? openModule(entry.module, entry.module === "sales" && entry.label.includes("جديدة")) : runAction(entry.action)}><span>{entry.label}</span><ChevronLeft size={12} /></button>)}</div>}</div>)}</nav>
    <div className="quick-toolbar"><ToolButton label="فاتورة جديدة" icon={<FilePlus2 />} color="green" onClick={() => activeTab?.module === "sales" || activeTab?.module === "purchases" ? issue("new") : openModule("sales", true)} /><ToolButton label="تعليق" icon={<PauseCircle />} color="amber" onClick={() => issue("hold")} disabled={!documentCommands} /><ToolButton label="استئناف" icon={<PlayCircle />} color="cyan" onClick={() => issue("resume")} disabled={!documentCommands} /><ToolButton label="حفظ" icon={<Save />} color="blue" onClick={() => issue("save")} disabled={!documentCommands} shortcut="F5" /><ToolButton label="طباعة" icon={<Printer />} color="slate" onClick={() => issue("print")} disabled={!documentCommands} /><span className="toolbar-separator" /><ToolButton label="الباركود" icon={<Barcode />} color="violet" onClick={() => openModule("barcode")} /><ToolButton label="النواقص" icon={<PackageSearch />} color="red" onClick={() => openModule("shortages")} badge={lowStock || undefined} /><ToolButton label="العملاء" icon={<UsersRound />} color="blue" onClick={() => openModule("parties")} /><ToolButton label="الأقساط" icon={<CalendarClock />} color="red" onClick={() => openModule("installments")} badge={dueToday || undefined} /><ToolButton label="الصندوق" icon={<Wallet />} color="green" onClick={() => openModule("vouchers")} /><ToolButton label="الإعدادات" icon={<Settings2 />} color="slate" onClick={() => openModule("settings")} /><ToolButton label="حاسبة" icon={<Calculator />} color="amber" onClick={() => setCalculatorOpen(true)} /><ToolButton label="تقرير اليوم" icon={<BarChart3 />} color="cyan" onClick={() => openModule("reports")} /><span className="toolbar-spacer" /><ToolButton label="خروج" icon={<LogOut />} color="red" onClick={() => setExitOpen(true)} /></div>

    <div className="desktop-body" style={liveSettings.homeBackground ? { backgroundImage: `linear-gradient(#f4f6f8e8,#f4f6f8e8),url(${liveSettings.homeBackground})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
      <aside className="info-sidebar">
        <button className="sidebar-toggle" onClick={() => { setSidebar(false); localStorage.setItem("altajer-sidebar", "closed"); }} title="طي اللوحة"><PanelLeftClose size={15} /></button>
        <section className="date-card"><div className="date-card-title"><Clock3 size={15} /><span>تاريخ اليوم</span></div><strong className="digital-clock" dir="ltr">{clock ? clock.toLocaleTimeString("en-GB", { hour12: false }) : "--:--:--"}</strong><b>{clock ? clock.toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "جارٍ تحميل التاريخ"}</b><span>{clock ? new Intl.DateTimeFormat("ar-EG-u-ca-islamic", { day: "numeric", month: "long", year: "numeric" }).format(clock) : "التقويم الهجري"}</span></section>
        <section className="sidebar-alerts"><h3><BellRing size={14} /> تنبيهات المتجر <span>{lowStock + dueToday}</span></h3><button onClick={() => openModule("shortages")}><span className="alert-icon amber"><PackageSearch size={18} /></span><span><b>أصناف تحت حد الطلب</b><small>مراجعة النواقص وإعادة الطلب</small></span><strong>{lowStock}</strong></button><button onClick={() => openModule("installments")}><span className="alert-icon red"><CalendarClock size={18} /></span><span><b>أقساط مستحقة اليوم</b><small>تحصيل ومتابعة العقود</small></span><strong>{dueToday}</strong></button></section>
        <section className="quick-glance"><h3>ملخص سريع</h3><div><span>مبيعات مرحلة</span><b>{state.invoices.filter((invoice) => invoice.kind === "sale" && invoice.status === "posted").length}</b></div><div><span>طلبات معلقة</span><b>{state.invoices.filter((invoice) => invoice.status === "held").length}</b></div><div><span>عقود التقسيط</span><b>{state.contracts.length}</b></div></section>
        <section className="support-sidebar"><div><HardDrive size={15} /><span>ملف قاعدة البيانات</span><b dir="ltr">AlTajerPro.db</b></div><div><span>المستخدم الحالي</span><b>أحمد محمد</b></div><div><span>إصدار البرنامج</span><b dir="ltr">v{STORE.version}</b></div><hr /><strong>تصميم وتنفيذ: م/ وائل الجمال</strong><a href="tel:01222355769">الدعم الفني: <b dir="ltr">01222355769</b></a><button onClick={() => openModule("support")}><Headphones size={13} /> فتح الدعم الفني</button></section>
      </aside>
      {!sidebar && <button className="sidebar-reopen" onClick={() => { setSidebar(true); localStorage.setItem("altajer-sidebar", "open"); }}><PanelLeftOpen size={17} /></button>}
      <main className={`mdi-workspace ${maximized ? "maximized-document" : ""}`}>
        {liveSettings.menu.showBanner && <div className="home-banner"><span>{liveSettings.storeName}</span><b>{liveSettings.branchName}</b><small>الكاشير: {liveSettings.cashierName} — {liveSettings.currency}</small></div>}<div className="mdi-tabs">{tabs.map((tab) => <div className={`mdi-tab ${tab.id === activeId ? "active" : ""} ${tab.minimized ? "minimized" : ""}`} key={tab.id}><button className="tab-main" onClick={() => { setActiveId(tab.id); if (tab.minimized) toggleMinimize(tab.id); }}><TabIcon module={tab.module} /><span>{tab.title}</span>{tab.minimized && <small>مصغر</small>}</button><div className="tab-controls"><button title="تصغير" onClick={() => toggleMinimize(tab.id)}>{tab.minimized ? <Minimize2 size={11} /> : <Minus size={12} />}</button><button title="تكبير" onClick={() => { setActiveId(tab.id); setMaximized(maximized && tab.id === activeId ? false : true); }}><Maximize2 size={11} /></button><button title="إغلاق" onClick={() => closeTab(tab.id)}><X size={12} /></button></div></div>)}<button className="new-document-tab" onClick={() => openModule("sales", true)} title="مستند مبيعات جديد"><FilePlus2 size={14} /></button>{maximized && <button className="restore-workspace" onClick={() => setMaximized(false)}><Minimize2 size={14} /> استعادة مساحة العمل</button>}</div>
        <div className="documents-container">{tabs.map((tab) => <section key={tab.id} className={`document-pane ${tab.id === activeId ? "active" : ""}`} style={{ display: tab.id === activeId && !tab.minimized ? "flex" : "none" }}>{content(tab)}</section>)}{activeTab?.minimized && <div className="minimized-message"><Minimize2 size={32} /><b>النافذة «{activeTab.title}» مصغرة</b><p>المسودة والبيانات محفوظة في الذاكرة ولم تفقد أي تعديلات.</p><ClassicButton variant="primary" onClick={() => toggleMinimize(activeTab.id)}>استعادة النافذة</ClassicButton></div>}</div>
      </main>
    </div>

    <footer className="status-bar"><span><Keyboard size={12} /><b>F2</b> بحث صنف <b>F4</b> جديد <b>F5</b> حفظ</span><span><Check size={12} /> المستخدم: أحمد محمد</span><span><Database size={12} /><i className="connection-dot" /> قاعدة البيانات متصلة</span><span><Headphones size={12} /> الدعم الفني: <b dir="ltr">01222355769</b></span><span className="status-spacer" /><span className="num-indicator">NUM</span><span dir="ltr">AL-TAJER PRO v{STORE.version}</span></footer>
    {menu && <button className="menu-dismiss" aria-label="إغلاق القائمة" onClick={() => setMenu(null)} />}
    <div className="toast-stack" aria-live="polite">{toasts.map((toast) => <div className={`toast ${toast.type}`} key={toast.id}>{toast.type === "success" ? <Check size={17} /> : toast.type === "error" ? <AlertTriangle size={17} /> : <BellRing size={17} />}<span>{toast.message}</span><button onClick={() => setToasts((current) => current.filter((row) => row.id !== toast.id))}><X size={13} /></button></div>)}</div>
    {calculatorOpen && <CalculatorModal onClose={() => setCalculatorOpen(false)} />}
    {exitOpen && <Modal title="إنهاء جلسة التاجر برو" onClose={() => setExitOpen(false)}><div className="exit-dialog"><LockKeyhole size={32} /><h3>هل تريد إنهاء جلسة العمل الحالية؟</h3><p>المستندات المحفوظة موجودة بالفعل في قاعدة البيانات. احفظ أي مسودة لم تكتمل قبل الخروج.</p><label><input type="checkbox" checked={backupOnExit} onChange={(event) => setBackupOnExit(event.target.checked)} /> إنشاء وتنزيل نسخة احتياطية قبل الخروج</label><div><ClassicButton variant="danger" onClick={exitSession}><LogOut size={15} /> إنهاء الجلسة</ClassicButton><ClassicButton onClick={() => setExitOpen(false)}>العودة للعمل</ClassicButton></div></div></Modal>}
  </div>;
}

function ToolButton({ label, icon, color, onClick, disabled = false, shortcut, badge }: { label: string; icon: React.ReactNode; color: string; onClick: () => void; disabled?: boolean; shortcut?: string; badge?: number }) {
  return <button className={`tool-button tool-${color}`} onClick={onClick} disabled={disabled} title={disabled ? "هذا الأمر متاح داخل شاشة فاتورة أو كاشير" : label}><span className="tool-icon">{icon}{badge !== undefined && <i>{badge}</i>}</span><span>{label}</span>{shortcut && <small>{shortcut}</small>}</button>;
}
function TabIcon({ module }: { module: ModuleId }) {
  if (module === "sales" || module === "purchases") return <FileText size={13} />;
  if (module === "pos") return <ShoppingCart size={13} />;
  if (module === "items" || module === "barcode") return <Boxes size={13} />;
  if (module === "parties") return <UsersRound size={13} />;
  if (module === "installments") return <CalendarClock size={13} />;
  if (module === "vouchers") return <ReceiptText size={13} />;
  if (module === "reports") return <BarChart3 size={13} />;
  if (module === "settings") return <Settings2 size={13} />;
  if (module === "shortages") return <PackageSearch size={13} />;
  if (module === "support" || module === "activation") return <Headphones size={13} />;
  return <Store size={13} />;
}

function CalculatorModal({ onClose }: { onClose: () => void }) {
  const [display, setDisplay] = useState("0");
  const [stored, setStored] = useState<number | null>(null);
  const [operator, setOperator] = useState<string | null>(null);
  const [reset, setReset] = useState(false);
  const compute = (a: number, b: number, op: string) => op === "+" ? a + b : op === "−" ? a - b : op === "×" ? a * b : b === 0 ? 0 : a / b;
  const digit = (value: string) => { setDisplay((current) => reset || current === "0" ? value : current + value); setReset(false); };
  const operate = (next: string) => { const current = Number(display); if (stored !== null && operator && !reset) { const result = compute(stored, current, operator); setStored(result); setDisplay(String(Math.round(result * 1e10) / 1e10)); } else setStored(current); setOperator(next); setReset(true); };
  const equals = () => { if (stored === null || !operator) return; const result = compute(stored, Number(display), operator); setDisplay(String(Math.round(result * 1e10) / 1e10)); setStored(null); setOperator(null); setReset(true); };
  const clear = () => { setDisplay("0"); setStored(null); setOperator(null); setReset(false); };
  return <Modal title="آلة حاسبة — التاجر برو" onClose={onClose} className="calculator-modal"><div className="calculator"><div className="calculator-expression">{stored ?? ""} {operator ?? ""}</div><output dir="ltr">{display}</output><div className="calculator-keys"><button onClick={clear}>C</button><button onClick={() => setDisplay(String(Number(display) / 100))}>%</button><button onClick={() => setDisplay(String(Number(display) * -1))}>±</button><button className="operator" onClick={() => operate("÷")}>÷</button>{["7", "8", "9"].map((key) => <button key={key} onClick={() => digit(key)}>{key}</button>)}<button className="operator" onClick={() => operate("×")}>×</button>{["4", "5", "6"].map((key) => <button key={key} onClick={() => digit(key)}>{key}</button>)}<button className="operator" onClick={() => operate("−")}>−</button>{["1", "2", "3"].map((key) => <button key={key} onClick={() => digit(key)}>{key}</button>)}<button className="operator" onClick={() => operate("+")}>+</button><button onClick={() => digit("0")}>0</button><button onClick={() => { if (!display.includes(".")) setDisplay(display + "."); setReset(false); }}>.</button><button className="equals" onClick={equals}>=</button></div></div></Modal>;
}

function SplashScreen({ logo, storeName, background }: { logo: string; storeName: string; background: string }) {
  return <div className="startup-splash" dir="rtl" style={background ? { backgroundImage: `linear-gradient(#0b3e55bb,#0b3e55dd),url(${background})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}><div className="splash-orbit one" /><div className="splash-orbit two" /><div className="splash-center"><div className="splash-logo">{logo ? <img src={logo} alt="شعار المحل" /> : <span>AT</span>}</div><p>{storeName}</p><h1>التاجر برو</h1><b dir="ltr">AL-TAJER PRO</b><div className="splash-loading"><i /></div><div className="splash-status"><span>تهيئة المخزون والفواتير والتقسيط</span><b>5 ثوانٍ</b></div></div><footer><strong>تصميم وتنفيذ: م/ وائل الجمال</strong><span>الدعم الفني: 01222355769</span></footer></div>;
}
