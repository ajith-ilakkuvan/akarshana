import { submitSelection } from "@/lib/clientActions";
import { requireGuest } from "@/lib/guest";
import { handle } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: { token: string } };

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const { scope } = await requireGuest(params.token);
  return submitSelection(scope, req);
});
