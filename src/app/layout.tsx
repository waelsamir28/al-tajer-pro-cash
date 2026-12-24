import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./settings.css";
import "./advanced.css";

export const metadata: Metadata = {
  title: "التاجر برو | AL-TAJER PRO",
  description: "نظام إدارة المتاجر والفواتير والتقسيط ونقاط البيع — تصميم وتنفيذ م/ وائل الجمال",
  applicationName: "AL-TAJER PRO",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1A6B8A" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ar" dir="rtl"><head><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" /><link href="https://fonts.googleapis.com/css2?family=Almarai:wght@300;400;700;800&family=Amiri:wght@400;700&family=Cairo:wght@300;400;500;600;700;800&family=Changa:wght@300;400;500;700;800&family=IBM+Plex+Sans+Arabic:wght@300;400;500;700&family=Tajawal:wght@300;400;500;700;800&family=Noto+Kufi+Arabic:wght@400;700;800&family=Readex+Pro:wght@400;500;700&family=Rubik:wght@400;500;700;800&display=swap" rel="stylesheet" /></head><body>{children}</body></html>;
}
