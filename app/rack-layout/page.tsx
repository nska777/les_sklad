"use client";
import { RenameMaterial } from "@/components/rename-material";
import { MATERIAL_UNITS } from "@/lib/material-units";
import { CellQuantity } from "@/components/cell-quantity";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRightLeft, Boxes, History, Layers3, Loader2, MapPin, Pencil, Plus, QrCode, Rotate3D, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ProductBarcode } from "@/components/product-barcode";
import { RackThreeView } from "./rack-three-view";

type Rack = { id: string; name: string; code: string; rows: number; columns: number };
type Cell = { id: string; rackId: string; code: string; label: string; rowIndex: number; columnIndex: number; blocked: boolean; side: "front" | "back" };
type Stock = { productId: string; cellId: string; quantity: number; productName: string; sku: string; barcode: string; unit: string };
type Product = { id: string; name: string; sku: string; barcode: string; unit: string };
type Movement = { id: string; cellId: string; productId: string; type: string; quantity: number; operator: string; comment: string; createdAt: string; productName: string; unit: string };
type ApiResult = { racks: Rack[]; cells: Cell[]; stocks: Stock[]; products: Product[]; movements: Movement[]; error?: string };
type CellMode = "overview" | "add" | "move" | "correct" | "history";

const emptyData: ApiResult = { racks: [], cells: [], stocks: [], products: [], movements: [] };
const qty = (value: number) => value.toLocaleString("ru-RU", { maximumFractionDigits: 3 });

