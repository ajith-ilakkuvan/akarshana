import { ProductsEditor } from "@/components/studio/ProductsEditor";
import { StudioSettingsForm } from "@/components/studio/StudioSettingsForm";
import { requireStudioPage } from "@/lib/auth";
import { FEATURES } from "@/lib/config";
import { db } from "@/lib/db";
import { currency } from "@/lib/env";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const studio = await requireStudioPage();
  const products = !FEATURES.prints ? [] : await db.printProduct.findMany({ where: { studioId: studio.id }, orderBy: [{ priceCents: "asc" }, { createdAt: "asc" }] });
  return (
    <div className="space-y-12">
      <div>
        <p className="eyebrow">Studio</p>
        <h1 className="mt-2 font-serif text-4xl tracking-tight">Settings</h1>
      </div>
      <section className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <div>
          <h2 className="font-serif text-2xl">Studio profile</h2>
          <p className="mt-1 text-sm text-ink-soft">Shown to clients on every gallery.</p>
        </div>
        <div className="card p-6 sm:p-8">
          <StudioSettingsForm initial={{ name: studio.name, watermarkText: studio.watermarkText }} email={studio.email} />
        </div>
      </section>
      {FEATURES.prints && (
      <section className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <div>
          <h2 className="font-serif text-2xl">Price list</h2>
          <p className="mt-1 text-sm text-ink-soft">Print products clients can order from any gallery. Prices are always taken from here at checkout.</p>
        </div>
        <ProductsEditor
          currency={currency()}
          products={products.map((p) => ({ id: p.id, name: p.name, priceCents: p.priceCents, active: p.active }))}
        />
      </section>
      )}
    </div>
  );
}
