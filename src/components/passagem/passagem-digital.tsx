"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  Armchair,
  BedDouble,
  BusFront,
  CalendarDays,
  Check,
  CircleCheck,
  CircleX,
  Copy,
  LoaderCircle,
  MapPin,
  Printer,
  Ticket,
  User,
  Wallet,
} from "lucide-react";

import { nomePonto, nomeQuarto } from "@/lib/admin";
import { LogoVamojunto } from "@/components/brand/logo-vamojunto";
import { CardPagamentoSaldo } from "@/components/pagamento/pagamento-publico";
import { temPagamentoOnline } from "@/lib/pagamento";
import { formatCurrency, formatDateRange } from "@/lib/format";
import { isFirebaseConfigured } from "@/lib/firebase";
import { codigoBilhete, linkCheckinTicket, linkPassagem } from "@/lib/passagem";
import { copiarTexto } from "@/lib/share";
import {
  getExcursao,
  getOrganizadorById,
  getPassageiroById,
  getReservaById,
  mensagemErroConsulta,
  mensagemTimeoutConsulta,
  subscribeReservaById,
  TIMEOUT_CONSULTA_MS,
} from "@/services/firestore";
import {
  STATUS_PAGAMENTO_LABEL,
  type Excursao,
  type Organizacao,
  type Passageiro,
  type Reserva,
} from "@/types";

const statusPagamentoStyles: Record<Reserva["statusPagamento"], string> = {
  pendente:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-300",
  sinal_pago:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
  quitado:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300",
};

