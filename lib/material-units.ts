export const MATERIAL_UNITS = ["шт.", "кг", "г", "мл", "см", "мм", "м", "п.м", "м²", "л", "компл.", "лист", "рулон", "упак."] as const;
export function secondaryUnit(unit?: string) {
  const u = (unit || "").trim().toLowerCase().replace(/\./g, "");
  if (u === "кг") return { label: "г", factor: 1000 };
  if (u === "м" || u === "пм") return { label: "см", factor: 100 };
  if (u === "л") return { label: "мл", factor: 1000 };
  return null;
}
