"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Baby,
  BusFront,
  CalendarDays,
  CircleCheck,
  CircleX,
  IdCard,
  Info,
  LoaderCircle,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";

import { inputClass } from "@/components/admin/ui";
import { useExcursaoAdminData } from "@/hooks/use-admin-data";
import { isFirebaseConfigured } from "@/lib/firebase";
import { formatCurrency, formatDateRange } from "@/lib/format";
import { apenasDigitos } from "@/lib/reserva";
import { definirCheckin } from "@/services/firestore";
import {
  TIPO_PASSAGEIRO_LABEL,
  type Excursao,
  type Passageiro,
  type PeriodoCheckin,
  type Reserva,
  type TipoPassageiro,
} from "@/types";

type FiltroTipo = "todos" | TipoPassageiro;

interface ItemCheckin {
  reserva: Reserva;
  nome: string;
  nomeBusca: string;
  cpf: string;
  cpfDigitos: string;
  tipo: TipoPassageiro;
  poltrona: number | null;
  pontoId: string | null;
  pontoNome: string;
  pontoHorario: string;
  pontoOrdem: number;
  telefone: string;
  contatoEmergencia: string;
  saldo: number;
  embarcado: boolean;
  chave: string;
}

const FILTROS_TIPO: { id: FiltroTipo; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "pagante", label: "Pagante" },
  { id: "colo", label: "Colo" },
];

