"use client";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { secondaryUnit } from "@/lib/material-units";
export function CellQuantity({ unit, value, onChange, allowZero = false }: { unit?: string; value: string; onChange: (value: string) => void; allowZero?: boolean }) {
  const [alternate, setAlternate] = useState(false);
  const secondary = secondaryUnit(unit);
  const factor = alternate && secondary ? secondary.factor : 1;
  const shown = value === "" ? "" : factor === 1 ? value : String(Number((Number(value) * factor).toPrecision(12)));
  return <div className="grid gap-2">
    <div className="flex items-center gap-2">
      <Input aria-label="Количество" type="number" step="any" min={allowZero ? 0 : undefined} required value={shown} onChange={e => onChange(e.target.value === "" ? "" : factor === 1 ? e.target.value : String(Number(e.target.value) / factor))} />
      <select aria-label="Единица измерения" className="h-10 rounded-md border bg-white px-2 text-sm" value={factor === 1 ? "base" : "alternate"} onChange={e => setAlternate(e.target.value === "alternate")}>
        <option value="base">{unit || "ед."}</option>
        {secondary && <option value="alternate">{secondary.label}</option>}
      </select>
    </div>
    {factor !== 1 && value !== "" && <p className="text-xs text-slate-500">В учёте: {value} {unit}</p>}
    {unit && !secondary && <p className="text-xs text-slate-500">Единица из карточки материала. Ошибочную единицу исправляет администратор в разделе материалов.</p>}
  </div>;
}
