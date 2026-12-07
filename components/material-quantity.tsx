"use client";
import { Input } from "@/components/ui/input";
import { secondaryUnit } from "@/lib/material-units";
export function MaterialQuantity({ unit, value, onChange, name, max, required }: { unit?: string; value: string; onChange: (v: string) => void; name?: string; max?: number; required?: boolean }) {
  const secondary = secondaryUnit(unit);
  const amount = Number(value);
  return <div className="grid gap-2">
    <div className="flex items-center gap-2"><Input name={name} type="number" min="0.001" step="any" max={max} required={required} value={value} onChange={e => onChange(e.target.value)} placeholder="Количество"/><span className="shrink-0 text-sm">{unit || "ед."}</span></div>
    {secondary && <div className="flex items-center gap-2"><Input aria-label={`Количество в ${secondary.label}`} type="number" min="0" step="any" value={value === "" || !Number.isFinite(amount) ? "" : String(Number((amount * secondary.factor).toPrecision(12)))} onChange={e => onChange(e.target.value === "" ? "" : String(Number(e.target.value) / secondary.factor))}/><span className="shrink-0 text-sm">{secondary.label}</span></div>}
    {secondary && <p className="text-xs text-slate-500">Два способа ввода одного количества, не суммируются.</p>}
  </div>;
}
