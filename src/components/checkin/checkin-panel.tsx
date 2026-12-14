"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Html5Qrcode } from "html5-qrcode";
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
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  Ticket,
  Users,
  Wallet,
  X,
} from "lucide-react";

import { inputClass } from "@/components/admin/ui";
import { useAuth } from "@/components/auth/auth-provider";
import { useExcursaoAdminData } from "@/hooks/use-admin-data";
import { isFirebaseConfigured } from "@/lib/firebase";
import { formatCurrency, formatDateRange } from "@/lib/format";
import { extrairTicketDoTexto } from "@/lib/passagem";
import { apenasDigitos } from "@/lib/reserva";
import {
  definirCheckin,
  getPassageiroById,
  getReservaById,
  registrarEmbarquePorTicket,
} from "@/services/firestore";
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

/** Resultado da validação de um ticket (QR Code da passagem digital). */
type ResultadoQr =
  | {
      tipo: "embarcou" | "ja_embarcado";
      periodo: PeriodoCheckin;
      nome: string;
      poltrona: string;
      saldo: number;
      horario: string;
    }
  | { tipo: "invalido"; motivo: string };

function formatarHora(data: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(data);
}

export function CheckinPanel({
  excursaoId,
  ticketInicial,
}: {
  excursaoId: string;
  /** Ticket vindo de `?ticket=` na URL (QR lido pela câmera nativa). */
  ticketInicial?: string | null;
}) {
  const { organizador } = useAuth();
  const {
    excursao,
    passageiros,
    reservas,
    carregando,
    naoEncontrada,
    erro,
  } = useExcursaoAdminData(excursaoId, organizador?.uid ?? null);

  const [periodo, setPeriodo] = useState<PeriodoCheckin>("ida");
  const [pontoFiltro, setPontoFiltro] = useState("todos");
  const [tipoFiltro, setTipoFiltro] = useState<FiltroTipo>("todos");
  const [busca, setBusca] = useState("");
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const tentativas = useRef<Record<string, number>>({});
  const [resultadoQr, setResultadoQr] = useState<ResultadoQr | null>(null);
  const [escaneando, setEscaneando] = useState(false);
  const [erroScanner, setErroScanner] = useState<string | null>(null);
  const scannerContainerRef = useRef<HTMLDivElement | null>(null);
  const html5QrRef = useRef<Html5Qrcode | null>(null);
  const ticketProcessadoRef = useRef<string | null>(null);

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

  /**
   * Valida um ticket lido do QR Code (pela URL `?ticket=` ou pela câmera):
   * confirma o embarque no Firestore ou informa o motivo da rejeição.
   */
  async function validarTicket(textoLido: string) {
    const { excursaoId: excursaoLida, ticket } =
      extrairTicketDoTexto(textoLido);

    if (!ticket) {
      setResultadoQr({
        tipo: "invalido",
        motivo: "O QR Code não contém um ticket válido.",
      });
      return;
    }

    setErroAcao(null);

    try {
      const reserva = await getReservaById(ticket);

      if (!reserva) {
        setResultadoQr({
          tipo: "invalido",
          motivo:
            "Ticket não encontrado. Confira se o QR Code é de uma passagem da Rota Certa.",
        });
        return;
      }

      if (excursaoLida && excursaoLida !== excursaoId) {
        setResultadoQr({
          tipo: "invalido",
          motivo: "Este ticket pertence a outra excursão.",
        });
        return;
      }

      if (reserva.excursaoId !== excursaoId) {
        setResultadoQr({
          tipo: "invalido",
          motivo: "Este ticket pertence a outra excursão.",
        });
        return;
      }

      // Isolamento estrito multi-tenant: o ticket só vale se houver um
      // organizador logado (uid não vazio) e a reserva for dele.
      if (!organizador?.uid || reserva.organizadorId !== organizador.uid) {
        setResultadoQr({
          tipo: "invalido",
          motivo: "Este ticket pertence a outro organizador.",
        });
        return;
      }

      if (reserva.status === "cancelada") {
        setResultadoQr({
          tipo: "invalido",
          motivo: "Esta reserva foi cancelada.",
        });
        return;
      }

      let passageiro =
        passageiros.find((item) => item.id === reserva.passageiroId) ?? null;
      if (!passageiro) {
        passageiro = await getPassageiroById(reserva.passageiroId).catch(
          () => null,
        );
      }

      const snapshot = reserva.snapshot ?? null;
      const nome =
        passageiro?.nome || snapshot?.passageiroNome || "Passageiro";
      const tipo =
        passageiro?.tipoPassageiro ?? snapshot?.tipoPassageiro ?? "pagante";
      const poltrona =
        tipo === "colo"
          ? "COLO"
          : passageiro?.poltrona !== null && passageiro?.poltrona !== undefined
            ? `Poltrona ${passageiro.poltrona}`
            : "Poltrona —";
      const saldo = Math.max(
        0,
        reserva.valorBrutoAcordado - reserva.valorPago,
      );

      // Ida primeiro; se já embarcou na ida, a validação vale para a volta.
      const periodoAlvo: PeriodoCheckin = reserva.checkinIda ? "volta" : "ida";
      const jaEmbarcado =
        periodoAlvo === "ida" ? reserva.checkinIda : reserva.checkinVolta;

      setPeriodo(periodoAlvo);

      if (!jaEmbarcado) {
        await registrarEmbarquePorTicket(reserva.id, periodoAlvo);
        // Reflete imediatamente na lista, sem esperar o snapshot do Firestore.
        setOverrides((atual) => ({
          ...atual,
          [chaveCheckin(reserva.id, periodoAlvo)]: true,
        }));
        setResultadoQr({
          tipo: "embarcou",
          periodo: periodoAlvo,
          nome,
          poltrona,
          saldo,
          horario: formatarHora(new Date()),
        });
      } else {
        const embarcouEm = reserva.embarcouEm?.toDate() ?? null;
        setResultadoQr({
          tipo: "ja_embarcado",
          periodo: periodoAlvo,
          nome,
          poltrona,
          saldo,
          horario: embarcouEm
            ? formatarHora(embarcouEm)
            : "horário não registrado",
        });
      }
    } catch (error) {
      setResultadoQr({
        tipo: "invalido",
        motivo:
          error instanceof Error
            ? error.message
            : "Não foi possível validar o ticket. Tente novamente.",
      });
    }
  }

  // Ticket vindo da URL (?ticket=...) quando a câmera nativa lê o QR da
  // passagem digital — valida assim que a página abre.
  useEffect(() => {
    if (!ticketInicial || ticketProcessadoRef.current === ticketInicial) {
      return;
    }
    if (!isFirebaseConfigured) {
      return;
    }
    ticketProcessadoRef.current = ticketInicial;
    void validarTicket(ticketInicial);
    // validarTicket é redeclarada a cada render; o ref evita revalidar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketInicial]);

  async function abrirScanner() {
    setErroScanner(null);
    setEscaneando(true);
    // Espera o container do leitor ser montado antes de ligar a câmera.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );

    try {
      // Import dinâmico: html5-qrcode acessa a câmera/DOM só no cliente.
      const { Html5Qrcode } = await import("html5-qrcode");
      const container = scannerContainerRef.current;
      if (!container) {
        throw new Error("Leitor de QR não inicializou.");
      }
      const instancia = new Html5Qrcode(container.id);
      html5QrRef.current = instancia;
      await instancia.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 260, height: 260 } },
        (texto) => {
          void fecharScanner().then(() => validarTicket(texto));
        },
        () => {
          // Falhas de frame individual são esperadas; ignoramos.
        },
      );
    } catch {
      setEscaneando(false);
      setErroScanner(
        "Não foi possível abrir a câmera. Verifique se o navegador tem permissão de acesso à câmera e tente novamente.",
      );
    }
  }

  async function fecharScanner() {
    const instancia = html5QrRef.current;
    html5QrRef.current = null;
    setEscaneando(false);
    if (instancia) {
      try {
        await instancia.stop();
      } catch {
        // Câmera já estava parada.
      }
      try {
        instancia.clear();
      } catch {
        // Container já removido.
      }
    }
  }

  // Libera a câmera ao desmontar o painel.
  useEffect(() => {
    return () => {
      const instancia = html5QrRef.current;
      html5QrRef.current = null;
      if (instancia) {
        void instancia
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              instancia.clear();
            } catch {
              // ignora
            }
          });
      }
    };
  }, []);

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

  // Isolamento estrito: sem organizador logado (uid não vazio) ou excursão de
  // outro tenant, o check-in nem carrega — cai na tela de "não encontrada".
  if (!organizador?.uid || naoEncontrada) {
    return (
      <PaginaCheckin
        excursaoId={excursaoId}
        excursao={null}
        rodape={null}
      >
        <EstadoCard
          icone={<BusFront className="size-8 text-slate-400" />}
          titulo="Excursão não encontrada"
          descricao="O link pode estar incorreto, a excursão foi removida ou pertence a outro organizador."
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
      <>
        {escaneando ? (
          <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 p-4">
            <div className="mx-auto flex w-full max-w-md items-center justify-between text-white">
              <p className="flex items-center gap-2 text-base font-bold">
                <QrCode className="size-5 text-orange-400" />
                Escanear QR Code
              </p>
              <button
                type="button"
                onClick={() => void fecharScanner()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <X className="size-4" />
                Fechar
              </button>
            </div>
            <div className="mx-auto mt-4 w-full max-w-md overflow-hidden rounded-2xl bg-white p-2 shadow-xl">
              <div
                id="leitor-qr-checkin"
                ref={scannerContainerRef}
                className="w-full [&>video]:w-full"
              />
            </div>
            <p className="mx-auto mt-3 max-w-md text-center text-sm text-slate-300">
              Aponte a câmera para o QR Code da passagem digital do passageiro.
            </p>
          </div>
        ) : null}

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
          <button
            type="button"
            onClick={() => void abrirScanner()}
            disabled={escaneando}
            className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-orange-300 bg-orange-50 px-3 text-sm font-bold text-orange-700 transition hover:bg-orange-100 disabled:opacity-60 dark:border-orange-400/30 dark:bg-orange-400/10 dark:text-orange-300 dark:hover:bg-orange-400/15"
          >
            <ScanLine className="size-5" />
            Escanear QR Code da passagem
          </button>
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

        {resultadoQr ? (
          <ResultadoQrBanner
            resultado={resultadoQr}
            onFechar={() => setResultadoQr(null)}
          />
        ) : null}

        {erroScanner ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200"
          >
            <Info className="mt-0.5 size-4 shrink-0" />
            <p className="leading-5">{erroScanner}</p>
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
      </>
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

/** Banner de feedback da validação do QR Code (verde/âmbar/vermelho). */
function ResultadoQrBanner({
  resultado,
  onFechar,
}: {
  resultado: ResultadoQr;
  onFechar: () => void;
}) {
  if (resultado.tipo === "invalido") {
    return (
      <section
        role="alert"
        className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 shadow-sm dark:border-rose-400/40 dark:bg-rose-400/10"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="flex items-center gap-2 text-base font-black uppercase tracking-wide text-rose-700 dark:text-rose-300">
            <CircleX className="size-5 shrink-0" />
            Ticket inválido
          </p>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar aviso"
            className="rounded-lg p-1 text-rose-400 transition hover:bg-rose-100 dark:hover:bg-rose-400/15"
          >
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-2 text-sm leading-6 text-rose-800 dark:text-rose-200">
          {resultado.motivo}
        </p>
      </section>
    );
  }

  const embarcou = resultado.tipo === "embarcou";

  return (
    <section
      role="status"
      className={`rounded-2xl border-2 p-4 shadow-sm ${
        embarcou
          ? "border-emerald-500 bg-emerald-50 dark:border-emerald-400/60 dark:bg-emerald-400/10"
          : "border-amber-400 bg-amber-50 dark:border-amber-400/50 dark:bg-amber-400/10"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className={`flex items-center gap-2 text-base font-black uppercase tracking-wide ${
            embarcou
              ? "text-emerald-700 dark:text-emerald-300"
              : "text-amber-700 dark:text-amber-300"
          }`}
        >
          <CircleCheck className="size-5 shrink-0" />
          {embarcou ? "Embarque confirmado!" : "Passageiro já embarcado"}
        </p>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar aviso"
          className={`rounded-lg p-1 transition ${
            embarcou
              ? "text-emerald-500 hover:bg-emerald-100 dark:hover:bg-emerald-400/15"
              : "text-amber-500 hover:bg-amber-100 dark:hover:bg-amber-400/15"
          }`}
        >
          <X className="size-4" />
        </button>
      </div>

      <h2 className="mt-2 text-xl font-bold leading-tight text-slate-950 dark:text-white">
        {resultado.nome}
      </h2>

      <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
        <span className="rounded-full bg-white px-2.5 py-1 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
          {resultado.poltrona}
        </span>
        <span className="rounded-full bg-white px-2.5 py-1 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
          {resultado.periodo === "ida" ? "Ida" : "Volta"}
        </span>
        <span className="rounded-full bg-white px-2.5 py-1 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
          {embarcou ? "Validado" : "Já validado"} às {resultado.horario}
        </span>
      </div>

      {resultado.saldo > 0 ? (
        <p className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-100/70 px-3 py-2 text-xs font-bold text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200">
          <Wallet className="size-4 shrink-0" />
          Saldo financeiro pendente: {formatCurrency(resultado.saldo)}
        </p>
      ) : null}
    </section>
  );
}