export default function RackLayoutPage() {
  const [data, setData] = useState<ApiResult>(emptyData);
  const [activeRackId, setActiveRackId] = useState("");
  const [side, setSide] = useState<"front" | "back">("front");
  const [selectedCell, setSelectedCell] = useState<Cell | null>(null);
  const [cellMode, setCellMode] = useState<CellMode>("overview");
  const [createOpen, setCreateOpen] = useState(false);
  const [editRack, setEditRack] = useState<Rack | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [operator, setOperator] = useState("Кладовщик");
  const [addProductId, setAddProductId] = useState("");
  const [addQuantity, setAddQuantity] = useState("");
  const [moveProductId, setMoveProductId] = useState("");
  const [moveCellId, setMoveCellId] = useState("");
  const [moveQuantity, setMoveQuantity] = useState("");
  const [correctProductId, setCorrectProductId] = useState("");
  const [correctQuantity, setCorrectQuantity] = useState("");
  const [correctUnit, setCorrectUnit] = useState("");
  const [correctReason, setCorrectReason] = useState("");
  const [locatorQuery, setLocatorQuery] = useState("");
  const [highlightCellId, setHighlightCellId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/rack-layout", { cache: "no-store" });
      const result = await response.json() as ApiResult;
      if (!response.ok) throw new Error(result.error || "Ошибка загрузки");
      setData(result);
      setActiveRackId((current) => result.racks.some((rack) => rack.id === current) ? current : result.racks[0]?.id || "");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось загрузить стеллажи");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const activeRack = data.racks.find((rack) => rack.id === activeRackId) || data.racks[0];
  const rackCells = useMemo(() => data.cells.filter((cell) => cell.rackId === activeRack?.id), [data.cells, activeRack?.id]);
  const hasBack = rackCells.some((cell) => cell.side === "back");
  const selectedStocks = selectedCell ? data.stocks.filter((stock) => stock.cellId === selectedCell.id) : [];
  const selectedHistory = selectedCell ? data.movements.filter((movement) => movement.cellId === selectedCell.id) : [];

  const locatorResults = useMemo(() => {
    const q = locatorQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return data.products
      .filter((product) => `${product.name} ${product.sku} ${product.barcode}`.toLowerCase().includes(q))
      .map((product) => ({ product, stocks: data.stocks.filter((stock) => stock.productId === product.id && stock.quantity > 0) }))
      .filter((row) => row.stocks.length)
      .slice(0, 8);
  }, [locatorQuery, data.products, data.stocks]);

  const locateCell = useCallback((cellId: string, open = false) => {
    const cell = data.cells.find((item) => item.id === cellId);
    if (!cell) return;
    setActiveRackId(cell.rackId);
    setSide(cell.side);
    setHighlightCellId(cell.id);
    if (open) {
      setSelectedCell(cell);
      setCellMode("overview");
    }
    window.setTimeout(() => document.getElementById("rack-3d-scene")?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  }, [data.cells]);

  useEffect(() => {
    if (!data.cells.length) return;
    const params = new URLSearchParams(window.location.search);
    const cellId = params.get("cell");
    const cellCode = params.get("cellCode");
    const productId = params.get("product");
    if (cellId && data.cells.some((cell) => cell.id === cellId)) return locateCell(cellId);
    if (cellCode) {
      const found = data.cells.find((cell) => cell.code.toLowerCase() === cellCode.toLowerCase());
      if (found) return locateCell(found.id);
    }
    if (productId) {
      const stock = data.stocks.find((item) => item.productId === productId && item.quantity > 0);
      if (stock) locateCell(stock.cellId);
    }
  }, [data.cells, data.stocks, locateCell]);

  const apiAction = async (body: Record<string, unknown>) => {
    const response = await fetch("/api/rack-layout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json() as { error?: string; rackId?: string };
    if (!response.ok) throw new Error(result.error || "Операция не выполнена");
    return result;
  };

  const resetCellForms = () => {
    setAddProductId(""); setAddQuantity("");
    setMoveProductId(""); setMoveCellId(""); setMoveQuantity("");
    setCorrectProductId(""); setCorrectQuantity(""); setCorrectReason("");
  };

  const openCell = (cell: Cell) => {
    setHighlightCellId(cell.id);
    setSelectedCell(cell);
    setCellMode("overview");
    resetCellForms();
  };

  const createRack = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      const result = await apiAction({ action: "createRack", name: form.get("name"), code: form.get("code"), rows: form.get("rows"), columns: form.get("columns"), twoSided: form.get("twoSided") === "on", operator });
      await load();
      if (result.rackId) setActiveRackId(result.rackId);
      setCreateOpen(false); setSide("front"); setHighlightCellId(null); toast.success("Стеллаж создан");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Ошибка создания"); }
    finally { setSaving(false); }
  };

  const updateRack = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!editRack) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await apiAction({ action: "updateRack", rackId: editRack.id, name: form.get("name"), code: form.get("code"), rows: form.get("rows"), columns: form.get("columns"), twoSided: form.get("twoSided") === "on", operator });
      await load(); setEditRack(null); setSide("front"); setHighlightCellId(null); toast.success("Стеллаж обновлён");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Ошибка редактирования"); }
    finally { setSaving(false); }
  };

  const deleteRack = async () => {
    if (!activeRack || !confirm(`Удалить стеллаж ${activeRack.name} (${activeRack.code})?`)) return;
    setSaving(true);
    try {
      const response = await fetch("/api/rack-layout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deleteRack", rackId: activeRack.id, operator }),
      });
      const result = await response.json() as { error?: string; hasStock?: boolean; positions?: number; totalQuantity?: number };

      if (response.ok) {
        await load();
        setSide("front");
        setHighlightCellId(null);
        toast.success("Стеллаж удалён");
        return;
      }

      if (response.status === 409 && result.hasStock) {
        const deleteWithContents = window.confirm(
          `В стеллаже есть материал: ${result.positions || 0} позиций.\n\nОК — удалить стеллаж вместе с содержимым (только администратор).\nОтмена — перейти к перемещению остатков.`
        );

        if (!deleteWithContents) {
          window.location.assign(`/transfer?rack=${encodeURIComponent(activeRack.id)}`);
          return;
        }

        const forceResponse = await fetch("/api/rack-layout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "deleteRack", rackId: activeRack.id, operator, force: true }),
        });
        const forceResult = await forceResponse.json() as { error?: string; removedPositions?: number };
        if (!forceResponse.ok) throw new Error(forceResult.error || "Не удалось удалить стеллаж вместе с содержимым");

        await load();
        setSide("front");
        setHighlightCellId(null);
        toast.success("Стеллаж удалён вместе с содержимым", { description: `Списано позиций: ${forceResult.removedPositions || 0}. История сохранена.` });
        return;
      }

      throw new Error(result.error || "Не удалось удалить стеллаж");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить");
    } finally { setSaving(false); }
  };

  const enableBack = async () => {
    if (!activeRack) return;
    setSaving(true);
    try { await apiAction({ action: "enableBackSide", rackId: activeRack.id, operator }); await load(); setSide("back"); toast.success("Задняя сторона создана"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Не удалось добавить заднюю сторону"); }
    finally { setSaving(false); }
  };

  const addStock = async () => {
    if (!selectedCell || !addProductId || Number(addQuantity) <= 0) return toast.error("Выберите материал и количество");
    setSaving(true);
    try {
      await apiAction({ action: "addStock", cellId: selectedCell.id, productId: addProductId, quantity: Number(addQuantity), operator });
      await load(); setAddProductId(""); setAddQuantity(""); setCellMode("overview"); toast.success("Материал добавлен в ячейку");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Не удалось добавить материал"); }
    finally { setSaving(false); }
  };

  const moveStock = async () => {
    if (!selectedCell || !moveProductId || !moveCellId || Number(moveQuantity) <= 0) return toast.error("Заполните материал, новую ячейку и количество");
    setSaving(true);
    try {
      await apiAction({ action: "moveStock", productId: moveProductId, fromCellId: selectedCell.id, toCellId: moveCellId, quantity: Number(moveQuantity), operator });
      await load(); setMoveProductId(""); setMoveCellId(""); setMoveQuantity(""); setCellMode("overview"); toast.success("Материал перемещён");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Не удалось переместить"); }
    finally { setSaving(false); }
  };

  const correctStock = async () => {
    if (!selectedCell || !correctProductId || (correctQuantity.trim() === "" || !Number.isFinite(Number(correctQuantity)) || Number(correctQuantity) < 0) || !correctReason.trim()) return toast.error("Укажите новое количество и причину");
    setSaving(true);
    try {
      if (correctUnit !== selectedStocks.find(p => p.productId === correctProductId)?.unit && !window.confirm("Изменить единицу учёта всего материала? Проверьте фактическое количество в новой единице.")) return;
      await apiAction({ action: "correctStock", productId: correctProductId, cellId: selectedCell.id, newQuantity: Number(correctQuantity), unit: correctUnit, oldUnit: selectedStocks.find(p => p.productId === correctProductId)?.unit, reason: correctReason, operator });
      await load(); setCorrectProductId(""); setCorrectQuantity(""); setCorrectReason(""); setCellMode("overview"); toast.success("Остаток скорректирован");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Не удалось скорректировать"); }
    finally { setSaving(false); }
  };

  return (
    <main className="min-h-screen px-3 py-4 text-[var(--foreground)] sm:px-5 lg:px-7">
      <div className="mx-auto max-w-[1750px] space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link href="/" className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline"><ArrowLeft size={16} /> Назад в склад</Link>
            <p className="eyebrow">Адресное хранение · 3D</p>
            <h1 className="page-title">Стеллажи склада</h1>
            <p className="page-description">Найдите материал — система сама откроет нужный стеллаж, сторону и подсветит ячейку.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input value={operator} onChange={(event) => setOperator(event.target.value)} className="w-44 bg-white/80" placeholder="Кладовщик" />
            <Button onClick={() => setCreateOpen(true)} className="accent-button"><Plus /> Создать стеллаж</Button>
            <div className="flex items-center gap-2 rounded-2xl border border-black/10 bg-white/70 px-4 py-3 text-sm shadow-sm"><Rotate3D size={20} className="text-blue-600" /><span>Вращение · масштаб · работа с ячейкой</span></div>
          </div>
        </div>

        <section className="panel overflow-visible p-3 sm:p-4">
          <div className="grid gap-4 xl:grid-cols-[minmax(320px,1fr)_2fr]">
            <div className="relative">
              <div className="mb-2 text-xs font-semibold uppercase tracking-[.14em] text-slate-500">Найти материал на складе</div>
              <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} /><Input value={locatorQuery} onChange={(event) => setLocatorQuery(event.target.value)} placeholder="Название, RL-код или штрихкод" className="pl-10" /></div>
              {locatorQuery.trim().length >= 2 && <div className="absolute left-0 right-0 top-[74px] z-30 max-h-80 overflow-y-auto rounded-2xl border border-black/10 bg-white p-2 shadow-xl">
                {locatorResults.length ? locatorResults.map(({ product, stocks }) => <div key={product.id} className="rounded-xl p-2 hover:bg-slate-50"><div className="font-semibold">{product.name}</div><div className="text-xs text-slate-500">{product.sku}</div><div className="mt-2 flex flex-wrap gap-1.5">{stocks.map((stock) => { const cell = data.cells.find((item) => item.id === stock.cellId); return cell ? <button key={stock.cellId} type="button" onClick={() => { locateCell(stock.cellId); setLocatorQuery(""); }} className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"><MapPin size={12} className="mr-1 inline" />{cell.code} · {qty(stock.quantity)} {stock.unit}</button> : null; })}</div></div>) : <div className="p-4 text-center text-sm text-slate-500">Размещённый материал не найден</div>}
              </div>}
            </div>
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-[.14em] text-slate-500">Стеллажи</div>
              <div className="flex gap-2 overflow-x-auto pb-1">{data.racks.map((rack) => { const cells = data.cells.filter((cell) => cell.rackId === rack.id); const occupied = new Set(data.stocks.filter((stock) => cells.some((cell) => cell.id === stock.cellId)).map((stock) => stock.cellId)).size; return <button key={rack.id} type="button" onClick={() => { setActiveRackId(rack.id); setSide("front"); setHighlightCellId(null); }} className={`min-w-[190px] cursor-pointer rounded-2xl border px-4 py-3 text-left transition ${activeRack?.id === rack.id ? "border-blue-500 bg-blue-600 text-white shadow-lg shadow-blue-200" : "border-black/10 bg-white/80 hover:border-blue-300 hover:bg-blue-50"}`}><div className="text-xs opacity-70">{rack.code}</div><div className="mt-1 truncate font-bold">{rack.name}</div><div className="mt-2 text-xs opacity-75">{rack.rows} полок · {rack.columns} мест · занято {occupied}</div></button>; })}</div>
            </div>
          </div>
        </section>

        {loading ? <div className="panel flex min-h-[560px] items-center justify-center"><Loader2 className="animate-spin" /></div> : !activeRack ? <div className="panel p-12 text-center text-slate-500">Стеллажей пока нет</div> : <section id="rack-3d-scene" className="panel overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-black/10 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-slate-500"><Layers3 size={15} /> Стеллаж {activeRack.code}</div><h2 className="mt-1 text-2xl font-bold">{activeRack.name}</h2><p className="mt-1 text-sm text-slate-500">{activeRack.rows} полок · {activeRack.columns} ячеек на стороне · {hasBack ? "двухсторонний" : "односторонний"}</p></div>
            <div className="flex flex-wrap items-center gap-2"><div className="rounded-xl border border-black/10 bg-slate-100 p-1"><button type="button" onClick={() => setSide("front")} className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold ${side === "front" ? "bg-white text-blue-700 shadow" : "text-slate-500"}`}>Лицевая</button><button type="button" disabled={!hasBack} onClick={() => setSide("back")} className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold ${side === "back" ? "bg-white text-blue-700 shadow" : "text-slate-500 disabled:opacity-40"}`}>Задняя</button></div>{highlightCellId && <Button variant="outline" onClick={() => setHighlightCellId(null)}>Снять подсветку</Button>}{!hasBack && <Button disabled={saving} variant="outline" onClick={() => void enableBack()}><Plus /> Задняя сторона</Button>}<Button variant="outline" onClick={() => setEditRack(activeRack)}><Pencil /> Изменить</Button><Button variant="outline" className="text-red-600" onClick={() => void deleteRack()}><Trash2 /> Удалить</Button></div>
          </div>
          <div className="p-3 sm:p-5"><RackThreeView rack={activeRack} cells={rackCells} stocks={data.stocks} side={side} onCellClick={openCell} highlightCellId={highlightCellId} /></div>
        </section>}
      </div>

      <RackFormDialog open={createOpen} onOpenChange={setCreateOpen} title="Новый стеллаж" submitText="Создать стеллаж" saving={saving} onSubmit={createRack} />
      <RackFormDialog open={!!editRack} onOpenChange={(open) => !open && setEditRack(null)} title="Редактировать стеллаж" submitText="Сохранить" saving={saving} rack={editRack || undefined} hasBack={editRack ? data.cells.some((cell) => cell.rackId === editRack.id && cell.side === "back") : false} onSubmit={updateRack} />

      <Dialog open={!!selectedCell} onOpenChange={(open) => { if (!open) { setSelectedCell(null); setCellMode("overview"); resetCellForms(); } }}>
        <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-3xl">
          {selectedCell && <>
            <DialogHeader><DialogTitle>Ячейка {selectedCell.code}</DialogTitle><DialogDescription>{selectedCell.side === "front" ? "Лицевая" : "Задняя"} сторона · полка {selectedCell.rowIndex + 1} · место {String.fromCharCode(65 + selectedCell.columnIndex)}</DialogDescription></DialogHeader>
            <div className="mt-4 grid gap-4 sm:grid-cols-[150px_1fr]"><div className="flex flex-col items-center justify-center rounded-2xl border bg-white p-3"><QRCodeSVG value={selectedCell.code} size={116} /><b className="mt-2 font-mono text-sm">{selectedCell.code}</b></div><div className="grid gap-3 sm:grid-cols-3"><div className="rounded-2xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Позиций</div><b className="mt-1 block text-2xl">{selectedStocks.length}</b></div><div className="rounded-2xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Операций</div><b className="mt-1 block text-2xl">{selectedHistory.length}</b></div><div className="rounded-2xl bg-slate-50 p-4"><div className="text-xs text-slate-500">Статус</div><b className="mt-1 block text-lg">{selectedStocks.length ? "Занята" : "Свободна"}</b></div></div></div>
            <div className="mt-5 flex flex-wrap gap-2"><Button size="sm" variant={cellMode === "overview" ? "default" : "outline"} onClick={() => setCellMode("overview")}><Boxes /> Содержимое</Button><Button size="sm" variant={cellMode === "add" ? "default" : "outline"} onClick={() => setCellMode("add")}><Plus /> Добавить</Button><Button size="sm" variant={cellMode === "move" ? "default" : "outline"} disabled={!selectedStocks.length} onClick={() => setCellMode("move")}><ArrowRightLeft /> Переместить</Button><Button size="sm" variant={cellMode === "correct" ? "default" : "outline"} disabled={!selectedStocks.length} onClick={() => setCellMode("correct")}><SlidersHorizontal /> Корректировать</Button><Button size="sm" variant={cellMode === "history" ? "default" : "outline"} onClick={() => setCellMode("history")}><History /> История</Button></div>
            {cellMode === "overview" && <section className="mt-4"><div className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">Содержимое ячейки</div>{selectedStocks.length ? <div className="space-y-2">{selectedStocks.map((stock) => <div key={stock.productId} className="rounded-xl border bg-slate-50 p-4"><div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-center"><div className="flex min-w-0 items-start gap-3"><Boxes size={18} className="mt-0.5 shrink-0 text-blue-600" /><div className="min-w-0"><div className="font-semibold">{stock.productName} <RenameMaterial id={stock.productId} name={stock.productName} refresh={load}/></div><div className="mt-1 text-xs text-slate-500">RL-код</div><div className="font-mono text-sm font-semibold text-slate-700">{stock.sku}</div></div></div><ProductBarcode value={stock.barcode || stock.sku} compact className="w-full" /><b className="text-base sm:text-right">{qty(stock.quantity)} {stock.unit}</b></div></div>)}</div> : <div className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">Ячейка свободна. Нажмите «Добавить», чтобы разместить материал.</div>}</section>}
            {cellMode === "add" && <section className="mt-4 rounded-2xl border p-4"><h3 className="font-bold">Добавить материал в эту ячейку</h3><div className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px]"><NativeSelect value={addProductId} onChange={(event) => setAddProductId(event.target.value)}><NativeSelectOption value="">Выберите материал</NativeSelectOption>{data.products.map((product) => <NativeSelectOption key={product.id} value={product.id}>{product.name} · {product.sku}</NativeSelectOption>)}</NativeSelect><CellQuantity key={addProductId} unit={data.products.find(p => p.id === addProductId)?.unit} value={addQuantity} onChange={setAddQuantity} allowZero={false} /></div><Button className="accent-button mt-4" disabled={saving || !addProductId || Number(addQuantity) <= 0} onClick={() => void addStock()}>{saving ? <Loader2 className="animate-spin" /> : <Plus />} Добавить в {selectedCell.code}</Button></section>}
            {cellMode === "move" && <section className="mt-4 rounded-2xl border p-4"><h3 className="font-bold">Переместить из {selectedCell.code}</h3><div className="mt-4 grid gap-3 sm:grid-cols-2"><div><Label>Материал</Label><NativeSelect className="mt-2 w-full" value={moveProductId} onChange={(event) => { setMoveProductId(event.target.value); setMoveQuantity(""); }}><NativeSelectOption value="">Выберите</NativeSelectOption>{selectedStocks.map((stock) => <NativeSelectOption key={stock.productId} value={stock.productId}>{stock.productName} · доступно {qty(stock.quantity)}</NativeSelectOption>)}</NativeSelect></div><div><Label>Новая ячейка</Label><NativeSelect className="mt-2 w-full" value={moveCellId} onChange={(event) => setMoveCellId(event.target.value)}><NativeSelectOption value="">Выберите</NativeSelectOption>{data.cells.filter((cell) => !cell.blocked && cell.id !== selectedCell.id).map((cell) => <NativeSelectOption key={cell.id} value={cell.id}>{cell.code}</NativeSelectOption>)}</NativeSelect></div><div><Label>Количество</Label><CellQuantity key={moveProductId} unit={selectedStocks.find(p => p.productId === moveProductId)?.unit} value={moveQuantity} onChange={setMoveQuantity} allowZero={false} /></div></div><Button className="mt-4" disabled={saving || !moveProductId || !moveCellId || Number(moveQuantity) <= 0} onClick={() => void moveStock()}><ArrowRightLeft /> Переместить</Button></section>}
            {cellMode === "correct" && <section className="mt-4 rounded-2xl border border-orange-200 bg-orange-50/40 p-4"><h3 className="font-bold">Корректировка фактического остатка</h3><p className="mt-1 text-sm text-slate-600">История не стирается: система запишет разницу отдельным движением и сохранит причину.</p><div className="mt-4 grid items-start gap-3 sm:grid-cols-2"><div className="grid min-w-0 gap-2"><Label className="leading-5">Материал</Label><NativeSelect className="!h-11 w-full !rounded-xl" value={correctProductId} onChange={(event) => { const id = event.target.value; setCorrectProductId(id); const stock = selectedStocks.find((item) => item.productId === id); setCorrectQuantity(stock ? String(stock.quantity) : ""); setCorrectUnit(stock?.unit || ""); }}><NativeSelectOption value="">Выберите</NativeSelectOption>{selectedStocks.map((stock) => <NativeSelectOption key={stock.productId} value={stock.productId}>{stock.productName} · сейчас {qty(stock.quantity)}</NativeSelectOption>)}</NativeSelect></div><div className="grid min-w-0 gap-2"><Label className="leading-5">Новое фактическое количество</Label><div className="flex items-center gap-2"><Input className="!h-11 min-w-0 flex-1 !rounded-xl" type="number" min="0" step="any" value={correctQuantity} onChange={e => setCorrectQuantity(e.target.value)} /><NativeSelect className="!h-11 shrink-0 !rounded-xl !border-input !shadow-sm" aria-label="Единица измерения" value={correctUnit} onChange={e => setCorrectUnit(e.target.value)}><NativeSelectOption value="">Ед.</NativeSelectOption>{Array.from(new Set([...MATERIAL_UNITS, ...(correctUnit ? [correctUnit] : [])])).map(u => <NativeSelectOption key={u} value={u}>{u}</NativeSelectOption>)}</NativeSelect></div>{correctUnit && correctUnit !== selectedStocks.find(p => p.productId === correctProductId)?.unit && <p className="mt-2 text-xs text-orange-700">Единица изменится для всего материала. Число укажите в новой единице. Если материал есть в других ячейках или открытых документах, изменение будет заблокировано.</p>}</div><div className="sm:col-span-2"><Label>Причина *</Label><Input className="mt-2" value={correctReason} onChange={(event) => setCorrectReason(event.target.value)} placeholder="Например: пересчёт, ошибка при размещении, недостача" /></div></div><Button className="mt-4" disabled={saving || !correctProductId || (correctQuantity.trim() === "" || !Number.isFinite(Number(correctQuantity)) || Number(correctQuantity) < 0) || !correctReason.trim()} onClick={() => void correctStock()}><SlidersHorizontal /> Сохранить корректировку</Button></section>}
            {cellMode === "history" && <section className="mt-4"><div className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">История этой ячейки</div>{selectedHistory.length ? <div className="space-y-2">{selectedHistory.map((movement) => <div key={movement.id} className="rounded-xl border bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><b>{movement.type}</b><div className="text-sm text-slate-600">{movement.productName}</div></div><div className={`font-bold ${movement.quantity < 0 ? "text-red-600" : "text-emerald-700"}`}>{movement.quantity > 0 ? "+" : ""}{qty(movement.quantity)} {movement.unit}</div></div><div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-500"><span>{movement.operator}{movement.comment ? ` · ${movement.comment}` : ""}</span><span>{new Date(movement.createdAt.replace(" ", "T") + "Z").toLocaleString("ru-RU")}</span></div></div>)}</div> : <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Операций по этой ячейке пока нет.</div>}</section>}
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-900"><MapPin size={16} />QR относится именно к этому физическому месту.</div>
            <DialogFooter><Button variant="outline" onClick={() => setSelectedCell(null)}>Закрыть</Button></DialogFooter>
          </>}
        </DialogContent>
      </Dialog>
    </main>
  );
}

function RackFormDialog({ open, onOpenChange, title, submitText, saving, rack, hasBack = false, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; submitText: string; saving: boolean; rack?: Rack; hasBack?: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><form onSubmit={onSubmit}><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>Модель строится автоматически. На обеих сторонах используется одинаковое число полок и ячеек.</DialogDescription></DialogHeader><div className="mt-5 grid gap-4 sm:grid-cols-2"><div className="sm:col-span-2"><Label>Название</Label><Input name="name" required defaultValue={rack?.name || ""} placeholder="Например, Основной стеллаж" className="mt-2" /></div><div><Label>Код</Label><Input name="code" required defaultValue={rack?.code || ""} placeholder="R023" className="mt-2" /></div><div className="flex items-end"><label className="flex h-10 w-full cursor-pointer items-center gap-3 rounded-xl border border-black/10 bg-white px-3"><input type="checkbox" name="twoSided" defaultChecked={hasBack} /><span className="text-sm font-semibold">Двухсторонний</span></label></div><div><Label>Полок</Label><Input name="rows" type="number" min="1" max="12" required defaultValue={rack?.rows || 4} className="mt-2" /></div><div><Label>Ячеек на полке</Label><Input name="columns" type="number" min="1" max="12" required defaultValue={rack?.columns || 4} className="mt-2" /></div></div><div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">Лицевая: R0231A, R0231B… · задняя: R023-B-1A, R023-B-1B…</div><DialogFooter className="mt-6"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button><Button disabled={saving} className="accent-button">{saving ? <Loader2 className="animate-spin" /> : <Plus />}{submitText}</Button></DialogFooter></form></DialogContent></Dialog>;
}
