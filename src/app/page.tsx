import Link from "next/link";
import { ArrowUpRight, BusFront, ShieldCheck } from "lucide-react";

import { HomePanel } from "@/components/home-panel";

export default function Home() {
  return (
    <div className="relative flex min-h-screen flex-1 flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-48 left-1/2 h-[30rem] w-[52rem] -translate-x-1/2 rounded-full bg-orange-200/50 blur-3xl dark:bg-orange-500/10" />
        <div className="absolute -bottom-40 -right-32 size-[26rem] rounded-full bg-sky-200/40 blur-3xl dark:bg-sky-500/10" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,184,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.08)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      </div>

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-orange-600 text-white shadow-lg shadow-orange-600/25">
            <BusFront className="size-6" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-orange-600 dark:text-orange-400">
              Excursões
            </p>
            <p className="text-base font-semibold text-slate-950 dark:text-white">
              Rota Certa
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white/70 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm backdrop-blur sm:inline-flex dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <ShieldCheck className="size-4 text-emerald-500" />
            Demo sem autenticação
          </span>
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            Painel administrativo
            <ArrowUpRight className="size-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pb-20">
        <HomePanel />
      </main>

      <footer className="mt-auto border-t border-slate-200/70 bg-white/40 backdrop-blur dark:border-white/10 dark:bg-slate-950/30">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-6 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between dark:text-slate-400">
          <p>
            Projeto base para gestão de excursões, passageiros e reservas.
          </p>
          <p>Next.js App Router · TypeScript · Tailwind CSS · Firebase</p>
        </div>
      </footer>
    </div>
  );
}
