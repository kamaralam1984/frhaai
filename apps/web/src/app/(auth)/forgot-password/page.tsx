import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthForm
      title="Reset your password"
      description="Enter your email and we’ll send you a link to choose a new password."
      fields={[{ id: "email", label: "Email", type: "email", autoComplete: "email" }]}
      submitLabel="Send reset link"
      footer={<Link href="/login" className="text-accent underline-offset-4 hover:underline">Back to sign in</Link>}
    />
  );
}
