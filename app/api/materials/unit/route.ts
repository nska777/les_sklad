import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { products, activityLogs } from "@/db/schema";
import { MATERIAL_UNITS } from "@/lib/material-units";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  if (request.headers.get("x-warehouse-role") !== "admin") return Response.json({error:"Только для администратора"},{status:403});
  try {
    const b = await request.json() as {
      confirmed?: boolean;
      productId?: string;
      oldUnit?: string;
      unit?: string;
    };
    if (!b || typeof b.unit !== "string") {
      return Response.json({error:"Некорректные данные"},{status:400});
    }
    const { productId, oldUnit, unit } = b;
    if (b.confirmed !== true || typeof productId !== "string" || typeof oldUnit !== "string" || !MATERIAL_UNITS.some(u => u === unit)) return Response.json({error:"Подтвердите единицу"},{status:400});
    const db = await getDb();
    const result = await db.transaction(async tx => {
      const [p] = await tx.update(products).set({unit:unit}).where(and(eq(products.id,productId),eq(products.unit,oldUnit))).returning();
      if (!p) return false;
      await tx.insert(activityLogs).values({id:crypto.randomUUID(),action:"Исправление единицы",entityType:"Материал",entityId:p.id,entityName:p.name,details:`${b.oldUnit} → ${b.unit}; без пересчёта, подтверждено администратором`,operator:decodeURIComponent(request.headers.get("x-warehouse-user") || "Администратор")});
      return true;
    });
    return result ? Response.json({ok:true}) : Response.json({error:"Карточка изменилась, обновите страницу"},{status:409});
  } catch {return Response.json({error:"Не удалось изменить единицу"},{status:500});}
}
