import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default function RegisterPage() {
  return (
    <AuthForm
      title="Create an account"
      description="Optional. An account lets you keep calibration and settings in sync between devices."
      fields={[
        { id: "name", label: "Name", type: "text", autoComplete: "name" },
        { id: "email", label: "Email", type: "email", autoComplete: "email" },
        { id: "password", label: "Password", type: "password", autoComplete: "new-password", hint: "At least 10 characters." },
      ]}
      submitLabel="Create account"
      footer={<p>Already have an account? <Link href="/login" className="font-medium text-accent underline-offset-4 hover:underline">Sign in</Link></p>}
    />
  );
}
