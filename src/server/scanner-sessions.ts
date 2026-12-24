import "server-only";

export interface ScannerCode { code: string; at: number }
interface Session { paired: boolean; lastSeen: number; codes: ScannerCode[] }
const globalScanners = globalThis as typeof globalThis & { __alTajerScanners?: Map<string, Session> };
const sessions = globalScanners.__alTajerScanners ?? new Map<string, Session>();
globalScanners.__alTajerScanners = sessions;

export function scannerSession(id: string) {
  if (!/^[a-f0-9-]{20,40}$/.test(id)) throw new Error("جلسة غير صالحة");
  const now = Date.now();
  for (const [key, session] of sessions) if (now - session.lastSeen > 86400000) sessions.delete(key);
  const session = sessions.get(id) ?? { paired: false, lastSeen: now, codes: [] };
  sessions.set(id, session); return session;
}
export function pairScanner(id: string) { const session = scannerSession(id); session.paired = true; session.lastSeen = Date.now(); }
export function pushScannerCode(id: string, code: string) {
  const clean = code.trim(); if (!/^[0-9A-Za-z-]{4,32}$/.test(clean)) throw new Error("الباركود غير صالح");
  const session = scannerSession(id); session.paired = true; session.lastSeen = Date.now();
  if (!session.codes.some((row) => row.code === clean && Date.now() - row.at < 1500)) session.codes.push({ code: clean, at: Date.now() });
  session.codes = session.codes.slice(-30);
}
export function consumeScannerCodes(id: string) {
  const session = scannerSession(id); const codes = [...session.codes]; session.codes = [];
  return { paired: session.paired, connected: Date.now() - session.lastSeen < 15000, codes };
}
