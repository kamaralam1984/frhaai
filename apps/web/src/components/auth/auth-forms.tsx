"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { authClient } from "@/lib/auth-client";
import { safeNext } from "@/lib/safe-next";

function Shell({ title, description, children, footer }: { title: string; description: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-3xl font-semibold text-fg">{title}</h1>
      <p className="mt-2 text-muted">{description}</p>
      <div className="mt-6">{children}</div>
      {footer && <div className="mt-8 text-center text-sm text-muted">{footer}</div>}
    </div>
  );
}

function ErrorText({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <p role="alert" className="rounded-[var(--radius-control)] bg-error-soft px-3 py-2 text-sm text-error-text">{msg}</p>;
}

function GuestNote() {
  return (
    <p className="mt-4 text-center text-sm text-muted">
      Accounts are optional. <Link href="/dashboard" className="font-medium text-accent underline underline-offset-4">Continue as guest</Link>
    </p>
  );
}

const friendly = (m?: string) =>
  !m
    ? "Something went wrong. Please try again."
    : /not configured/i.test(m)
      ? "Accounts aren't available on this server yet. Everything else works as a guest."
      : /sign ?up is (not enabled|disabled)/i.test(m)
        ? "New accounts are not open yet. Everything works without an account — continue as a guest."
        : m;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <Shell
      title="Sign in"
      description="Sign in to sync your settings across devices."
      footer={
        <div className="grid gap-2">
          <Link href="/forgot-password" className="inline-flex min-h-11 items-center justify-center text-accent underline-offset-4 hover:underline">Forgot password?</Link>
          <p>New here? <Link href="/register" className="font-medium text-accent underline-offset-4 hover:underline">Create an account</Link></p>
        </div>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setLoading(true);
          setError(null);
          const { error } = await authClient.signIn.email({ email: String(f.get("email")), password: String(f.get("password")) });
          setLoading(false);
          if (error) return setError(error.status === 403 ? "Please verify your email first. Check your inbox for the link." : friendly(error.message));
          router.push(safeNext(params.get("next"), location.origin));
          router.refresh();
        }}
      >
        {params.get("verified") && <p className="flex items-center gap-2 rounded-[var(--radius-control)] bg-success-soft px-3 py-2 text-sm text-success-text"><CheckCircle2 className="size-4" aria-hidden /> Email verified. You can sign in.</p>}
        <ErrorText msg={error} />
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
        <Button type="submit" size="lg" loading={loading} className="mt-2 w-full">Sign in</Button>
      </form>
      <GuestNote />
    </Shell>
  );
}

export function RegisterForm() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  if (sentTo) {
    return (
      <Shell title="Check your email" description={`We sent a verification link to ${sentTo}. Open it to activate your account.`}>
        <Button asChild variant="secondary" size="lg" className="w-full"><Link href="/dashboard">Continue as guest meanwhile</Link></Button>
      </Shell>
    );
  }
  return (
    <Shell title="Create an account" description="Optional. Keeps your calibration and settings in sync between devices." footer={<p>Already have an account? <Link href="/login" className="font-medium text-accent underline-offset-4 hover:underline">Sign in</Link></p>}>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const email = String(f.get("email"));
          setLoading(true);
          setError(null);
          const { error } = await authClient.signUp.email({ name: String(f.get("name")), email, password: String(f.get("password")), callbackURL: "/login?verified=1" });
          setLoading(false);
          if (error) return setError(friendly(error.message));
          setSentTo(email);
        }}
      >
        <ErrorText msg={error} />
        <Field label="Name" htmlFor="name"><Input id="name" name="name" autoComplete="name" required /></Field>
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password" htmlFor="password" hint="At least 10 characters."><Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
        <Button type="submit" size="lg" loading={loading} className="mt-2 w-full">Create account</Button>
      </form>
      <GuestNote />
    </Shell>
  );
}

export function ForgotForm() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  if (done) return <Shell title="Check your email" description="If an account exists for that address, a reset link is on its way."><Link href="/login" className="text-accent underline">Back to sign in</Link></Shell>;
  return (
    <Shell title="Reset your password" description="Enter your email and we'll send you a link to choose a new password." footer={<Link href="/login" className="text-accent underline-offset-4 hover:underline">Back to sign in</Link>}>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setLoading(true);
          setError(null);
          const { error } = await authClient.requestPasswordReset({ email: String(f.get("email")), redirectTo: "/reset-password" });
          setLoading(false);
          if (error) return setError(friendly(error.message));
          setDone(true);
        }}
      >
        <ErrorText msg={error} />
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Button type="submit" size="lg" loading={loading} className="mt-2 w-full">Send reset link</Button>
      </form>
    </Shell>
  );
}

export function ResetForm() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <Shell title="Choose a new password" description="Pick a password you don't use anywhere else." footer={<Link href="/login" className="text-accent underline-offset-4 hover:underline">Back to sign in</Link>}>
      {!token ? (
        <ErrorText msg="This reset link is missing its token. Request a new link from “Forgot password”." />
      ) : (
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const p1 = String(f.get("password")), p2 = String(f.get("confirm"));
            if (p1 !== p2) return setError("The passwords don't match.");
            setLoading(true);
            setError(null);
            const { error } = await authClient.resetPassword({ newPassword: p1, token });
            setLoading(false);
            if (error) return setError(friendly(error.message));
            router.push("/login?reset=1");
          }}
        >
          <ErrorText msg={error} />
          <Field label="New password" htmlFor="password" hint="At least 10 characters."><Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
          <Field label="Confirm new password" htmlFor="confirm"><Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required /></Field>
          <Button type="submit" size="lg" loading={loading} className="mt-2 w-full">Update password</Button>
        </form>
      )}
    </Shell>
  );
}
