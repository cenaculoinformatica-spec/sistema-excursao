"use client";

import { useState } from "react";
import {
  BedDouble,
  CircleCheck,
  CircleX,
  Info,
  LoaderCircle,
  Sparkles,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";

import { isFirebaseConfigured } from "@/lib/firebase";
import { formatCurrency } from "@/lib/format";
import { seedExcursaoTeste } from "@/services/firestore";
import { TIPO_VIAGEM_LABEL, type ResultadoSeed } from "@/types";

interface SeedPanelProps {
  onSeeded?: () => void;
}

export function SeedPanel({ onSeeded }: SeedPanelProps) {
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoSeed | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function handleSeed() {
    setCarregando(true);
    setErro(null);

    try {
      const seed = await seedExcursaoTeste("pernoite");
      setResultado(seed);
      onSeeded?.();
    } catch (error) {
      setResultado(null);
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível criar a excursão de teste.",
      );
    } finally {
      setCarregando(false);
    }
  }

  return (
    <aside className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/80 p-6 shadow-xl shadow-slate-900/5 backdrop-blur-xl sm:p-7 dark:border-white/10 dark:bg-slate-900/70">
      <div
        aria-hidden
        className="absolute -right-16 -top-16 size-52 rounded-full bg-orange-400/25 blur-3xl dark:bg-orange-500/15"
      />

      <div className="relative">
        <span className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-orange-700 dark:border-orange-400/30 dark:bg-orange-400/10 dark:text-orange-300">
          <Sparkles className="size-3.5" />
          Seed de demonstração
        </span>

        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
          Crie uma excursão completa em um clique
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
          Gera uma viagem de pernoite com 8 passageiros, quartos compartilhados,
          3 pontos de embarque e reservas em Pix, dinheiro e cartão.
        </p>

        {!isFirebaseConfigured ? (
          <div className="mt-5 flex gap-3 rounded-2xl border border-amber-300/80 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
            <Info className="mt-0.5 size-5 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">Firebase ainda não configurado</p>
              <p className="leading-6">
                Crie um <code className="font-mono">.env.local</code> com{" "}
                <code className="font-mono">NEXT_PUBLIC_FIREBASE_API_KEY</code>,{" "}
                <code className="font-mono">NEXT_PUBLIC_FIREBASE_PROJECT_ID</code>{" "}
                e <code className="font-mono">NEXT_PUBLIC_FIREBASE_APP_ID</code>{" "}
                e reinicie o servidor.
              </p>
            </div>
          </div>
        ) : null}

        {erro ? (
          <div className="mt-5 flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200">
            <CircleX className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">Não foi possível criar o seed</p>
              <p className="mt-1 break-words leading-6">{erro}</p>
            </div>
          </div>
        ) : null}

        {resultado ? (
          <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-400/25 dark:bg-emerald-400/10">
            <div className="flex items-start gap-3">
              <CircleCheck className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-300" />
              <div className="min-w-0">
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  Excursão criada com sucesso
                </p>
                <p className="truncate text-sm text-emerald-800 dark:text-emerald-300">
                  {resultado.titulo}
                </p>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-white/70 p-3 dark:bg-slate-950/40">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <Ticket className="size-3.5" /> Tipo
                </dt>
                <dd className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {TIPO_VIAGEM_LABEL[resultado.tipoViagem]}
                </dd>
              </div>
              <div className="rounded-xl bg-white/70 p-3 dark:bg-slate-950/40">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <Users className="size-3.5" /> Pessoas
                </dt>
                <dd className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {resultado.resumo.totalPassageiros}{" "}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    ({resultado.resumo.totalColo} colo)
                  </span>
                </dd>
              </div>
              <div className="rounded-xl bg-white/70 p-3 dark:bg-slate-950/40">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <Wallet className="size-3.5" /> Bruto
                </dt>
                <dd className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {formatCurrency(resultado.resumo.valorBrutoAcordado)}
                </dd>
              </div>
              <div className="rounded-xl bg-white/70 p-3 dark:bg-slate-950/40">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <BedDouble className="size-3.5" /> Reservas
                </dt>
                <dd className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {resultado.reservas}
                </dd>
              </div>
            </dl>

            <p className="mt-3 text-xs leading-5 text-emerald-800/80 dark:text-emerald-300/80">
              Saldo em aberto:{" "}
              <strong>{formatCurrency(resultado.resumo.saldoDevedor)}</strong>.
              ID: <code className="font-mono">{resultado.excursaoId}</code>
            </p>
          </div>
        ) : null}

        <button
          type="button"
          onClick={handleSeed}
          disabled={carregando || !isFirebaseConfigured}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-600/25 transition hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
        >
          {carregando ? (
            <>
              <LoaderCircle className="size-5 animate-spin" />
              Criando excursão…
            </>
          ) : (
            <>
              <Sparkles className="size-5" />
              Criar excursão de teste
            </>
          )}
        </button>

        <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
          Os dados são gravados no Firestore do projeto configurado.
        </p>
      </div>
    </aside>
  );
}
