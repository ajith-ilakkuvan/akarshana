import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { handle, json, parseJson } from "@/lib/http";
import { productSchema } from "@/lib/validation";

export const POST = handle(async (req: Request) => {
  const studioId = await requireStudioApi();
  const input = await parseJson(req, productSchema);
  const product = await db.printProduct.create({ data: { ...input, studioId } });
  return json(product, { status: 201 });
});
