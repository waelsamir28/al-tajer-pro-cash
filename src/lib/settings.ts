import { STORE } from "./seed-data";

export type ThemeId = "default" | "midnight" | "light" | "emerald" | "slate" | "sky" | "windows8" | "gradientOcean" | "gradientSunset";
export type InvoiceTemplate = "thermal" | "a5" | "a4" | "modern" | "classic";
export type ButtonAnimation = "lift" | "scale" | "bounce" | "shine" | "glow" | "pulse" | "press" | "none";
export interface AmountStyle { background: string; color: string }
export interface ButtonColor { background: string; hover: string; color: string }
export type ButtonKind = "save" | "print" | "delete" | "hold" | "aux";
export interface ProgramSettings {
  storeName: string; manager: string; phone: string; secondaryPhone: string; address: string; taxNumber: string; commercialRegister: string; logoData: string;
  cashierName: string; branchName: string; vatRate: number; currency: string; repName: string;
  theme: ThemeId; dayMode: "light" | "night"; fontFamily: string; fontSize: number; fontScale: number; fontWeight: number; tableHeaderColor: string; rowSelectionColor: string;
  amountStyles: { total: AmountStyle; net: AmountStyle; paid: AmountStyle; remaining: AmountStyle; previous: AmountStyle };
  buttons: { template: string; unified: boolean; unifiedColor: ButtonColor; animation: ButtonAnimation; radius: number; borderWidth: number; borderColor: string; shadow: number; fontWeight: number; styles: Record<ButtonKind, ButtonColor> };
  menu: { cardStyle: "solid" | "glass"; showBanner: boolean; animation: "glass" | "slide" | "spring" | "fade" | "instant"; palette: string; background: string; opacity: number; text: string; button: string; buttonText: string; hover: string; active: string };
  visibility: { previousBalance: boolean; quickItems: boolean; tax: boolean; discount: boolean; notes: boolean; shortcuts: boolean; undo: boolean; camera: boolean; pdf: boolean; whatsapp: boolean; returnMode: boolean; quickGroups: boolean };
  invoiceTemplate: InvoiceTemplate; invoiceHeaderColor: string; invoiceTableColor: string;
  invoiceShowLogo: boolean; invoiceShowTax: boolean; invoiceShowRegister: boolean; invoiceShowFooter: boolean; footerMessage: string;
  invoiceMargin: number; invoiceFontSize: number; invoiceWatermark: string; invoiceShowQr: boolean;
  logoVisible: boolean; homeBackground: string; loginBackground: string; lockBackground: string;
  backupPath: string; welcomeMessage: string; discountCode: string; welcomeFirstOnly: boolean;
}

