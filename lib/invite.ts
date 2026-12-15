export const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function invite(value: unknown) {
  if (typeof value !== "string" || !/^[a-zA-Z2-9]{6}$/.test(value)) return "";
  const code = value.toUpperCase();
  return [...code].every((c) => alphabet.includes(c)) ? code : "";
}
