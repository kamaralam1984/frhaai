import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <AuthForm
      title="Choose a new password"
      description="Pick a password you don’t use anywhere else."
      fields={[
        { id: "password", label: "New password", type: "password", autoComplete: "new-password", hint: "At least 10 characters." },
        { id: "confirm", label: "Confirm new password", type: "password", autoComplete: "new-password" },
      ]}
      submitLabel="Update password"
      footer={<Link href="/login" className="text-accent underline-offset-4 hover:underline">Back to sign in</Link>}
    />
  );
}
