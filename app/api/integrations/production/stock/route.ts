import { createHash, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const scopes = {
  hardware: "hardware:snapshot",
  paint: "department:paint:snapshot",
  ldsp: "department:ldsp:snapshot",
  semi: "department:semi:snapshot",
} as const;
type Warehouse = keyof typeof scopes;
type RecordData = Record<string, unknown>;

function authorized(req: NextRequest): boolean {
  const expected = process.env.RL_PRODUCTION_READ_TOKEN;
  if (!expected || expected.length < 32) return false;
  const supplied = req.headers.get("authorization") ?? "";
  if (!supplied.startsWith("Bearer ")) return false;
  const actual = supplied.slice(7);
  if (!actual || actual.length > 512) return false;
  const a = createHash("sha256").update(actual).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function asRecords(value: unknown): RecordData[] {
  return Array.isArray(value)
    ? value.filter((item): item is RecordData => Boolean(item) && typeof item === "object" && !Array.isArray(item))
    : [];
}

function isArchived(row: RecordData | undefined) {
  return row?.archived === true || row?.archived === 1;
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return reply({ error: "Unauthorized" }, 401);
  const warehouse = req.nextUrl.searchParams.get("warehouse") ?? "";
  if (!Object.prototype.hasOwnProperty.call(scopes, warehouse)) {
    return reply({ error: "Invalid warehouse" }, 400);
  }
  const code = warehouse as Warehouse;
  // Direct read-only SQLite connection: this route does not initialize, migrate,
  // or modify the warehouse database or trigger background synchronization.
  const dataDir = process.env.LOCAL_WAREHOUSE_DATA_DIR ||
    (process.env.NODE_ENV === "production" ? "/opt/russian-forest-sklad/data" : join(process.cwd(), "data"));
  const dbPath = process.env.LOCAL_WAREHOUSE_DB || join(dataDir, "warehouse-local.sqlite");
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const row = db.prepare("SELECT payload, updated_at FROM local_snapshots WHERE scope = ?")
      .get(scopes[code]) as { payload: string; updated_at: string } | undefined;
    if (!row) return reply({ error: "Snapshot unavailable", warehouse: code }, 503);

    const payload: unknown = JSON.parse(row.payload);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return reply({ error: "Invalid snapshot" }, 503);
    }
    const snapshot = payload as RecordData;
    const products = asRecords(snapshot.products);
    const stocks = asRecords(snapshot.stocks);
    const cells = asRecords(snapshot.cells);
    const racks = asRecords(snapshot.racks);
    const productById = new Map(products.map(p => [String(p.id), p]));
    const cellById = new Map(cells.map(c => [String(c.id), c]));
    const rackById = new Map(racks.map(r => [String(r.id), r]));
    const items = stocks.flatMap(stock => {
      const quantity = Number(stock.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) return [];
      const product = productById.get(String(stock.productId));
      const cell = cellById.get(String(stock.cellId));
      const rack = cell ? rackById.get(String(cell.rackId)) : undefined;
      if (!product || isArchived(product) || (rack && isArchived(rack))) return [];
      return [{
        productId: product.id,
        name: product.name ?? "",
        sku: product.sku ?? "",
        barcode: product.barcode ?? "",
        category: product.category ?? "",
        unit: product.unit ?? "",
        minStock: product.minStock ?? 0,
        quantity,
        updatedAt: stock.updatedAt ?? null,
        cellCode: cell?.code ?? "Ожидает размещения",
        rackCode: rack?.code ?? "",
        rackName: rack?.name ?? "",
      }];
    });
    return reply({
      warehouse: code,
      source: "sqlite-snapshot",
      snapshotUpdatedAt: row.updated_at,
      stale: Date.now() - Date.parse(row.updated_at) > 60 * 60 * 1000,
      items,
    });
  } catch {
    return reply({ error: "Warehouse data unavailable" }, 503);
  } finally {
    db?.close();
  }
}
