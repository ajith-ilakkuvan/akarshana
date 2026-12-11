import { AuthForm } from "../AuthForm";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="font-serif text-3xl tracking-tight">Welcome back</h1>
      <p className="mb-7 mt-2 text-sm text-ink-soft">Sign in to your studio.</p>
      <AuthForm mode="login" />
    </>
  );
}
