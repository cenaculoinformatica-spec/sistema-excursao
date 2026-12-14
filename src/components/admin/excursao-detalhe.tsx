"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Baby,
  BedDouble,
  BusFront,
  CalendarDays,
  CircleDollarSign,
  ClipboardList,
  ExternalLink,
  LoaderCircle,
  MapPin,
  Pencil,
  Printer,
  Receipt,
  Target,
  Trash,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

import { ExcursaoFormModal } from "@/components/admin/excursao-form-modal";
import { ExcluirExcursaoModal } from "@/components/admin/excluir-excursao-modal";
import { ListaOficialTab } from "@/components/admin/lista-oficial-tab";
import { MapaTab } from "@/components/admin/mapa-tab";
import { PagamentoModal } from "@/components/admin/pagamento-modal";
import { PassageiroFormModal } from "@/components/admin/passageiro-form-modal";
import { PassageirosTab } from "@/components/admin/passageiros-tab";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  StatCard,
} from "@/components/admin/ui";
import { useAuth } from "@/components/auth/auth-provider";
import { useExcursaoAdminData } from "@/hooks/use-admin-data";
import { isFirebaseConfigured } from "@/lib/firebase";
import { formatCurrency, formatDateRange } from "@/lib/format";
import type { Passageiro, Reserva, StatusExcursao } from "@/types";
import { STATUS_EXCURSAO_LABEL, TIPO_VIAGEM_LABEL } from "@/types";

type Aba = "passageiros" | "mapa" | "lista";

const abas: { id: Aba; label: string; curto: string }[] = [
  {
    id: "passageiros",
    label: "Passageiros & Financeiro",
    curto: "Passageiros",
  },
  { id: "mapa", label: "Poltronas & Quartos", curto: "Poltronas" },
  { id: "lista", label: "Lista Oficial / Impressão", curto: "Lista oficial" },
];

const statusStyles: Record<StatusExcursao, string> = {
  aberta:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300",
  lotada:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
  concluida:
    "border-slate-200 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300",
};

