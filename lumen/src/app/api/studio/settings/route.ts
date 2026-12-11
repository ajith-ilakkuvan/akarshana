import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { handle, json, parseJson } from "@/lib/http";
import { settingsSchema } from "@/lib/validation";

export const PATCH = handle(async (req: Request) => {
  const studioId = await requireStudioApi();
  const input = await parseJson(req, settingsSchema);
  await db.studio.update({ where: { id: studioId }, data: input });
  return json({ ok: true });
});
