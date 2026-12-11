import { requireGallerySlug } from "@/lib/access";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { createOrder, startCheckout } from "@/lib/orders";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { checkoutSchema } from "@/lib/validation";

type Ctx = { params: { slug: string } };

export const POST = handle(async (req: Request, { params }: Ctx) => {
  if (!rateLimit(`checkout:${clientIp(req)}`, 30, 60 * 60 * 1000).ok) {
    throw new HttpError(429, "Too many checkout attempts. Try again later.");
  }
  const { gallery } = await requireGallerySlug(params.slug);
  const input = await parseJson(req, checkoutSchema);
  const order = await createOrder(gallery, input);
  const url = await startCheckout(order, gallery);
  return json({ url, orderToken: order.token });
});