export function ExcursaoDetalhe({ excursaoId }: { excursaoId: string }) {
  const { organizador } = useAuth();
  const router = useRouter();
  const {
    excursao,
    passageiros,
    reservas,
    resumo,
    carregando,
    naoEncontrada,
    erro,
  } = useExcursaoAdminData(excursaoId, organizador?.uid ?? null);

  const [aba, setAba] = useState<Aba>("passageiros");
  const [modalExcursao, setModalExcursao] = useState(false);
  const [modalExcluir, setModalExcluir] = useState(false);
  const [modalPassageiro, setModalPassageiro] = useState<{
    passageiro: Passageiro | null;
  } | null>(null);
  const [modalPagamento, setModalPagamento] = useState<{
    passageiro: Passageiro;
    reserva: Reserva | null;
  } | null>(null);

  if (!isFirebaseConfigured) {
    return (
      <div className="rounded-2xl border border-amber-300/80 bg-amber-50 p-6 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
        <p className="font-semibold">Firebase não configurado</p>
        <p className="mt-1 leading-6">
          Preencha as variáveis <code>NEXT_PUBLIC_FIREBASE_*</code> em{" "}
          <code>.env.local</code> para carregar esta excursão.
        </p>
      </div>
    );
  }

  if (carregando) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
        <LoaderCircle className="size-6 animate-spin text-orange-600" />
        Carregando excursão…
      </div>
    );
  }

  if (erro) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200">
        <p className="font-semibold">Erro ao carregar a excursão</p>
        <p className="mt-1 break-words leading-6">{erro}</p>
      </div>
    );
  }

  if (naoEncontrada || !excursao || !resumo) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center dark:border-white/15 dark:bg-white/[0.03]">
        <BusFront className="size-10 text-slate-400" />
        <p className="mt-3 text-lg font-medium text-slate-700 dark:text-slate-200">
          Excursão não encontrada
        </p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          O documento pode ter sido excluído.
        </p>
        <Link href="/admin" className={`${btnPrimary} mt-5`}>
          <ArrowLeft className="size-4" />
          Voltar ao painel
        </Link>
      </div>
    );
  }

  const percentualOcupacao =
    resumo.vagasPagantes > 0
      ? Math.min(
          100,
          Math.round((resumo.vagasOcupadas / resumo.vagasPagantes) * 100),
        )
      : 0;
  const minimoPacotes = excursao.minimoPacotes ?? resumo.pontoEquilibrio;
  const minimoExcedeVagas =
    minimoPacotes !== null && minimoPacotes > excursao.vagasPagantes;
  const pacotesFaltantes =
    minimoPacotes === null
      ? null
      : Math.max(0, minimoPacotes - resumo.totalPagantes);

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="size-4" />
          Todas as excursões
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300">
                <BedDouble className="size-3.5" />
                {TIPO_VIAGEM_LABEL[excursao.tipoViagem]}
              </span>
              <span
                className={`rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyles[excursao.status]}`}
              >
                {STATUS_EXCURSAO_LABEL[excursao.status]}
              </span>
              <code className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
                /{excursao.slug}
              </code>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
              {excursao.titulo}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4" />
                {excursao.destino}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-4" />
                {formatDateRange(
                  excursao.dataSaida,
                  excursao.dataRetorno,
                  excursao.horarioSaida,
                  excursao.horarioRetorno,
                )}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalExcursao(true)}
              className={btnSecondary}
            >
              <Pencil className="size-4" />
              Editar excursão
            </button>
            <Link
              href={`/reserva/${excursao.slug}`}
              className={btnSecondary}
              title="Abrir a página pública de pré-cadastro"
            >
              <ExternalLink className="size-4" />
              Página de reserva
            </Link>
            <Link
              href={`/checkin/${excursao.id}`}
              className={btnPrimary}
              title="Abrir o check-in mobile na porta do veículo"
            >
              <ExternalLink className="size-4" />
              Check-in
            </Link>
            <button
              type="button"
              onClick={() => setModalExcluir(true)}
              className={`${btnDanger} ${
                excursao.status === "concluida"
                  ? "ring-2 ring-rose-300 dark:ring-rose-400/40"
                  : ""
              }`}
              title={
                excursao.status === "concluida"
                  ? "Excluir excursão finalizada (remove passageiros, reservas e histórico)"
                  : "Excluir excursão e registros vinculados"
              }
            >
              <Trash className="size-4" />
              Excluir excursão
            </button>
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-slate-500 dark:text-slate-400">
              Ocupação de vagas pagantes
            </span>
            <span className="text-slate-900 dark:text-white">
              {resumo.vagasOcupadas}/{resumo.vagasPagantes} ({percentualOcupacao}
              %)
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
            <div
              className={`h-full rounded-full ${
                percentualOcupacao >= 100 ? "bg-amber-500" : "bg-orange-500"
              }`}
              style={{ width: `${percentualOcupacao}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {resumo.vagasRestantes} vaga(s) restante(s) · {resumo.totalColo}{" "}
            criança(s) de colo · {resumo.totalPassageiros} pessoa(s) a bordo.
          </p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            icon={Users}
            label="Vagas ocupadas"
            value={`${resumo.vagasOcupadas}/${resumo.vagasPagantes}`}
            hint={`${resumo.vagasRestantes} livre(s)`}
            tone="orange"
          />
          <StatCard
            icon={Baby}
            label="Crianças de colo"
            value={String(resumo.totalColo)}
            hint={`${resumo.totalPassageiros} pessoas a bordo`}
            tone="violet"
          />
          <StatCard
            icon={CircleDollarSign}
            label="Receita bruta"
            value={formatCurrency(resumo.valorBrutoAcordado)}
            hint={`Pago: ${formatCurrency(resumo.valorPago)}`}
            tone="sky"
          />
          <StatCard
            icon={Wallet}
            label="Receita líquida"
            value={formatCurrency(resumo.receitaLiquida)}
            hint={`Taxas de cartão: ${formatCurrency(resumo.totalTaxasCartao)}`}
            tone="emerald"
          />
          <StatCard
            icon={Receipt}
            label="Saldo a receber"
            value={formatCurrency(resumo.saldoDevedor)}
            hint="Valor acordado - valor pago"
            tone={resumo.saldoDevedor > 0 ? "rose" : "emerald"}
          />
          <StatCard
            icon={Target}
            label="Mínimo de passageiros"
            value={
              minimoPacotes === null
                ? "—"
                : `${minimoPacotes} de ${excursao.vagasPagantes} vagas`
            }
            hint={
              minimoPacotes === null
                ? "O valor do pacote não cobre o custo variável por passageiro"
                : minimoExcedeVagas
                  ? `Meta acima das ${excursao.vagasPagantes} vagas · fixos ${formatCurrency(resumo.custosFixos)}`
                  : resumo.totalPagantes >= minimoPacotes
                    ? `${resumo.totalPagantes} pagante(s) · meta batida`
                    : `${resumo.totalPagantes} pagante(s) · faltam ${pacotesFaltantes ?? 0}`
            }
            tone={
              minimoPacotes === null || minimoExcedeVagas
                ? "rose"
                : resumo.totalPagantes >= minimoPacotes
                  ? "emerald"
                  : "sky"
            }
          />
          <StatCard
            icon={TrendingUp}
            label="Lucro líquido projetado"
            value={formatCurrency(resumo.lucroLiquidoProjetado)}
            hint={`Custos variáveis: ${formatCurrency(resumo.custosVariaveisTotais)}`}
            tone={resumo.lucroLiquidoProjetado >= 0 ? "emerald" : "rose"}
          />
          <StatCard
            icon={ClipboardList}
            label="Reservas"
            value={String(reservas.length)}
            hint={`${resumo.totalPagantes} pagante(s)`}
            tone="slate"
          />
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-white/10 dark:bg-slate-900">
          {abas.map((item) => {
            const ativa = aba === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAba(item.id)}
                className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  ativa
                    ? "bg-orange-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                }`}
                aria-pressed={ativa}
              >
                {item.id === "passageiros" ? (
                  <Users className="size-4" />
                ) : item.id === "mapa" ? (
                  <BedDouble className="size-4" />
                ) : (
                  <Printer className="size-4" />
                )}
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">{item.curto}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="print:mt-0">
        {aba === "passageiros" ? (
          <PassageirosTab
            excursao={excursao}
            passageiros={passageiros}
            reservas={reservas}
            onNovoPassageiro={() =>
              setModalPassageiro({ passageiro: null })
            }
            onEditarPassageiro={(passageiro) =>
              setModalPassageiro({ passageiro })
            }
            onRegistrarPagamento={(passageiro, reserva) =>
              setModalPagamento({ passageiro, reserva })
            }
          />
        ) : aba === "mapa" ? (
          <MapaTab excursao={excursao} passageiros={passageiros} />
        ) : (
          <ListaOficialTab excursao={excursao} passageiros={passageiros} />
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-400 print:hidden dark:border-white/10 dark:text-slate-500">
        <p className="flex items-center gap-1.5">
          <Wallet className="size-3.5" />
          Receita líquida = valor pago - taxa de cartão.
        </p>
        <Link
          href={`/admin/excursoes/${excursao.id}`}
          className="inline-flex items-center gap-1 transition hover:text-orange-600 dark:hover:text-orange-400"
        >
          Atualizar dados
          <ArrowUpRight className="size-3.5" />
        </Link>
      </footer>

      {modalExcursao ? (
        <ExcursaoFormModal
          excursao={excursao}
          onClose={() => setModalExcursao(false)}
        />
      ) : null}

      {modalExcluir ? (
        <ExcluirExcursaoModal
          excursao={excursao}
          totalPassageiros={passageiros.length}
          totalReservas={reservas.length}
          onClose={() => setModalExcluir(false)}
          // Após excluir, volta para o painel (/admin).
          onExcluida={() => router.push("/admin")}
        />
      ) : null}

      {modalPassageiro ? (
        <PassageiroFormModal
          excursao={excursao}
          passageiros={passageiros}
          passageiro={modalPassageiro.passageiro}
          onClose={() => setModalPassageiro(null)}
        />
      ) : null}

      {modalPagamento ? (
        <PagamentoModal
          excursao={excursao}
          passageiro={modalPagamento.passageiro}
          reserva={modalPagamento.reserva}
          onClose={() => setModalPagamento(null)}
        />
      ) : null}
    </div>
  );
}
