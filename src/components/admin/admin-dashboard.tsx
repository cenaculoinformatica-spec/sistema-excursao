"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Baby,
  BedDouble,
  BusFront,
  CalendarDays,
  Check,
  CircleDollarSign,
  Copy,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Share2,
  Target,
  Trash,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

import { ExcursaoFormModal } from "@/components/admin/excursao-form-modal";
import { ExcluirExcursaoModal } from "@/components/admin/excluir-excursao-modal";
import {
  btnPrimary,
  btnSecondary,
  inputClass,
} from "@/components/admin/ui";
import { useAuth } from "@/components/auth/auth-provider";
import { useAdminDashboardData } from "@/hooks/use-admin-data";
import { isFirebaseConfigured } from "@/lib/firebase";
import { formatCurrency, formatDateRange } from "@/lib/format";
import { compartilharLink, copiarTexto } from "@/lib/share";
import { calcularResumoFinanceiro } from "@/services/firestore";
import {
  STATUS_EXCURSAO,
  STATUS_EXCURSAO_LABEL,
  TIPO_VIAGEM_LABEL,
  type Excursao,
  type Passageiro,
  type Reserva,
  type StatusExcursao,
} from "@/types";

const statusStyles: Record<StatusExcursao, string> = {
  aberta:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300",
  lotada:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
  concluida:
    "border-slate-200 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300",
};

