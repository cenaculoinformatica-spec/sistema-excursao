"use client";

import { useEffect, useState } from "react";
import {
  Banknote,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Info,
  KeyRound,
  Landmark,
  MessageCircle,
  QrCode,
} from "lucide-react";

import { copiarTexto } from "@/lib/share";
import {
  formasPagamentoExibicao,
  mensagemComprovante,
  montarLinkWhatsAppComprovante,
  normalizarUrlPagamento,
  temInformacaoPagamento,
} from "@/lib/pagamento";
import { formatCurrency } from "@/lib/format";
import {
  TIPO_CHAVE_PIX_LABEL,
  type ConfigPagamento,
  type Excursao,
} from "@/types";

/**
 * Componentes públicos de pagamento por organizador: exibidos na página de
 * reserva (/reserva/[slug]), na confirmação pós-reserva e na passagem digital
 * (/passagem/[id]). Tudo deriva de `organizadores/{uid}.configPagamento`.
 */

const iconesForma = {
  pix: QrCode,
  link: CreditCard,
  dinheiro: Banknote,
} as const;

const tonsForma = {
  pix: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300",
  link: "bg-sky-100 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300",
  dinheiro: "bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300",
} as const;

/**
 * Bloco limpo com as formas de pagamento aceitas e as condições configuradas
 * pelo organizador. Exibido antes do envio do formulário de reserva e como
 * pré-visualização no modal do painel.
 */
