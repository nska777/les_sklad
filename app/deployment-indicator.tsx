"use client";
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
type Status = { state: "current" | "pending" | "building" | "failed" | "unknown"; current: string | null; target: string | null; updatedAt: string | null };
const labels = {current:"Система обновлена",pending:"Доступно обновление",building:"Устанавливается обновление",failed:"Ошибка обновления",unknown:"Статус не подтверждён"};
const colors = {current:"bg-emerald-500",pending:"bg-amber-500",building:"bg-blue-500 animate-pulse",failed:"bg-red-500",unknown:"bg-slate-400"};
export function DeploymentIndicator() {
  const [status,setStatus] = useState<Status | null>(null);
  const [open,setOpen] = useState(false);
  const [loaded,setLoaded] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const r = await fetch("/api/resilience/deployment",{cache:"no-store"});
        if (!r.ok) throw Error();
        const s = await r.json() as Status;
        if (alive) {setStatus(s); if(s.current) setLoaded(old => old || s.current);}
      } catch {if(alive) setStatus(old => old ? {...old,state:"unknown"} : {state:"unknown",current:null,target:null,updatedAt:null});}
    };
    void poll();
    const timer = window.setInterval(poll,15000);
    return () => {alive=false; window.clearInterval(timer);};
  },[]);
  const state = status?.state || "unknown";
  const changed = !!loaded && !!status?.current && loaded !== status.current;
  return <div className="absolute bottom-0 left-14">
    <button type="button" onClick={()=>setOpen(v=>!v)} className="flex h-11 items-center gap-2 whitespace-nowrap rounded-full border bg-white px-3 text-xs font-semibold shadow-lg" aria-label="Статус обновления" title={labels[state]}><span className={`h-2.5 w-2.5 rounded-full ${colors[state]}`}/><span>{changed ? "Обновите страницу" : labels[state]}</span></button>
    {open && <div className="absolute bottom-14 left-0 w-60 rounded-xl border bg-white p-3 text-sm shadow-xl">
      <div className="font-bold">{labels[state]}</div>
      <div className="mt-2 text-xs text-slate-600">Установлено: {status?.current?.slice(0,7) || "—"}</div>
      <div className="text-xs text-slate-600">GitHub: {status?.target?.slice(0,7) || "—"}</div>
      <div className="text-xs text-slate-600">Последняя отметка: {status?.updatedAt ? new Date(status.updatedAt).toLocaleString("ru-RU") : "—"}</div>
      {state==="failed" && <p className="mt-2 text-xs">Проверьте журнал деплоя. Последняя успешная версия указана выше.</p>}
      <button type="button" onClick={()=>window.location.reload()} className="mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"><RefreshCw size={14}/> Обновить страницу</button>
    </div>}
  </div>;
}
