import type { ReactNode } from "react";

import { Card, Logo } from "./ui";

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2">
          <Logo />
          <span className="font-display text-xl font-semibold text-ink">OnControl</span>
        </div>
        <Card className="p-6">
          <h1 className="font-display text-lg font-semibold text-ink">{title}</h1>
          <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>
          <div className="mt-5">{children}</div>
        </Card>
        {footer !== undefined ? <div className="mt-4 text-center text-sm">{footer}</div> : null}
      </div>
    </main>
  );
}
