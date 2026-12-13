"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BedDouble,
  BusFront,
  CalendarDays,
  MapPin,
  RefreshCw,
  Ticket,
  Users,
} from "lucide-react";

import { isFirebaseConfigured } from "@/lib/firebase";
import { formatCurrency, formatDateRange } from "@/lib/format";
import { listExcursoes } from "@/services/firestore";
import {
  STATUS_EXCURSAO_LABEL,
  TIPO_VIAGEM_LABEL,
  type Excursao,
  type StatusExcursao,
} from "@/types";

interface ExcursoesListaProps {
  /** Muda após um seed para forçar a recarga da lista. */
  versao?: number;
}

const statusStyles: Record<StatusExcursao, string> = {
  aberta:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300",
  lotada:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
  concluida:
    "border-slate-200 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300",
};

export function ExcursoesLista({ versao = 0 }: ExcursoesListaProps) {
  const [excursoes, setExcursoes] = useState<Excursao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!isFirebaseConfigured) {
      setCarregando(false);
      return;
    }

    setCarregando(true);
    setErro(null);

    try {
      const dados = await listExcursoes({ limite: 6 });
      setExcursoes(dados);
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar as excursões.",
      );
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar, versao]);

  return (
    <section aria-labelledby="excursoes-cadastradas">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            Firestore
          </p>
          <h2
            id="excursoes-cadastradas"
            className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white"
          >
            Excursões cadastradas
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Lidas da coleção <code>excursoes</code>. Abra o painel para
            gerenciar passageiros e pagamentos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            Abrir painel
            <ArrowUpRight className="size-4" />
          </Link>
          <button
            type="button"
            onClick={() => void carregar()}
            disabled={carregando || !isFirebaseConfigured}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            <RefreshCw
              className={`size-4 ${carregando ? "animate-spin" : ""}`}
            />
            Atualizar
          </button>
        </div>
      </div>

      {!isFirebaseConfigured ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/50 px-6 py-12 text-center dark:border-white/15 dark:bg-white/[0.03]">
          <BusFront className="size-8 text-slate-400" />
          <p className="mt-3 font-medium text-slate-700 dark:text-slate-200">
            A lista aparece aqui após configurar o Firebase
          </p>
          <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Preencha as variáveis <code>NEXT_PUBLIC_FIREBASE_*</code> em{" "}
            <code>.env.local</code> e recarregue a página.
          </p>
        </div>
      ) : erro ? (
        <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200">
          <p className="font-semibold">Erro ao carregar as excursões</p>
          <p className="mt-1 break-words leading-6">{erro}</p>
        </div>
      ) : carregando ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-slate-100/70 dark:border-white/10 dark:bg-white/5"
            />
          ))}
        </div>
      ) : excursoes.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/50 px-6 py-12 text-center dark:border-white/15 dark:bg-white/[0.03]">
          <BusFront className="size-8 text-slate-400" />
          <p className="mt-3 font-medium text-slate-700 dark:text-slate-200">
            Nenhuma excursão cadastrada
          </p>
          <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Use o botão de seed acima ou crie a primeira viagem no painel
            administrativo.
          </p>
          <Link
            href="/admin"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700"
          >
            Ir para o painel
            <ArrowUpRight className="size-4" />
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {excursoes.map((excursao) => (
            <article
              key={excursao.id}
              className="flex flex-col rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:shadow-md dark:border-white/10 dark:bg-slate-900/60"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-400/25 dark:bg-indigo-400/10 dark:text-indigo-300">
                  <BedDouble className="size-3.5" />
                  {TIPO_VIAGEM_LABEL[excursao.tipoViagem]}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyles[excursao.status]}`}
                >
                  {STATUS_EXCURSAO_LABEL[excursao.status]}
                </span>
              </div>

              <h3 className="mt-3 text-lg font-semibold leading-snug text-slate-950 dark:text-white">
                {excursao.titulo}
              </h3>
              <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                <MapPin className="mt-0.5 size-4 shrink-0" />
                <span>{excursao.destino}</span>
              </p>

              <dl className="mt-4 grid flex-1 grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm dark:border-white/10">
                <div>
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <CalendarDays className="size-3.5" /> Datas
                  </dt>
                  <dd className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                    {formatDateRange(
                      excursao.dataSaida,
                      excursao.dataRetorno,
                      excursao.horarioSaida,
                      excursao.horarioRetorno,
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <Users className="size-3.5" /> Vagas
                  </dt>
                  <dd className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                    {excursao.vagasPagantes} pagantes
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <Ticket className="size-3.5" /> Passagem
                  </dt>
                  <dd className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                    {formatCurrency(excursao.valorPassagem)}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <BusFront className="size-3.5" /> Embarque
                  </dt>
                  <dd className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                    {excursao.pontosEmbarque.length} ponto(s)
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Link
                  href={`/reserva/${excursao.slug}`}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-orange-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700"
                >
                  Fazer pré-cadastro
                  <ArrowUpRight className="size-4" />
                </Link>
                <Link
                  href={`/admin/excursoes/${excursao.id}`}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  Gerenciar
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