function normalizarBusca(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function chaveCheckin(reservaId: string, periodo: PeriodoCheckin): string {
  return `${reservaId}:${periodo}`;
}

export function CheckinPanel({ excursaoId }: { excursaoId: string }) {
  const {
    excursao,
    passageiros,
    reservas,
    carregando,
    naoEncontrada,
    erro,
  } = useExcursaoAdminData(excursaoId);

  const [periodo, setPeriodo] = useState<PeriodoCheckin>("ida");
  const [pontoFiltro, setPontoFiltro] = useState("todos");
  const [tipoFiltro, setTipoFiltro] = useState<FiltroTipo>("todos");
  const [busca, setBusca] = useState("");
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const tentativas = useRef<Record<string, number>>({});

  const itensBase = useMemo<ItemCheckin[]>(() => {
    if (!excursao) {
      return [];
    }

    const mapaPassageiros = new Map<string, Passageiro>(
      passageiros.map((passageiro) => [passageiro.id, passageiro]),
    );
    const mapaPontos = new Map(
      excursao.pontosEmbarque.map((ponto) => [ponto.id, ponto]),
    );

    return reservas
      .map((reserva) => {
        const passageiro = mapaPassageiros.get(reserva.passageiroId) ?? null;
        const snapshot = reserva.snapshot ?? null;
        const tipo =
          passageiro?.tipoPassageiro ??
          snapshot?.tipoPassageiro ??
          "pagante";
        const pontoId =
          passageiro?.pontoEmbarqueId ?? snapshot?.pontoEmbarqueId ?? null;
        const ponto = pontoId ? mapaPontos.get(pontoId) : undefined;
        const nome =
          passageiro?.nome ||
          snapshot?.passageiroNome ||
          "Passageiro sem nome";
        const cpf = passageiro?.cpf || snapshot?.passageiroCpf || "";

        return {
          reserva,
          nome,
          nomeBusca: normalizarBusca(nome),
          cpf,
          cpfDigitos: apenasDigitos(cpf),
          tipo,
          poltrona: tipo === "colo" ? null : (passageiro?.poltrona ?? null),
          pontoId,
          pontoNome:
            ponto?.nome || snapshot?.pontoEmbarqueNome || "Ponto a definir",
          pontoHorario:
            ponto?.horario || snapshot?.pontoEmbarqueHorario || "",
          pontoOrdem: ponto?.ordem ?? Number.MAX_SAFE_INTEGER,
          telefone:
            passageiro?.telefone || snapshot?.passageiroTelefone || "",
          contatoEmergencia:
            passageiro?.contatoEmergencia ||
            snapshot?.passageiroContatoEmergencia ||
            "",
          saldo: Math.max(
            0,
            reserva.valorBrutoAcordado - reserva.valorPago,
          ),
          embarcado: Boolean(
            periodo === "ida" ? reserva.checkinIda : reserva.checkinVolta,
          ),
          chave: chaveCheckin(reserva.id, periodo),
        };
      })
      .sort(
        (a, b) =>
          a.pontoOrdem - b.pontoOrdem ||
          (a.poltrona ?? Number.MAX_SAFE_INTEGER) -
            (b.poltrona ?? Number.MAX_SAFE_INTEGER) ||
          a.nome.localeCompare(b.nome, "pt-BR"),
      );
  }, [excursao, passageiros, reservas, periodo]);

  const itens = useMemo(
    () =>
      itensBase.map((item) => ({
        ...item,
        embarcado: overrides[item.chave] ?? item.embarcado,
      })),
    [itensBase, overrides],
  );

  const filtrados = useMemo(() => {
    const termo = normalizarBusca(busca);
    const digitosBusca = apenasDigitos(busca);

    return itens.filter((item) => {
      if (pontoFiltro !== "todos" && item.pontoId !== pontoFiltro) {
        return false;
      }

      if (tipoFiltro !== "todos" && item.tipo !== tipoFiltro) {
        return false;
      }

      if (!termo) {
        return true;
      }

      const combinaNome = item.nomeBusca.includes(termo);
      const combinaDocumento =
        digitosBusca.length > 0 &&
        (item.cpfDigitos.includes(digitosBusca) ||
          (item.poltrona !== null &&
            String(item.poltrona).includes(digitosBusca)));

      return combinaNome || combinaDocumento;
    });
  }, [itens, pontoFiltro, tipoFiltro, busca]);

  const total = filtrados.length;
  const embarcados = filtrados.filter((item) => item.embarcado).length;

  // Quando o Firestore confirma a gravação, o override local pode ser
  // descartado e a tela volta a refletir somente o estado sincronizado.
  useEffect(() => {
    setOverrides((atual) => {
      const entradas = Object.entries(atual);
      if (entradas.length === 0) {
        return atual;
      }

      const proximo = { ...atual };
      let mudou = false;

      for (const [chave, valor] of entradas) {
        const [reservaId, periodoDaChave] = chave.split(":");
        const reserva = reservas.find((item) => item.id === reservaId);

        if (!reserva) {
          delete proximo[chave];
          mudou = true;
          continue;
        }

        const confirmado =
          periodoDaChave === "ida"
            ? Boolean(reserva.checkinIda)
            : Boolean(reserva.checkinVolta);

        if (confirmado === valor) {
          delete proximo[chave];
          mudou = true;
        }
      }

      return mudou ? proximo : atual;
    });
  }, [reservas]);

  useEffect(() => {
    if (!erroAcao) {
      return;
    }

    const timer = window.setTimeout(() => setErroAcao(null), 6000);
    return () => window.clearTimeout(timer);
  }, [erroAcao]);

  async function alternarCheckin(item: ItemCheckin) {
    const alvo = !item.embarcado;
    const chave = item.chave;
    const sequencia = (tentativas.current[chave] ?? 0) + 1;
    tentativas.current[chave] = sequencia;

    setErroAcao(null);
    setOverrides((atual) => ({ ...atual, [chave]: alvo }));

    try {
      await definirCheckin(item.reserva.id, periodo, alvo);
    } catch (error) {
      if (tentativas.current[chave] !== sequencia) {
        return;
      }

      setOverrides((atual) => {
        if (!(chave in atual)) {
          return atual;
        }
        const proximo = { ...atual };
        delete proximo[chave];
        return proximo;
      });
      setErroAcao(
        error instanceof Error
          ? error.message
          : "Não foi possível registrar o check-in. Tente novamente.",
      );
    }
  }

  const semFiltroAtivo =
    pontoFiltro === "todos" && tipoFiltro === "todos" && !busca.trim();

  function limparFiltros() {
    setPontoFiltro("todos");
    setTipoFiltro("todos");
    setBusca("");
  }

  if (!isFirebaseConfigured) {
    return (
      <PaginaCheckin
        excursaoId={excursaoId}
        excursao={excursao}
        rodape={null}
      >
        <EstadoCard
          icone={<Info className="size-8 text-amber-500" />}
          titulo="Firebase não configurado"
          descricao="Preencha as variáveis NEXT_PUBLIC_FIREBASE_* em .env.local para carregar a lista de embarque."
        />
      </PaginaCheckin>
    );
  }

  if (carregando) {
    return (
      <PaginaCheckin
        excursaoId={excursaoId}
        excursao={excursao}
        rodape={null}
      >
        <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
          <LoaderCircle className="size-8 animate-spin text-orange-600" />
          Carregando check-in…
        </div>
      </PaginaCheckin>
    );
  }

  if (naoEncontrada) {
    return (
      <PaginaCheckin
        excursaoId={excursaoId}
        excursao={excursao}
        rodape={null}
      >
        <EstadoCard
          icone={<BusFront className="size-8 text-slate-400" />}
          titulo="Excursão não encontrada"
          descricao="O link pode estar incorreto ou a excursão foi removida do painel."
          acao={
            <Link
              href="/admin"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700"
            >
              <ArrowLeft className="size-4" />
              Voltar ao painel
            </Link>
          }
        />
      </PaginaCheckin>
    );
  }

  if (erro || !excursao) {
    return (
      <PaginaCheckin
        excursaoId={excursaoId}
        excursao={excursao}
        rodape={null}
      >
        <EstadoCard
          icone={<CircleX className="size-8 text-rose-500" />}
          titulo="Não foi possível carregar a lista"
          descricao={
            erro ??
            "Confira a conexão com o Firestore e tente abrir a página novamente."
          }
        />
      </PaginaCheckin>
    );
  }

  return (
    <PaginaCheckin
      excursaoId={excursaoId}
      excursao={excursao}
      rodape={
        <RodapeCheckin
          periodo={periodo}
          embarcados={embarcados}
          total={total}
        />
      }
    >
      <div className="space-y-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPeriodo("ida")}
              aria-pressed={periodo === "ida"}
              className={`flex min-h-14 items-center justify-center gap-2 rounded-xl px-3 text-base font-bold transition ${
                periodo === "ida"
                  ? "bg-orange-600 text-white shadow-sm shadow-orange-600/25"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
              }`}
            >
              <ArrowRight className="size-5" />
              Ida
            </button>
            <button
              type="button"
              onClick={() => setPeriodo("volta")}
              aria-pressed={periodo === "volta"}
              className={`flex min-h-14 items-center justify-center gap-2 rounded-xl px-3 text-base font-bold transition ${
                periodo === "volta"
                  ? "bg-orange-600 text-white shadow-sm shadow-orange-600/25"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
              }`}
            >
              <RefreshCw className="size-5" />
              Volta
            </button>
          </div>
          <p className="px-2 pt-2 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Confira e confirme o embarque na{" "}
            {periodo === "ida" ? "ida" : "volta"} da viagem.
          </p>
        </section>

        {erroAcao ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200"
          >
            <CircleX className="mt-0.5 size-4 shrink-0" />
            <p className="leading-5">{erroAcao}</p>
          </div>
        ) : null}

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              Ponto de embarque
            </p>
            <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
              <FiltroChip
                ativo={pontoFiltro === "todos"}
                onClick={() => setPontoFiltro("todos")}
              >
                Todos
              </FiltroChip>
              {excursao.pontosEmbarque.map((ponto) => (
                <FiltroChip
                  key={ponto.id}
                  ativo={pontoFiltro === ponto.id}
                  onClick={() => setPontoFiltro(ponto.id)}
                >
                  {ponto.nome}
                  <span className="ml-1 opacity-70">{ponto.horario}</span>
                </FiltroChip>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              Tipo de passageiro
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {FILTROS_TIPO.map((filtro) => (
                <button
                  key={filtro.id}
                  type="button"
                  onClick={() => setTipoFiltro(filtro.id)}
                  aria-pressed={tipoFiltro === filtro.id}
                  className={`min-h-11 rounded-xl border px-2 text-sm font-semibold transition ${
                    tipoFiltro === filtro.id
                      ? "border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-400/30 dark:bg-orange-400/10 dark:text-orange-300"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                  }`}
                >
                  {filtro.label}
                </button>
              ))}
            </div>
          </div>

          <label className="relative block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              className={`${inputClass} min-h-12 pl-11 text-base`}
              placeholder="Buscar nome, CPF ou poltrona"
              aria-label="Buscar passageiro por nome, CPF ou poltrona"
              autoComplete="off"
            />
          </label>

          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              <strong className="text-sm text-slate-900 dark:text-white">
                {total}
              </strong>{" "}
              pessoa(s) na lista filtrada
            </span>
            {!semFiltroAtivo ? (
              <button
                type="button"
                onClick={limparFiltros}
                className="font-semibold text-orange-600 hover:text-orange-700 dark:text-orange-400"
              >
                Limpar filtros
              </button>
            ) : null}
          </div>
        </section>

        {filtrados.length === 0 ? (
          <EstadoCard
            icone={<Search className="size-8 text-slate-400" />}
            titulo="Nenhum passageiro encontrado"
            descricao={
              reservas.length === 0
                ? "Ainda não há reservas cadastradas para esta excursão."
                : "Ajuste o ponto, o tipo ou a busca para encontrar o passageiro."
            }
            acao={
              !semFiltroAtivo ? (
                <button
                  type="button"
                  onClick={limparFiltros}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                >
                  Limpar filtros
                </button>
              ) : null
            }
          />
        ) : (
          <div className="space-y-3">
            {filtrados.map((item) => (
              <CartaoCheckin
                key={item.reserva.id}
                item={item}
                periodo={periodo}
                onToggle={alternarCheckin}
              />
            ))}
          </div>
        )}
      </div>
    </PaginaCheckin>
  );
}

function PaginaCheckin({
  excursaoId,
  excursao,
  rodape,
  children,
}: {
  excursaoId: string;
  excursao: Excursao | null;
  rodape: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-slate-950/95">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
          <Link
            href={`/admin/excursoes/${excursaoId}`}
            aria-label="Voltar ao painel da excursão"
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <ArrowLeft className="size-5" />
          </Link>

          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-orange-600 dark:text-orange-400">
              <Ticket className="size-3.5" />
              Check-in de embarque
            </p>
            <h1 className="truncate text-base font-bold text-slate-950 dark:text-white">
              {excursao?.titulo ?? "Carregando excursão…"}
            </h1>
            {excursao ? (
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500 dark:text-slate-400">
                <CalendarDays className="size-3.5" />
                {formatDateRange(
                  excursao.dataSaida,
                  excursao.dataRetorno,
                  excursao.horarioSaida,
                  excursao.horarioRetorno,
                )}
              </p>
            ) : null}
          </div>

          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-orange-600 text-white shadow-sm shadow-orange-600/25">
            <BusFront className="size-5" />
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 pb-44 pt-4">
        {children}
      </main>

      {rodape}
    </div>
  );
}

function RodapeCheckin({
  periodo,
  embarcados,
  total,
}: {
  periodo: PeriodoCheckin;
  embarcados: number;
  total: number;
}) {
  const progresso = total > 0 ? Math.round((embarcados / total) * 100) : 0;

  return (
    <footer
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-700/60 bg-slate-950 text-white shadow-[0_-12px_35px_rgba(15,23,42,0.35)]"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      <div className="mx-auto w-full max-w-3xl px-4 pt-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-base font-semibold text-slate-200">
            Embarcados:{" "}
            <span className="text-2xl font-black text-emerald-400">
              {embarcados}
            </span>{" "}
            / Total: <span className="text-xl font-bold">{total}</span>
          </p>
          <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-200">
            {periodo === "ida" ? "Ida" : "Volta"}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-300"
            style={{ width: `${progresso}%` }}
          />
        </div>
      </div>
    </footer>
  );
}

function FiltroChip({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`min-h-10 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition ${
        ativo
          ? "border-orange-600 bg-orange-600 text-white shadow-sm shadow-orange-600/20"
          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}

function CartaoCheckin({
  item,
  periodo,
  onToggle,
}: {
  item: ItemCheckin;
  periodo: PeriodoCheckin;
  onToggle: (item: ItemCheckin) => void;
}) {
  const colo = item.tipo === "colo";
  const poltrona = colo
    ? "COLO"
    : item.poltrona !== null
      ? `POLTRONA ${item.poltrona}`
      : "POLTRONA —";

  return (
    <article
      className={`rounded-2xl border-2 p-4 shadow-sm transition ${
        item.embarcado
          ? "border-emerald-500 bg-emerald-50/80 dark:border-emerald-400/60 dark:bg-emerald-400/10"
          : item.saldo > 0
            ? "border-amber-300 bg-white dark:border-amber-400/40 dark:bg-slate-900"
            : "border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900"
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] ${
            colo
              ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300"
              : "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-300"
          }`}
        >
          {colo ? <Baby className="size-3.5" /> : <Users className="size-3.5" />}
          {TIPO_PASSAGEIRO_LABEL[item.tipo].toUpperCase()}
        </span>

        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] ${
            colo
              ? "border-violet-200 bg-white text-violet-700 dark:border-violet-400/25 dark:bg-slate-900 dark:text-violet-300"
              : "border-slate-200 bg-white text-slate-700 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          }`}
        >
          <Ticket className="size-3.5" />
          {poltrona}
        </span>

        {item.embarcado ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-white">
            <CircleCheck className="size-3.5" />
            Embarcado
          </span>
        ) : null}
      </div>

      <h2 className="mt-2.5 text-xl font-bold leading-tight text-slate-950 dark:text-white">
        {item.nome}
      </h2>

      {item.cpf ? (
        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
          <IdCard className="size-3.5" />
          CPF {item.cpf}
        </p>
      ) : null}

      <div className="mt-3 space-y-2 text-sm">
        <p className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
          <MapPin className="mt-0.5 size-4 shrink-0 text-orange-500" />
          <span>
            <strong>{item.pontoNome}</strong>
            {item.pontoHorario ? (
              <span className="text-slate-500 dark:text-slate-400">
                {" "}
                · {item.pontoHorario}
              </span>
            ) : null}
          </span>
        </p>

        <div className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
          <Phone className="mt-0.5 size-4 shrink-0 text-orange-500" />
          <div className="min-w-0">
            {item.telefone ? (
              <a
                href={`tel:${apenasDigitos(item.telefone)}`}
                className="font-semibold underline-offset-2 hover:underline"
              >
                {item.telefone}
              </a>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                Telefone não informado
              </span>
            )}
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Emergência: {item.contatoEmergencia || "não informado"}
            </p>
          </div>
        </div>
      </div>

      {item.saldo > 0 ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
          <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.1em]">
            <Wallet className="size-4" />
            Saldo pendente
          </span>
          <strong className="text-base font-black">
            {formatCurrency(item.saldo)}
          </strong>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => onToggle(item)}
        aria-pressed={item.embarcado}
        className={`mt-4 flex min-h-16 w-full touch-manipulation select-none items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-base font-black uppercase tracking-wide transition active:scale-[0.99] ${
          item.embarcado
            ? "border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200 dark:hover:bg-emerald-400/25"
            : "border-orange-700 bg-orange-600 text-white shadow-sm shadow-orange-600/25 hover:bg-orange-700"
        }`}
      >
        <CircleCheck className="size-6 shrink-0" />
        {item.embarcado
          ? "Embarcado — desfazer"
          : `Confirmar embarque · ${periodo === "ida" ? "Ida" : "Volta"}`}
      </button>
    </article>
  );
}

function EstadoCard({
  icone,
  titulo,
  descricao,
  acao,
}: {
  icone: ReactNode;
  titulo: string;
  descricao: string;
  acao?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white/80 px-6 py-12 text-center dark:border-white/15 dark:bg-white/[0.03]">
      {icone}
      <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
        {titulo}
      </h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
        {descricao}
      </p>
      {acao ? <div className="mt-5">{acao}</div> : null}
    </div>
  );
}
