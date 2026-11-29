export const DEVICE_ALIAS_MAX_LEN = 24;

export function normalizeDeviceAlias(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return Array.from(trimmed).slice(0, DEVICE_ALIAS_MAX_LEN).join("");
}

export function sanitizeDeviceAliases(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim();
    if (!cleanKey || typeof val !== "string") continue;
    const cleanVal = normalizeDeviceAlias(val);
    if (cleanVal) {
      result[cleanKey] = cleanVal;
    }
  }
  return result;
}

export function getDeviceAlias(aliases: Record<string, string>, rawName: string): string {
  const key = rawName.trim();
  if (!key) return "";
  return aliases[key] ?? "";
}

export function updateDeviceAliases(
  aliases: Record<string, string>,
  rawName: string,
  alias: string,
): Record<string, string> {
  const key = rawName.trim();
  if (!key) return aliases;
  const cleanAlias = normalizeDeviceAlias(alias);
  if (!cleanAlias) {
    if (!(key in aliases)) return aliases;
    const next = { ...aliases };
    delete next[key];
    return next;
  }
  if (aliases[key] === cleanAlias) return aliases;
  return { ...aliases, [key]: cleanAlias };
}

export function formatDeviceLabel(rawName: string, alias: string, fallback = "InkCard"): string {
  return alias || rawName || fallback;
}

export function formatDeviceWithRaw(rawName: string, alias: string, fallback = "InkCard"): string {
  if (alias && rawName) return `${alias} (${rawName})`;
  return alias || rawName || fallback;
}
