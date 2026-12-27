import Link from "next/link";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export interface AuthFieldDef {
  id: string;
  label: string;
  type: "email" | "password" | "text";
  autoComplete: string;
  hint?: string;
}

/**
 * Phase 1: auth UI only. Accounts are built in Phase 10, so submission is disabled
 * and clearly explained instead of pretending to work.
 */
export function AuthForm({
  title,
  description,
  fields,
  submitLabel,
  footer,
}: {
  title: string;
  description: string;
  fields: AuthFieldDef[];
  submitLabel: string;
  footer?: React.ReactNode;
}) {
  return (
    <div>
      <h1 className="text-3xl font-semibold text-fg">{title}</h1>
      <p className="mt-2 text-muted">{description}</p>

      <div role="note" className="mt-6 flex gap-3 rounded-[var(--radius-control)] border border-accent/25 bg-accent-soft p-4 text-sm text-fg">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
        <p>
          Accounts aren’t open yet. Everything available today works without one.{" "}
          <Link href="/dashboard" className="font-medium text-accent underline underline-offset-4">Continue as guest</Link>
        </p>
      </div>

      <form className="mt-6 grid gap-4" aria-describedby="auth-disabled-reason">
        {fields.map((f) => (
          <Field key={f.id} label={f.label} htmlFor={f.id} hint={f.hint}>
            <Input id={f.id} name={f.id} type={f.type} autoComplete={f.autoComplete} required />
          </Field>
        ))}
        <Button type="submit" size="lg" disabled className="mt-2 w-full">
          {submitLabel}
        </Button>
        <p id="auth-disabled-reason" className="text-center text-xs text-muted">
          Sign-in opens when accounts launch.
        </p>
      </form>
      {footer && <div className="mt-8 text-center text-sm text-muted">{footer}</div>}
    </div>
  );
}
