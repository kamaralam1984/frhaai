import { Container } from "@/components/ui/container";

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="border-b border-line">
      <Container className="py-14 sm:py-20">
        <div className="max-w-3xl">
          {eyebrow && <p className="mb-3 text-sm font-medium text-accent">{eyebrow}</p>}
          <h1 className="text-4xl font-semibold leading-[1.1] text-fg sm:text-5xl">{title}</h1>
          {description && <p className="mt-5 text-lg leading-relaxed text-muted sm:text-xl">{description}</p>}
          {children}
        </div>
      </Container>
    </section>
  );
}
