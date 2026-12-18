import Link from "next/link";
import {
  ArrowUpRight,
  BusFront,
  LayoutDashboard,
  Package,
  Wallet,
} from "lucide-react";

import { LogoVamojunto } from "@/components/brand/logo-vamojunto";

// Landing pública: sem modo demo — o painel exige login com Google e o
// catálogo público fica em /pacotes.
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
          <LogoVamojunto altura={44} />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-orange-600 dark:text-orange-400">
              Excursões
            </p>
            <p className="text-base font-semibold text-slate-950 dark:text-white">
              VamoJunto
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            Acessar painel
            <ArrowUpRight className="size-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-6 pb-20 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/70 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
          Plataforma completa para agências e guias
        </span>

        <h1 className="mt-5 max-w-3xl text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.1] dark:text-white">
          Toda a excursão,{" "}
          <span className="text-orange-600 dark:text-orange-400">
            do embarque ao caixa.
          </span>
        </h1>

        <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 dark:text-slate-300">
          Cadastre viagens de bate e volta ou pernoite, organize quartos e
          pontos de embarque, faça o check-in por QR Code e publique um
          catálogo público exclusivo da sua agência.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-2xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-600/25 transition hover:bg-orange-700"
          >
            <LayoutDashboard className="size-4" />
            Acessar painel do organizador
            <ArrowUpRight className="size-4" />
          </Link>
          <Link
            href="/pacotes"
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/80 px-5 py-3 text-sm font-semibold text-slate-800 shadow-sm backdrop-blur transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
          >
            <Package className="size-4" />
            Ver pacotes públicos
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-4xl">
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm dark:border-white/10 dark:bg-slate-900">
            <Package className="size-5 mb-2 text-orange-600 dark:text-orange-400" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Catálogo público</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Confira viagens publicadas pelas agências.</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm dark:border-white/10 dark:bg-slate-900">
            <BusFront className="size-5 mb-2 text-orange-600 dark:text-orange-400" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Check-in por QR Code</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Valide embarques na porta do veículo.</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm dark:border-white/10 dark:bg-slate-900">
            <Wallet className="size-5 mb-2 text-orange-600 dark:text-orange-400" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Controle financeiro</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Acompanhe receita, custos e lucro projetado.</p>
          </div>
        </div>
      </main>

      <footer className="mt-auto border-t border-slate-200/70 bg-white/40 backdrop-blur dark:border-white/10 dark:bg-slate-950/30">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-6 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between dark:text-slate-400">
          <p>© 2026 VamoJunto · Gestão de Excursões</p>
        </div>
      </footer>
    </div>
  );
}
