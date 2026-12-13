"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BedDouble,
  CircleCheck,
  Database,
  LayoutDashboard,
  Route,
  Users,
  Wallet,
} from "lucide-react";

import { ExcursoesLista } from "@/components/excursoes-lista";
import { SeedPanel } from "@/components/seed-panel";

const destaques = [
  {
    icon: Route,
    titulo: "Bate e volta ou pernoite",
    descricao: "Datas, saída e retorno adaptados a cada formato de viagem.",
  },
  {
    icon: BedDouble,
    titulo: "Quartos e embarque",
    descricao: "Capacidade dos quartos e múltiplos pontos de embarque.",
  },
  {
    icon: Users,
    titulo: "Pagante e colo",
    descricao: "Passageiro de colo entra no total sem consumir vagas pagantes.",
  },
  {
    icon: Wallet,
    titulo: "Financeiro completo",
    descricao: "Valor acordado, taxa de cartão, pago e saldo por reserva.",
  },
] as const;

export function HomePanel() {
  const [versao, setVersao] = useState(0);

  return (
    <div className="space-y-14">
      <div className="grid gap-8 pt-10 lg:grid-cols-[1.08fr_0.92fr] lg:items-start lg:gap-10">
        <section>
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/70 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-orange-400 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-orange-500" />
            </span>
            Base pronta para gestão de excursões
          </span>

          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.1] dark:text-white">
            Toda a excursão,{" "}
            <span className="text-orange-600 dark:text-orange-400">
              do embarque ao caixa.
            </span>
          </h1>

          <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 dark:text-slate-300">
            Cadastre viagens de bate e volta ou pernoite, organize quartos e
            pontos de embarque, diferencie passageiros pagantes de colo e
            acompanhe o financeiro de cada reserva — sem autenticação e com
            cache offline no Firestore.
          </p>

          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
            {[
              "Sem autenticação",
              "Dados no Firestore",
              "Cache offline entre abas",
            ].map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                <CircleCheck className="size-4 text-emerald-500" />
                {item}
              </span>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-2xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-600/25 transition hover:bg-orange-700"
            >
              <LayoutDashboard className="size-4" />
              Abrir painel administrativo
              <ArrowUpRight className="size-4" />
            </Link>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Excursões, passageiros, poltronas, quartos e financeiro.
            </span>
          </div>

          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {destaques.map(({ icon: Icon, titulo, descricao }) => (
              <li
                key={titulo}
                className="rounded-2xl border border-slate-200/80 bg-white/60 p-4 backdrop-blur transition hover:border-orange-200 hover:bg-white/90 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-orange-400/30 dark:hover:bg-white/[0.05]"
              >
                <span className="grid size-9 place-items-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-400/10 dark:text-orange-300">
                  <Icon className="size-4.5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                  {titulo}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {descricao}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-sky-200/70 bg-sky-50/70 p-4 text-sm text-sky-900 dark:border-sky-400/20 dark:bg-sky-400/5 dark:text-sky-200">
            <Database className="mt-0.5 size-5 shrink-0 text-sky-600 dark:text-sky-300" />
            <p className="leading-6">
              O Firestore usa{" "}
              <code className="font-mono text-xs">persistentLocalCache</code>{" "}
              com{" "}
              <code className="font-mono text-xs">
                persistentMultipleTabManager
              </code>
              : os dados continuam disponíveis offline e sincronizam entre abas.
            </p>
          </div>
        </section>

        <SeedPanel onSeeded={() => setVersao((atual) => atual + 1)} />
      </div>

      <ExcursoesLista versao={versao} />
    </div>
  );
}
