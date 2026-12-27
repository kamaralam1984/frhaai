import type { Metadata } from "next";
import { Suspense } from "react";
import { SmartBrowser } from "@/components/browser/smart-browser";

export const metadata: Metadata = { title: "Smart browser", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Smart browser</h1>
      <p className="mt-1 max-w-2xl text-muted">Big buttons to open websites and searches.</p>
      <div className="mt-8"><Suspense fallback={null}><SmartBrowser /></Suspense></div>
    </div>
  );
}
