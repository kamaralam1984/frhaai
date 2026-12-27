import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage() {
  return (
    <AuthForm
      title="Sign in"
      description="Welcome back. Sign in to sync your settings across devices."
      fields={[
        { id: "email", label: "Email", type: "email", autoComplete: "email" },
        { id: "password", label: "Password", type: "password", autoComplete: "current-password" },
      ]}
      submitLabel="Sign in"
      footer={
        <div className="grid gap-2">
          <Link href="/forgot-password" className="text-accent underline-offset-4 hover:underline">Forgot password?</Link>
          <p>New here? <Link href="/register" className="font-medium text-accent underline-offset-4 hover:underline">Create an account</Link></p>
        </div>
      }
    />
  );
}
