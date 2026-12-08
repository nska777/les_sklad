"use client";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
export function RenameMaterial({id,name,department=false,refresh}:{id:string;name:string;department?:boolean;refresh:()=>unknown}) {
 const [busy,setBusy]=useState(false);
 async function rename(){
  const value=window.prompt("Новое название материала (изменится во всех ячейках и документах склада)",name);
  if(value===null || !value.trim() || value.trim()===name)return;
  setBusy(true);
  try{
   const r=await fetch("/api/materials/rename",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,oldName:name,name:value.trim(),department})});
   const result=await r.json() as {error?:string};
   if(!r.ok)throw Error(result.error || "Не удалось переименовать");
   toast.success("Название изменено"); await refresh();
  }catch(e){toast.error(e instanceof Error?e.message:"Ошибка переименования");}finally{setBusy(false);}
 }
 return <button type="button" disabled={busy} title="Переименовать материал" aria-label="Переименовать материал" className="inline-flex align-middle rounded-md p-1 text-slate-500 hover:bg-blue-50 hover:text-blue-700" onClick={e=>{e.stopPropagation();void rename();}}><Pencil size={15}/></button>;
}
