import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, BusFront, LayoutDashboard } from "lucide-react";

export const metadata: Metadata = {
  title: "Painel administrativo — Rota Certa",
  description:
    "Gerencie excursões, passageiros, pagamentos, poltronas e listas oficiais.",
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50/80 dark:bg-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl print:hidden dark:border-white/10 dark:bg-slate-950/80">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-orange-600 text-white shadow-lg shadow-orange-600/25">
              <BusFront className="size-5" />
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600 dark:text-orange-400">
                Rota Certa
              </p>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-950 dark:text-white">
                <LayoutDashboard className="size-3.5 text-slate-400" />
                Painel administrativo
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <ArrowLeft className="size-4" />
            Voltar ao site
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:px-0 print:py-0">
        {children}
      </main>
    </div>
  );
}
