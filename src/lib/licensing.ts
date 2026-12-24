export const SECRET_SALT = "ALTAJER_PRO_WAEL_2026";
export type LicenseDuration = "lifetime" | "year";

export function normalizeMachineCode(value: string) {
  return value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 16);
}

export function formatMachineCode(value: string) {
  const normalized = normalizeMachineCode(value);
  return normalized.match(/.{1,4}/g)?.join("-") ?? "";
}

const toHex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();

export async function deriveMachineCode(seed: string) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(`ALTAJER-PRO|${seed}`));
  return formatMachineCode(toHex(digest).slice(0, 16));
}

export async function generateActivationKey(machineCode: string, duration: LicenseDuration) {
  const normalized = normalizeMachineCode(machineCode);
  if (normalized.length !== 16) throw new Error("كود الجهاز يجب أن يتكون من 16 خانة");
  const marker = duration === "lifetime" ? "L" : "Y";
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey("raw", encoder.encode(SECRET_SALT), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await globalThis.crypto.subtle.sign("HMAC", key, encoder.encode(`${normalized}|${marker}`));
  const chars = toHex(signature).slice(0, 20);
  return `${marker}-${chars.match(/.{1,4}/g)!.join("-")}`;
}

export async function verifyActivationKey(machineCode: string, activationKey: string) {
  const clean = activationKey.trim().toUpperCase();
  for (const duration of ["lifetime", "year"] as const) {
    if (clean === await generateActivationKey(machineCode, duration)) return duration;
  }
  return null;
}
