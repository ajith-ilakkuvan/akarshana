import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { getStudioId } from "@/lib/auth";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getStudioId()) redirect("/studio");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-12">
      <Logo className="mb-10" />
      <div className="card w-full max-w-sm p-8 shadow-sm">{children}</div>
    </main>
  );
}