export function FormasPagamentoBloco({
  config,
  className = "",
}: {
  config: ConfigPagamento | null | undefined;
  className?: string;
}) {
  if (!temInformacaoPagamento(config)) {
    return null;
  }

  const formas = formasPagamentoExibicao(config);
  const condicoes = config?.condicoesTexto?.trim();

  return (
    <section
      aria-label="Formas de pagamento"
      className={`rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-white/10 dark:bg-white/[0.03] ${className}`}
    >
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
        <KeyRound className="size-4 text-orange-600" />
        Formas de pagamento aceitas
      </h3>

      {formas.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {formas.map((forma) => {
            const Icone = iconesForma[forma.id];
            const detalheLimpo = forma.detalhe?.trim();
            const linkUrl =
              forma.url ||
              (detalheLimpo && /^https?:\/\//i.test(detalheLimpo)
                ? detalheLimpo
                : undefined);
            const urlValido = Boolean(linkUrl);
            const [copiandoLink, setCopiandoLink] = useState(false);

            return (
              <li
                key={forma.id}
                className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-slate-950/40"
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-lg ${tonsForma[forma.id]}`}
                >
                  <Icone className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white">
                    {forma.titulo}
                  </span>
                  {urlValido ? (
                    <>
                      <a
                        href={linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) => {
                          event.stopPropagation();
                        }}
                        className="block truncate text-xs text-sky-600 dark:text-sky-300 hover:underline"
                      >
                        {linkUrl}
                        <ExternalLink className="size-3 inline" />
                      </a>
                      <div className="flex items-center gap-1 mt-1">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void copiarTexto(linkUrl ?? "");
                            setCopiandoLink(true);
                            setTimeout(() => setCopiandoLink(false), 2000);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-sky-50 px-2 py-1 text-xs text-sky-700 dark:bg-sky-400/10 dark:text-sky-300 transition hover:bg-sky-100"
                        >
                          {copiandoLink ? (
                            <Check className="size-3" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                          {copiandoLink ? "Copiado!" : "Copiar"}
                        </button>
                      </div>
                    </>
                  ) : forma.detalhe ? (
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                      {forma.detalhe}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {condicoes ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2.5 text-xs leading-5 text-sky-800 dark:bg-sky-400/10 dark:text-sky-200">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span className="whitespace-pre-line">{condicoes}</span>
        </p>
      ) : null}
    </section>
  );
}

/** Botão "Copiar chave PIX" com feedback visual de sucesso. */
export function BotaoCopiarPix({
  chave,
  className = "",
}: {
  chave: string;
  className?: string;
}) {
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) {
      return;
    }
    const timer = window.setTimeout(() => setCopiado(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copiado]);

  async function handleCopiar() {
    try {
      await copiarTexto(chave);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopiar()}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 ${
        copiado
          ? "bg-emerald-600 text-white shadow-emerald-600/20"
          : "bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
      } ${className}`}
    >
      {copiado ? (
        <>
          <Check className="size-3.5" />
          Chave copiada!
        </>
      ) : (
        <>
          <Copy className="size-3.5" />
          Copiar chave PIX
        </>
      )}
    </button>
  );
}

/**
 * Card de pagamento em destaque exibido logo após o passageiro concluir a
 * reserva: chave PIX copiável, link de pagamento, resumo das condições e
 * botão de comprovante no WhatsApp com mensagem pré-preenchida.
 */
export function CardPagamentoConfirmacao({
  config,
  excursao,
  nomePassageiro,
  valorTotal,
}: {
  config: ConfigPagamento | null | undefined;
  excursao: Pick<Excursao, "titulo" | "destino" | "dataSaida">;
  nomePassageiro: string;
  valorTotal: number;
}) {
  if (!temInformacaoPagamento(config) || !config) {
    return null;
  }

  const pixChave = config.pixChave?.trim() ?? "";
  const pixAtivoComChave = config.pixAtivo && pixChave.length > 0;
  const linkUrlNormalizado = normalizarUrlPagamento(config.linkPagamentoUrl);
  const linkAtivo = config.linkPagamentoAtivo && Boolean(linkUrlNormalizado);
  const condicoes = config.condicoesTexto?.trim();

  const whatsappUrl = montarLinkWhatsAppComprovante(
    config,
    mensagemComprovante({
      nomePassageiro,
      excursaoTitulo: excursao.titulo,
      dataSaida: excursao.dataSaida,
      valor: valorTotal,
    }),
  );

  if (!pixAtivoComChave && !linkAtivo && !condicoes && !whatsappUrl) {
    return null;
  }

  return (
    <section
      aria-label="Instruções de pagamento"
      className="mt-5 rounded-3xl border-2 border-orange-200 bg-gradient-to-b from-orange-50 to-white p-5 text-left shadow-sm sm:p-6 dark:border-orange-400/25 dark:from-orange-400/10 dark:to-slate-900"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-600 dark:text-orange-400">
        Pagamento
      </p>
      <h2 className="mt-1 text-lg font-semibold text-slate-950 dark:text-white">
        Como pagar sua reserva
      </h2>
      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
        Valor total da(s) passagem(s):{" "}
        <strong className="text-slate-900 dark:text-white">
          {formatCurrency(valorTotal)}
        </strong>
        . Use uma das opções abaixo e envie o comprovante.
      </p>

      {pixAtivoComChave ? (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-400/25 dark:bg-emerald-400/10">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            <QrCode className="size-4" />
            Pix
            {config.pixTipoChave
              ? ` · ${TIPO_CHAVE_PIX_LABEL[config.pixTipoChave]}`
              : ""}
          </p>
          <p className="mt-2 break-all rounded-lg bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 dark:bg-slate-950/60 dark:text-white">
            {pixChave}
          </p>
          {config.pixTitular?.trim() ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <Landmark className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              Titular: {config.pixTitular.trim()}
              {config.pixBanco?.trim() ? ` · ${config.pixBanco.trim()}` : ""}
            </p>
          ) : null}
          <BotaoCopiarPix chave={pixChave} className="mt-3 w-full sm:w-auto" />
        </div>
      ) : null}

      {linkAtivo && linkUrlNormalizado ? (
        <a
          href={linkUrlNormalizado}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => {
            event.stopPropagation();
          }}
          className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/60 p-4 transition hover:bg-sky-100 dark:border-sky-400/25 dark:bg-sky-400/10 dark:hover:bg-sky-400/20"
        >
          <span className="flex items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">
              <CreditCard className="size-4.5" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-slate-900 dark:text-white">
                {config.linkPagamentoDescricao?.trim() || "Pagar online"}
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Abre em outra aba
              </span>
            </span>
          </span>
          <ExternalLink className="size-4 shrink-0 text-sky-600 dark:text-sky-300" />
        </a>
      ) : null}

      {config.dinheiroEmbarqueAtivo ? (
        <p className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200">
          <Banknote className="size-4 shrink-0" />
          Também aceito pagamento em dinheiro no embarque.
        </p>
      ) : null}

      {condicoes ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2.5 text-xs leading-5 text-sky-800 dark:bg-sky-400/10 dark:text-sky-200">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span className="whitespace-pre-line">
            <strong className="font-semibold">Condições: </strong>
            {condicoes}
          </span>
        </p>
      ) : null}

      {whatsappUrl ? (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          <MessageCircle className="size-4" />
          Enviar comprovante no WhatsApp
        </a>
      ) : null}
    </section>
  );
}

/**
 * Card discreto da passagem digital: quando há saldo pendente e o organizador
 * cadastrou PIX ou link, oferece copiar a chave ou abrir o link para quitar.
 */
export function CardPagamentoSaldo({
  config,
  saldo,
}: {
  config: ConfigPagamento | null | undefined;
  saldo: number;
}) {
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) {
      return;
    }
    const timer = window.setTimeout(() => setCopiado(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copiado]);

  if (!config || saldo <= 0) {
    return null;
  }

  const pixChave = config.pixAtivo ? config.pixChave?.trim() : "";
  const linkUrl = normalizarUrlPagamento(config.linkPagamentoUrl);

  if (!pixChave && !linkUrl) {
    return null;
  }

  async function handleCopiarPix() {
    if (!pixChave) return;
    try {
      await copiarTexto(pixChave);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/[0.04]">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
        Quitar saldo de {formatCurrency(saldo)}
      </p>

      <div className="mt-2 flex flex-wrap gap-2">
        {pixChave ? (
          <button
            type="button"
            onClick={() => void handleCopiarPix()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
              copiado
                ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-white/10"
            }`}
          >
            {copiado ? (
              <>
                <Check className="size-3.5" />
                PIX copiada!
              </>
            ) : (
              <>
                <Copy className="size-3.5" />
                Copiar chave PIX
              </>
            )}
          </button>
        ) : null}
        {linkUrl ? (
          <a
            href={linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              event.stopPropagation();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-orange-700"
          >
            <CreditCard className="size-3.5" />
            {config.linkPagamentoDescricao?.trim() || "Pagar restante"}
            <ExternalLink className="size-3" />
          </a>
        ) : null}
      </div>

      {pixChave ? (
        <p className="mt-2 break-all font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {pixChave}
        </p>
      ) : null}
    </div>
  );
}
