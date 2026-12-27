import Link from "next/link";
import { Logo } from "@/components/site/logo";
import { Container } from "@/components/ui/container";
import { footerNav, siteConfig } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <Container className="grid gap-12 py-14 lg:grid-cols-[1.3fr_2fr]">
        <div className="max-w-sm">
          <Logo alive={false} />
          <p className="mt-4 text-sm leading-relaxed text-muted">
            Assistive software for hands-free computer use. Camera processing happens on your device. Frha AI
            is not a medical device.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {Object.entries(footerNav).map(([group, links]) => (
            <div key={group}>
              <h2 className="text-sm font-semibold text-fg">{group}</h2>
              <ul className="mt-3 grid gap-2.5">
                {links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-sm text-muted transition-colors hover:text-fg">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </Container>
      <div className="border-t border-line">
        <Container className="flex flex-col gap-2 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {siteConfig.name}</p>
          <p>
            Photos from{" "}
            <Link href="/about#credits" className="underline underline-offset-4 hover:text-fg">
              Unsplash contributors
            </Link>
          </p>
        </Container>
      </div>
    </footer>
  );
}
