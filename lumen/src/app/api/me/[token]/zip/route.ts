import { zipDownload } from "@/lib/clientActions";
import { requireGuest } from "@/lib/guest";
import { handle } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 300;

type Ctx = { params: { token: string } };

export const GET = handle(async (req: Request, { params }: Ctx) => {
  const { scope } = await requireGuest(params.token);
  return zipDownload(scope, req);
});