export function PassagemDigital({ reservaId }: { reservaId: string }) {
  const [reserva, setReserva] = useState<Reserva | null>(null);
  const [excursao, setExcursao] = useState<Excursao | null>(null);
  const [passageiro, setPassageiro] = useState<Passageiro | null>(null);
  const [organizador, setOrganizador] = useState<Organizacao | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  // O QR só é montado no cliente (precisa de window.location.origin).
  const [qrValue, setQrValue] = useState("");

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setErro(
        "Firebase não configurado. Preencha as variáveis NEXT_PUBLIC_FIREBASE_* em .env.local.",
      );
      setCarregando(false);
      return;
    }

    let ativo = true;
    let relacionadosCarregados = false;

    const carregarRelacionados = async (dadosReserva: Reserva) => {
      if (relacionadosCarregados) {
        return;
      }
      relacionadosCarregados = true;

      try {
        const dadosExcursao = await getExcursao(dadosReserva.excursaoId);
        const organizadorId =
          dadosReserva.organizadorId || dadosExcursao?.organizadorId || "";
        const [dadosPassageiro, dadosOrganizador] = await Promise.all([
          getPassageiroById(dadosReserva.passageiroId),
          organizadorId
            ? getOrganizadorById(organizadorId).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!ativo) return;
        setPassageiro(dadosPassageiro);
        setExcursao(dadosExcursao);
        setOrganizador(dadosOrganizador);
      } catch {
        // Sem passageiro/excursão carregados, o snapshot da reserva serve de
        // fallback para nome, ponto e dados da viagem.
      }
    };

    const timeoutId = window.setTimeout(() => {
      if (!ativo) return;
      setErro(mensagemTimeoutConsulta());
      setCarregando(false);
    }, TIMEOUT_CONSULTA_MS);

    // Assinatura em tempo real: o cartão reflete o embarque assim que o QR é
    // validado no check-in. Fallback com leitura direta abaixo.
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeReservaById(
        reservaId,
        (dados) => {
          if (!ativo) return;
          window.clearTimeout(timeoutId);
          setReserva(dados);
          setCarregando(false);
          if (dados) {
            setQrValue(linkCheckinTicket(dados.excursaoId, dados.id));
            void carregarRelacionados(dados);
          }
        },
        (error) => {
          if (!ativo) return;
          window.clearTimeout(timeoutId);
          setErro(mensagemErroConsulta(error));
          setCarregando(false);
        },
      );
    } catch (error) {
      window.clearTimeout(timeoutId);
      setErro(mensagemErroConsulta(error));
      setCarregando(false);
    }

    void getReservaById(reservaId)
      .then((dados) => {
        if (!ativo) return;
        window.clearTimeout(timeoutId);
        setReserva(dados);
        setCarregando(false);
        if (dados) {
          setQrValue((atual) =>
            atual || linkCheckinTicket(dados.excursaoId, dados.id),
          );
          void carregarRelacionados(dados);
        }
      })
      .catch((error) => {
        if (!ativo) return;
        window.clearTimeout(timeoutId);
        setErro(mensagemErroConsulta(error));
        setCarregando(false);
      });

    return () => {
      ativo = false;
      window.clearTimeout(timeoutId);
      unsubscribe();
    };
  }, [reservaId]);

  async function handleCopiarLink() {
    if (!reserva) return;
    try {
      await copiarTexto(linkPassagem(reserva.id));
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2500);
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível copiar o link da passagem.",
      );
    }
  }

  if (!isFirebaseConfigured || erro) {
    return (
      <PaginaPassagem>
        <EstadoPassagem
          icone={<CircleX className="size-8 text-rose-500" />}
          titulo="Passagem indisponível"
          descricao={erro ?? "Não foi possível carregar a passagem."}
        />
      </PaginaPassagem>
    );
  }

  if (carregando) {
    return (
      <PaginaPassagem>
        <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
          <LoaderCircle className="size-8 animate-spin text-orange-600" />
          Carregando passagem digital…
        </div>
      </PaginaPassagem>
    );
  }

  if (!reserva) {
    return (
      <PaginaPassagem>
        <EstadoPassagem
          icone={<Ticket className="size-8 text-slate-400" />}
          titulo="Passagem não encontrada"
          descricao="O link pode estar incorreto ou a reserva foi removida."
          acao={
            <Link
              href="/pacotes"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700"
            >
              Ver pacotes disponíveis
            </Link>
          }
        />
      </PaginaPassagem>
    );
  }

  const snapshot = reserva.snapshot ?? null;
  const saldo = Math.max(0, reserva.valorBrutoAcordado - reserva.valorPago);
  const tituloExcursao =
    excursao?.titulo || snapshot?.excursaoTitulo || "Excursão";
  const destino = excursao?.destino || "";
  const periodoViagem = excursao
    ? formatDateRange(
        excursao.dataSaida,
        excursao.dataRetorno,
        excursao.horarioSaida,
        excursao.horarioRetorno,
      )
    : snapshot?.dataSaida || "—";
  const nomePassageiro =
    passageiro?.nome || snapshot?.passageiroNome || "Passageiro";
  const pontoNome = excursao
    ? nomePonto(excursao, passageiro?.pontoEmbarqueId ?? snapshot?.pontoEmbarqueId ?? null)
    : snapshot?.pontoEmbarqueNome || "A definir";
  const pontoHorario =
    (excursao &&
      excursao.pontosEmbarque.find(
        (ponto) =>
          ponto.id === (passageiro?.pontoEmbarqueId ?? snapshot?.pontoEmbarqueId),
      )?.horario) ||
    snapshot?.pontoEmbarqueHorario ||
    "";
  const ehColo =
    (passageiro?.tipoPassageiro ?? snapshot?.tipoPassageiro) === "colo";
  const poltronaLabel = ehColo
    ? "COLO"
    : passageiro?.poltrona !== null && passageiro?.poltrona !== undefined
      ? `Poltrona ${passageiro.poltrona}`
      : "A definir";
  const quartoLabel = excursao
    ? nomeQuarto(excursao, passageiro?.quartoId ?? null)
    : "—";
  const cancelada = reserva.status === "cancelada";
  const embarcadoIda = reserva.checkinIda;
  const embarcadoVolta = reserva.checkinVolta;

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6 print:bg-white dark:bg-slate-950">
      {/* Ações visíveis só na tela — escondidas na impressão/PDF. */}
      <div className="no-print mx-auto mb-4 flex w-full max-w-md flex-wrap items-center justify-between gap-2">
        <Link
          href="/pacotes"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
        >
          ← Pacotes
        </Link>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700"
          >
            <Printer className="size-4" />
            Imprimir / Salvar PDF
          </button>
          <button
            type="button"
            onClick={() => void handleCopiarLink()}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold shadow-sm transition ${
              copiado
                ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            }`}
          >
            {copiado ? (
              <>
                <Check className="size-4" />
                Link copiado!
              </>
            ) : (
              <>
                <Copy className="size-4" />
                Copiar link
              </>
            )}
          </button>
        </div>
      </div>

      {erro ? (
        <p
          role="alert"
          className="no-print mx-auto mb-4 w-full max-w-md rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200"
        >
          {erro}
        </p>
      ) : null}

      {/* Cartão de embarque */}
      <main className="passagem-card mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-slate-900">
        <div className="bg-orange-600 px-6 py-5 text-white">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-lg font-black tracking-wide">
              <BusFront className="size-6" />
              {(organizador?.nomeAgencia ?? "VAMOJUNTO").toUpperCase()}
            </p>
            <span className="rounded-full bg-white/20 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em]">
              Passagem digital
            </span>
          </div>
          <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.22em] text-orange-100">
            Cartão de embarque
          </p>
          <h1 className="mt-1 text-2xl font-black leading-tight">
            {tituloExcursao}
          </h1>
          {destino ? (
            <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-orange-100">
              <MapPin className="size-4 shrink-0" />
              {destino}
            </p>
          ) : null}
        </div>

        <div className="space-y-4 px-6 py-6">
          {cancelada ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-300"
            >
              <CircleX className="size-4 shrink-0" />
              Reserva cancelada
            </div>
          ) : null}

          <div className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-orange-500" />
            <span className="font-semibold">{periodoViagem}</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                <User className="size-3.5" />
                Passageiro
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {nomePassageiro}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                <MapPin className="size-3.5" />
                Embarque
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {pontoNome}
                {pontoHorario ? (
                  <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {pontoHorario}
                  </span>
                ) : null}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                <Armchair className="size-3.5" />
                Poltrona
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {poltronaLabel}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                <BedDouble className="size-3.5" />
                Quarto
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {quartoLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${statusPagamentoStyles[reserva.statusPagamento]}`}
            >
              {STATUS_PAGAMENTO_LABEL[reserva.statusPagamento]}
            </span>
            {embarcadoIda ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
                <CircleCheck className="size-3.5" />
                Embarcou (ida)
              </span>
            ) : null}
            {embarcadoVolta ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
                <CircleCheck className="size-3.5" />
                Embarcou (volta)
              </span>
            ) : null}
          </div>

          {saldo > 0 ? (
            <p className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
              <Wallet className="size-4 shrink-0" />
              Saldo pendente:{" "}
              <strong className="font-black">{formatCurrency(saldo)}</strong>
            </p>
          ) : null}

          {saldo > 0 && temPagamentoOnline(organizador?.configPagamento) ? (
            <CardPagamentoSaldo
              config={organizador?.configPagamento}
              saldo={saldo}
            />
          ) : null}

          {/* Perfuração do bilhete */}
          <div className="border-t-2 border-dashed border-slate-200 dark:border-white/10" />

          <div className="flex flex-col items-center gap-3 py-1 text-center">
            {qrValue ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10">
                <QRCodeSVG
                  value={qrValue}
                  size={176}
                  level="M"
                  fgColor="#0f172a"
                  bgColor="#ffffff"
                />
              </div>
            ) : (
              <div className="grid size-[192px] place-items-center rounded-2xl border border-dashed border-slate-300 dark:border-white/15">
                <LoaderCircle className="size-6 animate-spin text-slate-400" />
              </div>
            )}
            <p className="font-mono text-lg font-black tracking-[0.3em] text-slate-900 dark:text-white">
              {codigoBilhete(reserva.id)}
            </p>
            <p className="max-w-xs text-xs leading-5 text-slate-500 dark:text-slate-400">
              Aponte a câmera do celular para o QR Code acima no momento do
              embarque. Guarde este cartão no celular ou imprima.
            </p>
          </div>
        </div>

        <div className="border-t border-slate-100 bg-slate-50 px-6 py-3 text-center dark:border-white/5 dark:bg-white/[0.03]">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
            Bilhete nº {codigoBilhete(reserva.id)} ·{" "}
            {organizador?.nomeAgencia ?? "VamoJunto"}
          </p>
        </div>
      </main>

      <p className="no-print mx-auto mt-4 max-w-md text-center text-xs text-slate-500 dark:text-slate-400">
        Em caso de dúvida, fale com a organização da excursão pelo WhatsApp.
      </p>

      <p className="no-print mx-auto mt-2 flex max-w-md items-center justify-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
        <LogoVamojunto altura={14} />
        <span>
          Desenvolvido com <strong className="font-semibold">VamoJunto</strong> •
          Gestão de Excursões
        </span>
      </p>
    </div>
  );
}

function PaginaPassagem({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6 print:bg-white dark:bg-slate-950">
      <main className="mx-auto w-full max-w-md">{children}</main>
    </div>
  );
}

function EstadoPassagem({
  icone,
  titulo,
  descricao,
  acao,
}: {
  icone: React.ReactNode;
  titulo: string;
  descricao: string;
  acao?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white/80 px-6 py-12 text-center dark:border-white/15 dark:bg-white/[0.03]">
      {icone}
      <h1 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
        {titulo}
      </h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
        {descricao}
      </p>
      {acao ? <div className="mt-5">{acao}</div> : null}
    </div>
  );
}