const buttonDefaults: ProgramSettings["buttons"] = {
  template: "classic", unified: false, unifiedColor: { background: "#1A6B8A", hover: "#10516D", color: "#FFFFFF" }, animation: "lift", radius: 3, borderWidth: 1, borderColor: "#8FA5B1", shadow: 1, fontWeight: 600,
  styles: { save: { background: "#1A6B8A", hover: "#10516D", color: "#FFFFFF" }, print: { background: "#3B5978", hover: "#263D56", color: "#FFFFFF" }, delete: { background: "#F4E6E7", hover: "#E9C7CA", color: "#A63037" }, hold: { background: "#FFF0D6", hover: "#F3D59E", color: "#9B6515" }, aux: { background: "#F7FAFB", hover: "#DCECF2", color: "#263F4D" } },
};
export const defaultSettings: ProgramSettings = {
  storeName: STORE.shopName, manager: "م/ وائل الجمال", phone: STORE.phone, secondaryPhone: "", address: STORE.address, taxNumber: STORE.taxNumber, commercialRegister: "112233", logoData: "",
  cashierName: "أحمد محمد", branchName: "الفرع الرئيسي", vatRate: 0, currency: "جنيه مصري", repName: "أحمد محمد",
  theme: "default", dayMode: "light", fontFamily: "Cairo", fontSize: 12, fontScale: 100, fontWeight: 400, tableHeaderColor: "#DFE8EC", rowSelectionColor: "#B2EBF2",
  amountStyles: { total: { background: "#FFFFFF", color: "#126180" }, net: { background: "#E4F4F8", color: "#10516D" }, paid: { background: "#E8F6EF", color: "#20845B" }, remaining: { background: "#FFF0F0", color: "#BB3F45" }, previous: { background: "#FFF4DF", color: "#A95B16" } },
  buttons: buttonDefaults,
  menu: { cardStyle: "glass", showBanner: true, animation: "glass", palette: "petrol", background: "#1A6B8A", opacity: 92, text: "#FFFFFF", button: "#FFFFFF", buttonText: "#1A4B60", hover: "#B2EBF2", active: "#82D5E5" },
  visibility: { previousBalance: true, quickItems: true, tax: false, discount: true, notes: true, shortcuts: true, undo: true, camera: true, pdf: true, whatsapp: true, returnMode: true, quickGroups: true },
  invoiceTemplate: "a4", invoiceHeaderColor: "#1A6B8A", invoiceTableColor: "#1A6B8A", invoiceShowLogo: true, invoiceShowTax: true, invoiceShowRegister: true, invoiceShowFooter: true,
  footerMessage: "شكراً لتعاملكم معنا — البضاعة المبيعة تخضع لسياسة الاستبدال المعلنة.", invoiceMargin: 9, invoiceFontSize: 11, invoiceWatermark: "", invoiceShowQr: true,
  logoVisible: true, homeBackground: "", loginBackground: "", lockBackground: "", backupPath: "Data/Backups",
  welcomeMessage: "أهلاً بكم! شكراً لثقتكم ونتمنى لكم يوماً سعيداً.", discountCode: "", welcomeFirstOnly: true,
};

export function settingsCssVariables(settings: ProgramSettings) {
  const variables: Record<string, string | number> = {
    "--app-font-size": `${12 * settings.fontScale / 100}px`, "--app-font-weight": settings.fontWeight,
    "--table-header": settings.tableHeaderColor, "--cyan": settings.rowSelectionColor,
    "--button-radius": `${settings.buttons.radius}px`, "--button-border-width": `${settings.buttons.borderWidth}px`, "--button-border-color": settings.buttons.borderColor,
    "--button-shadow": `${settings.buttons.shadow}px`, "--button-font-weight": settings.buttons.fontWeight,
    "--menu-bg": settings.menu.background, "--menu-opacity": settings.menu.opacity / 100, "--menu-opacity-percent": `${settings.menu.opacity}%`, "--menu-text": settings.menu.text,
    "--menu-button": settings.menu.button, "--menu-button-text": settings.menu.buttonText, "--menu-hover": settings.menu.hover, "--menu-active": settings.menu.active,
  };
  for (const kind of ["save", "print", "delete", "hold", "aux"] as const) {
    const style = settings.buttons.unified ? settings.buttons.unifiedColor : settings.buttons.styles[kind];
    variables[`--${kind}-bg`] = style.background; variables[`--${kind}-hover`] = style.hover; variables[`--${kind}-color`] = style.color;
  }
  return variables;
}

export function parseSettings(value?: string): ProgramSettings {
  if (!value) return structuredClone(defaultSettings);
  try {
    const saved = JSON.parse(value) as Partial<ProgramSettings>;
    return {
      ...structuredClone(defaultSettings), ...saved,
      amountStyles: { ...defaultSettings.amountStyles, ...saved.amountStyles }, visibility: { ...defaultSettings.visibility, ...saved.visibility },
      buttons: { ...defaultSettings.buttons, ...saved.buttons, unifiedColor: { ...defaultSettings.buttons.unifiedColor, ...saved.buttons?.unifiedColor }, styles: { ...defaultSettings.buttons.styles, ...saved.buttons?.styles } },
      menu: { ...defaultSettings.menu, ...saved.menu },
      fontSize: Math.max(12, Math.min(20, Number(saved.fontSize ?? 12))), fontScale: Math.max(70, Math.min(130, Number(saved.fontScale ?? 100))),
    };
  } catch { return structuredClone(defaultSettings); }
}
