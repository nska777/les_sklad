import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { products, departmentProducts, activityLogs } from "@/db/schema";
export async function POST(request:Request){
 if(request.headers.get("x-warehouse-role")!=="admin")return Response.json({error:"Переименование доступно администратору"},{status:403});
 try{
 const b=await request.json() as {id?:string;oldName?:string;name?:string;department?:boolean};
 if(!b || typeof b.id!=="string" || typeof b.oldName!=="string" || typeof b.name!=="string" || !b.name.trim() || b.name.trim().length>500)return Response.json({error:"Укажите корректное название"},{status:400});
 const {id,oldName}=b;const name=b.name.trim();
 const db=await getDb();
 const ok=await db.transaction(async tx=>{
 const rows=b.department===true?await tx.update(departmentProducts).set({name}).where(and(eq(departmentProducts.id,id),eq(departmentProducts.name,oldName))).returning():await tx.update(products).set({name}).where(and(eq(products.id,id),eq(products.name,oldName))).returning();
 if(!rows.length)return false;
 await tx.insert(activityLogs).values({id:crypto.randomUUID(),action:"Переименование",entityType:"Материал",entityId:id,entityName:name,details:oldName+" → "+name,operator:decodeURIComponent(request.headers.get("x-warehouse-user")||"Администратор")});
 return true;
 });
 return ok?Response.json({ok:true}):Response.json({error:"Карточка изменилась. Обновите страницу."},{status:409});
 }catch{return Response.json({error:"Не удалось переименовать материал"},{status:500});}
}
