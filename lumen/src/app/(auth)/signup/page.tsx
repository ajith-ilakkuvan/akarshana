import { AuthForm } from "../AuthForm";

export const metadata = { title: "Create your studio" };

export default function SignupPage() {
  return (
    <>
      <h1 className="font-serif text-3xl tracking-tight">Create your studio</h1>
      <p className="mb-7 mt-2 text-sm text-ink-soft">Deliver your first gallery in minutes.</p>
      <AuthForm mode="signup" />
    </>
  );
}