export function AdminDashboard() {
  const { organizador } = useAuth();
  const { excursoes, passageiros, reservas, carregando, erro } =
    useAdminDashboardData(organizador?.uid ?? null);
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<"todos" | StatusExcursao>(
    "todos",
  );
  const [modal, setModal] = useState<{ excursao: Excursao | null } | null>(
    null,
  );
  const [excluirModal, setExcluirModal] = useState<Excursao | null>(null);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [linkCopiado, setLinkCopiado] = useState(false);
  /** ID da excursão cujo link está sendo compartilhado (feedback de carregamento). */
  const [compartilhandoId, setCompartilhandoId] = useState<string | null>(null);
  /** ID da excursão cujo link foi copiado (feedback visual "Link copiado!"). */
  const [linkCopiadoId, setLinkCopiadoId] = useState<string | null>(null);

  useEffect(() => {
    if (!linkCopiado) {
      return;
    }

    const timeoutId = window.setTimeout(() => setLinkCopiado(false), 3500);
    return () => window.clearTimeout(timeoutId);
  }, [linkCopiado]);

  const passageirosPorExcursao = useMemo(() => {
    const mapa = new Map<string, Passageiro[]>();
    passageiros.forEach((passageiro) => {
      const lista = mapa.get(passageiro.excursaoId) ?? [];
      lista.push(passageiro);
      mapa.set(passageiro.excursaoId, lista);
    });
    return mapa;
  }, [passageiros]);

  const reservasPorExcursao = useMemo(() => {
    const mapa = new Map<string, Reserva[]>();
    reservas.forEach((reserva) => {
      const lista = mapa.get(reserva.excursaoId) ?? [];
      lista.push(reserva);
      mapa.set(reserva.excursaoId, lista);
    });
    return mapa;
  }, [reservas]);

  const resumos = useMemo(() => {
    const mapa = new Map<
      string,
      ReturnType<typeof calcularResumoFinanceiro>
    >();
    excursoes.forEach((excursao) => {
      mapa.set(
        excursao.id,
        calcularResumoFinanceiro(
          excursao,
          passageirosPorExcursao.get(excursao.id) ?? [],
          reservasPorExcursao.get(excursao.id) ?? [],
        ),
      );
    });
    return mapa;
  }, [excursoes, passageirosPorExcursao, reservasPorExcursao]);

  const excursoesVisiveis = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");

    return excursoes
      .filter((excursao) => {
        const correspondeBusca =
          !termo ||
          excursao.titulo.toLocaleLowerCase("pt-BR").includes(termo) ||
          excursao.destino.toLocaleLowerCase("pt-BR").includes(termo) ||
          excursao.slug.toLocaleLowerCase("pt-BR").includes(termo);
        const correspondeStatus =
          statusFiltro === "todos" || excursao.status === statusFiltro;
        return correspondeBusca && correspondeStatus;
      })
      .sort((a, b) => (a.dataSaida || "").localeCompare(b.dataSaida || ""));
  }, [excursoes, busca, statusFiltro]);

  const lucroProjetadoTotal = useMemo(
    () =>
      Array.from(resumos.values()).reduce(
        (total, resumo) => total + resumo.lucroLiquidoProjetado,
        0,
      ),
    [resumos],
  );

  const slugOrganizador = organizador?.slug ?? "";
  const urlPacotes = `/pacotes/${slugOrganizador}`;

  async function copiarLinkPacotes() {
    const url = `${window.location.origin}${urlPacotes}`;

    try {
      await copiarTexto(url);
      setLinkCopiado(true);
      setErroAcao(null);
    } catch {
      setErroAcao(
        `Não foi possível copiar o link. Abra ${urlPacotes} no navegador e copie o endereço manualmente.`,
      );
    }
  }

  async function compartilharPacotes() {
    const url = `${window.location.origin}${urlPacotes}`;

    await compartilharLink({
      titulo: `Pacotes de excursão — ${organizador?.nomeAgencia ?? "VamoJunto"}`,
      texto:
        "Confira as excursões disponíveis, com datas, valores e vagas atualizadas.",
      url,
    });
  }

  useEffect(() => {
    if (!linkCopiadoId) {
      return;
    }
    const timer = window.setTimeout(() => setLinkCopiadoId(null), 2500);
    return () => window.clearTimeout(timer);
  }, [linkCopiadoId]);

  /**
   * Compartilha uma excursão individual da página /reserva/[slug].
   * Tenta o compartilhamento nativo (`navigator.share`); se não estiver
   * disponível ou falhar, copia a URL para a área de transferência e exibe
   * feedback visual no próprio botão.
   */
  async function handleCompartilharExcursao(excursao: Excursao) {
    const url = `${window.location.origin}/reserva/${excursao.slug}`;
    const texto = [
      `${excursao.titulo} — ${excursao.destino}`,
      formatDateRange(
        excursao.dataSaida,
        excursao.dataRetorno,
        excursao.horarioSaida,
        excursao.horarioRetorno,
      ),
      `${formatCurrency(excursao.valorPassagem)} por pessoa`,
      url,
    ]
      .filter(Boolean)
      .join("\n");

    setCompartilhandoId(excursao.id);
    setErroAcao(null);
    try {
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function"
      ) {
        try {
          await navigator.share({ title: excursao.titulo, text: texto, url });
          return;
        } catch {
          // Usuário cancelou ou falhou: cai no clipboard abaixo.
        }
      }
      // Fallback: copia a URL para a área de transferência.
      await copiarTexto(url);
      setLinkCopiadoId(excursao.id);
    } catch (error) {
      setErroAcao(
        error instanceof Error
          ? error.message
          : "Não foi possível compartilhar a excursão.",
      );
    } finally {
      setCompartilhandoId(null);
    }
  }

  /** Abre o WhatsApp com a mensagem da excursão pronta para enviar. */
  function handleWhatsAppExcursao(excursao: Excursao) {
    const url = `${window.location.origin}/reserva/${excursao.slug}`;
    const texto = [
      `${excursao.titulo} — ${excursao.destino}`,
      formatDateRange(
        excursao.dataSaida,
        excursao.dataRetorno,
        excursao.horarioSaida,
        excursao.horarioRetorno,
      ),
      `${formatCurrency(excursao.valorPassagem)} por pessoa`,
      url,
    ]
      .filter(Boolean)
      .join("\n");
    window.open(
      `https://wa.me/?text=${encodeURIComponent(texto)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  // A exclusão acontece no ExcluirExcursaoModal (confirmação explícita com
  // validação de tenant no serviço); aqui só abrimos o modal. Após excluir, a
  // assinatura em tempo real remove o card da lista sozinho.
  function handleExcluir(excursao: Excursao) {
    setErroAcao(null);
    setExcluirModal(excursao);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            Administração
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Painel geral
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Gerencie excursões, acompanhe ocupação, receita e lucro projetado em
            tempo real.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copiarLinkPacotes}
            className={btnSecondary}
            title={`Copiar a URL pública do seu catálogo (${urlPacotes}) para divulgar`}
          >
            {linkCopiado ? (
              <Check className="size-4 text-emerald-600" />
            ) : (
              <Copy className="size-4" />
            )}
            {linkCopiado ? "Link copiado!" : "Copiar link dos pacotes"}
          </button>
          <button
            type="button"
            onClick={() => void compartilharPacotes()}
            className={btnSecondary}
            title={`Compartilhar o catálogo público ${urlPacotes}`}
          >
            <Share2 className="size-4" />
            Compartilhar pacotes
          </button>
          <button
            type="button"
            onClick={() => setModal({ excursao: null })}
            disabled={!isFirebaseConfigured}
            className={btnPrimary}
          >
            <Plus className="size-4" />
            Nova excursão
          </button>
        </div>
      </div>

      {!isFirebaseConfigured ? (
        <div className="rounded-2xl border border-amber-300/80 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
          <p className="font-semibold">Firebase não configurado</p>
          <p className="mt-1 leading-6">
            Preencha as variáveis <code>NEXT_PUBLIC_FIREBASE_*</code> em{" "}
            <code>.env.local</code> e reinicie o servidor para carregar os dados
            do painel.
          </p>
        </div>
      ) : null}

      {erro ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200">
          <p className="font-semibold">Erro ao carregar os dados</p>
          <p className="mt-1 break-words">{erro}</p>
        </div>
      ) : null}

      {erroAcao ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200">
          {erroAcao}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <BusFront className="size-4 text-orange-600" />
            Excursões
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">
            {excursoes.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <Users className="size-4 text-sky-600" />
            Pessoas a bordo
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">
            {passageiros.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <TrendingUp className="size-4 text-emerald-600" />
            Lucro projetado total
          </p>
          <p
            className={`mt-2 text-2xl font-semibold ${
              lucroProjetadoTotal >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {formatCurrency(lucroProjetadoTotal)}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            className={`${inputClass} pl-9`}
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Buscar por título, destino ou slug..."
            aria-label="Buscar excursões"
          />
        </div>
        <select
          className={`${inputClass} sm:w-48`}
          value={statusFiltro}
          onChange={(event) =>
            setStatusFiltro(event.target.value as "todos" | StatusExcursao)
          }
          aria-label="Filtrar por status"
        >
          <option value="todos">Todos os status</option>
          {STATUS_EXCURSAO.map((status) => (
            <option key={status} value={status}>
              {STATUS_EXCURSAO_LABEL[status]}
            </option>
          ))}
        </select>
      </div>

      {carregando ? (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-80 animate-pulse rounded-3xl border border-slate-200 bg-slate-100/70 dark:border-white/10 dark:bg-white/5"
            />
          ))}
        </div>
      ) : excursoesVisiveis.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center dark:border-white/15 dark:bg-white/[0.03]">
          <BusFront className="size-10 text-slate-400" />
          <p className="mt-3 text-lg font-medium text-slate-700 dark:text-slate-200">
            {excursoes.length === 0
              ? "Nenhuma excursão cadastrada"
              : "Nenhuma excursão encontrada"}
          </p>
          <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            {excursoes.length === 0
              ? "Crie a primeira excursão para começar."
              : "Ajuste a busca ou o filtro de status."}
          </p>
          {excursoes.length === 0 && isFirebaseConfigured ? (
            <button
              type="button"
              onClick={() => setModal({ excursao: null })}
              className={`${btnPrimary} mt-5`}
            >
              <Plus className="size-4" />
              Criar excursão
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {excursoesVisiveis.map((excursao) => {
            const resumo = resumos.get(excursao.id);
            if (!resumo) {
              return null;
            }

            const percentual =
              resumo.vagasPagantes > 0
                ? Math.min(
                    100,
                    Math.round(
                      (resumo.vagasOcupadas / resumo.vagasPagantes) * 100,
                    ),
                  )
                : 0;
            const lucroPositivo = resumo.lucroLiquidoProjetado >= 0;
            const minimoPacotes =
              excursao.minimoPacotes ?? resumo.pontoEquilibrio;
            const minimoExcedeVagas =
              minimoPacotes !== null &&
              minimoPacotes > excursao.vagasPagantes;

            return (
              <article
                key={excursao.id}
                className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-white/10 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300">
                    <BedDouble className="size-3.5" />
                    {TIPO_VIAGEM_LABEL[excursao.tipoViagem]}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyles[excursao.status]}`}
                  >
                    {STATUS_EXCURSAO_LABEL[excursao.status]}
                  </span>
                </div>

                <h2 className="mt-3 text-lg font-semibold leading-snug text-slate-950 dark:text-white">
                  {excursao.titulo}
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                  <MapPin className="size-4 shrink-0" />
                  {excursao.destino}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <CalendarDays className="size-3.5 shrink-0" />
                  {formatDateRange(
                    excursao.dataSaida,
                    excursao.dataRetorno,
                    excursao.horarioSaida,
                    excursao.horarioRetorno,
                  )}
                </p>
                <span className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
                  /{excursao.slug}
                </span>

                <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-500 dark:text-slate-400">
                      Ocupação de vagas pagantes
                    </span>
                    <span className="text-slate-900 dark:text-white">
                      {resumo.vagasOcupadas}/{resumo.vagasPagantes}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className={`h-full rounded-full ${
                        percentual >= 100 ? "bg-amber-500" : "bg-orange-500"
                      }`}
                      style={{ width: `${percentual}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    {resumo.vagasRestantes} vaga{resumo.vagasRestantes !== 1 ? "s" : ""} restante{resumo.vagasRestantes !== 1 ? "s" : ""} {" "}
                    {resumo.totalColo} criança{resumo.totalColo !== 1 ? "s" : ""} de colo
                  </p>
                </div>

                <dl className="mt-4 grid flex-1 grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-white/10">
                    <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <CircleDollarSign className="size-3.5 text-emerald-500" />
                      Receita líquida
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(resumo.receitaLiquida)}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-white/10">
                    <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <Target
                        className={`size-3.5 ${
                          minimoPacotes === null || minimoExcedeVagas
                            ? "text-rose-500"
                            : "text-sky-500"
                        }`}
                      />
                      Mín. passageiros
                    </dt>
                    <dd
                      className={`mt-1 text-sm font-semibold ${
                        minimoPacotes === null || minimoExcedeVagas
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {minimoPacotes === null
                        ? "—"
                        : `${minimoPacotes} de ${excursao.vagasPagantes}`}
                    </dd>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {minimoPacotes === null
                        ? "Valor não cobre o custo variável"
                        : minimoExcedeVagas
                          ? "Meta acima das vagas"
                          : resumo.totalPagantes >= minimoPacotes
                            ? "Meta batida"
                            : `Faltam ${minimoPacotes - resumo.totalPagantes}`}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-white/10">
                    <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <Baby className="size-3.5 text-violet-500" />
                      Colo
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {resumo.totalColo}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-white/10">
                    <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {lucroPositivo ? (
                        <TrendingUp className="size-3.5 text-emerald-500" />
                      ) : (
                        <TrendingDown className="size-3.5 text-rose-500" />
                      )}
                      Lucro projetado
                    </dt>
                    <dd
                      className={`mt-1 text-sm font-semibold ${
                        lucroPositivo
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {formatCurrency(resumo.lucroLiquidoProjetado)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-4 dark:border-white/10">
                  <Link
                    href={`/admin/excursoes/${excursao.id}`}
                    className={`${btnPrimary} flex-1`}
                  >
                    Gerenciar
                    <ArrowUpRight className="size-4" />
                  </Link>
                  <Link
                    href={`/checkin/${excursao.id}`}
                    className="rounded-xl border border-emerald-300 p-2.5 text-emerald-700 transition hover:bg-emerald-50 hover:text-emerald-800 dark:border-emerald-400/30 dark:text-emerald-300 dark:hover:bg-emerald-400/10"
                    aria-label={`Fazer check-in de ${excursao.titulo}`}
                    title="Abrir check-in de embarque"
                  >
                    <BusFront className="size-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setModal({ excursao })}
                    className="rounded-xl border border-slate-300 p-2.5 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label={`Editar ${excursao.titulo}`}
                    title="Editar excursão"
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCompartilharExcursao(excursao)}
                    disabled={compartilhandoId === excursao.id}
                    className={`rounded-xl border p-2.5 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ${
                      compartilhandoId === excursao.id
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300"
                        : linkCopiadoId === excursao.id
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300"
                          : "border-slate-300 text-slate-600 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-slate-900"
                    }`}
                    aria-label={`Compartilhar ${excursao.titulo}`}
                    title="Compartilhar link da excursão"
                  >
                    {compartilhandoId === excursao.id ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : linkCopiadoId === excursao.id ? (
                      <Check className="size-4 text-emerald-600" />
                    ) : (
                      <Share2 className="size-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleWhatsAppExcursao(excursao);
                    }}
                    className="rounded-xl border p-2.5 transition hover:bg-slate-50 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-slate-900"
                    aria-label={`Enviar ${excursao.titulo} pelo WhatsApp`}
                    title="Enviar pelo WhatsApp"
                  >
                    <MessageCircle className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExcluir(excursao)}
                    className={`rounded-xl border p-2.5 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 ${
                      excursao.status === "concluida"
                        ? "border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-400/40 dark:bg-rose-400/10 dark:text-rose-300"
                        : "border-rose-200 text-rose-500 hover:text-rose-700 dark:border-rose-400/25 dark:hover:bg-rose-400/10"
                    }`}
                    aria-label={`Excluir ${excursao.titulo}`}
                    title={
                      excursao.status === "concluida"
                        ? "Excluir excursão finalizada (remove histórico)"
                        : "Excluir excursão"
                    }
                  >
                    <Trash className="size-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-400 dark:text-slate-500">
        <Wallet className="size-3.5" />
        Receita líquida = valor pago - taxa de cartão. Mínimo de passageiros =
        custos fixos ÷ (valor do pacote - custo variável total ÷ vagas),
        arredondado para cima.
      </p>

      {modal ? (
        <ExcursaoFormModal
          excursao={modal.excursao}
          onClose={() => setModal(null)}
        />
      ) : null}

      {excluirModal ? (
        <ExcluirExcursaoModal
          excursao={excluirModal}
          totalPassageiros={
            passageirosPorExcursao.get(excluirModal.id)?.length ?? 0
          }
          totalReservas={reservasPorExcursao.get(excluirModal.id)?.length ?? 0}
          onClose={() => setExcluirModal(null)}
          onExcluida={() => setExcluirModal(null)}
        />
      ) : null}

      {linkCopiado ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-emerald-700 shadow-lg shadow-emerald-900/10 dark:border-emerald-400/30 dark:bg-slate-900 dark:text-emerald-300"
        >
          <Check className="size-4" />
          Link dos pacotes copiado!
          <Link
            href={urlPacotes}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-1 inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-400/10 dark:text-emerald-300 dark:hover:bg-emerald-400/20"
          >
            Abrir
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
