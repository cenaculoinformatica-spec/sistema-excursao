"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Check, CircleCheck, Landmark, LoaderCircle, Save, Wallet, X } from "lucide-react";

import {
  CardPagamentoConfirmacao,
  FormasPagamentoBloco,
} from "@/components/pagamento/pagamento-publico";
import {
  btnPrimary,
  btnSecondary,
  Field,
  inputClass,
} from "@/components/admin/ui";
import { apenasDigitos } from "@/lib/reserva";
import {
  configPagamentoVazio,
  normalizarUrlPagamento,
  sanitizarConfigPagamento,
} from "@/lib/pagamento";
import { updateOrganizador } from "@/services/firestore";
import {
  TIPOS_CHAVE_PIX,
  TIPO_CHAVE_PIX_LABEL,
  type ConfigPagamento,
  type Organizacao,
  type TipoChavePix,
} from "@/types";

function Toggle({
  ativo,
  onChange,
  label,
  hint,
}: {
  ativo: boolean;
  onChange: (valor: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          {label}
        </p>
        {hint ? (
          <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {hint}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={ativo}
        aria-label={label}
        onClick={() => onChange(!ativo)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          ativo
            ? "bg-orange-600"
            : "bg-slate-300 dark:bg-white/15"
        }`}
      >
        <span
          className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${
            ativo ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

/**
 * Modal do painel (/admin) para o organizador configurar as formas e condições
 * de pagamento gravadas em `organizadores/{uid}.configPagamento`. Inclui
 * pré-visualização de como o passageiro verá as instruções na reserva.
 *
 * Renderiza fora da hierarquia do painel (`createPortal(..., document.body)`)
 * para evitar conflitos de `overflow`, `transform`, `z-index` ou containers
 * pais. Estrutura: overlay travado centralizado, cartão com altura limitada
 * (88vh), cabeçalho visível, corpo rolável e rodapé fixo com Cancelar/Salvar
 * sempre acessíveis, sem cortar no topo nem embaixo.
 */
export function ConfigPagamentoModal({
  organizador,
  onClose,
  onSalvo,
}: {
  organizador: Organizacao;
  onClose: () => void;
  onSalvo?: (config: ConfigPagamento) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [form, setForm] = useState<ConfigPagamento>(
    organizador.configPagamento ?? configPagamentoVazio(),
  );
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  /** Referência ao corpo rolável do modal para fazer scroll ao topo ao exibir erros. */
  const corpoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      setMounted(false);
    };
  }, []);

  useEffect(() => {
    if (!salvo) {
      return;
    }
    const timer = window.setTimeout(() => onClose(), 1200);
    return () => window.clearTimeout(timer);
  }, [salvo, onClose]);

  // Fecha com ESC e trava o scroll do body enquanto o modal está aberto.
  useEffect(() => {
    if (!mounted) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mounted, onClose]);

  function atualizar(campo: keyof ConfigPagamento, valor: unknown) {
    setForm((atual) => ({ ...atual, [campo]: valor }));
  }

  /** Rola o corpo do modal para o topo para garantir que o erro fique visível. */
  const rolarParaTopo = useCallback(() => {
    if (corpoRef.current) {
      corpoRef.current.scrollTop = 0;
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    if (form.pixAtivo && !form.pixChave?.trim()) {
      setErro("Informe a chave PIX que os passageiros devem usar.");
      rolarParaTopo();
      return;
    }

    if (form.linkPagamentoAtivo && !normalizarUrlPagamento(form.linkPagamentoUrl)) {
      setErro("Informe a URL do link de pagamento (ex.: Mercado Pago, PagSeguro).");
      rolarParaTopo();
      return;
    }

    const whatsapp = apenasDigitos(form.whatsappComprovante ?? "");
    if (form.whatsappComprovante?.trim() && whatsapp.length < 10) {
      setErro("Informe o WhatsApp com DDD (somente números, ex.: 5199999999).");
      rolarParaTopo();
      return;
    }

    const config = sanitizarConfigPagamento(form);

    setSalvando(true);
    try {
      await updateOrganizador(organizador.uid, { configPagamento: config });
      onSalvo?.(config);
      setSalvo(true);
    } catch (error) {
      const mensagem =
        error instanceof Error ? error.message : "Não foi possível salvar as formas de pagamento.";
      setErro(mensagem);
      rolarParaTopo();
    } finally {
      setSalvando(false);
    }
  }

  if (!mounted) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-black/65 p-4 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Formas de pagamento"
        className="w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900"
      >
        {/* Cabeçalho (sempre visível) */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5 shrink-0 dark:border-white/10">
          <div>
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
              Formas de pagamento
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Essas opções aparecem na página pública de reserva e na passagem
              digital dos seus passageiros.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Fechar"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div ref={corpoRef} className="overflow-y-auto flex-1 min-h-0 px-6 py-5">
          <form id="form-config-pagamento" onSubmit={handleSubmit} className="space-y-6">
            {erro ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200"
              >
                {erro}
              </div>
            ) : null}

            {salvo ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300"
              >
                <CircleCheck className="size-4 shrink-0" />
                Configuração salva! Seus passageiros já verão as opções atualizadas.
              </div>
            ) : null}

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Formulário */}
              <div className="space-y-6">
                <section className="space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                  <Toggle
                    ativo={form.pixAtivo}
                    onChange={(valor) => atualizar("pixAtivo", valor)}
                    label="Aceitar Pix"
                    hint="Mostra a chave PIX na reserva e na passagem digital."
                  />
                  {form.pixAtivo ? (
                    <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-white/10">
                      <Field label="Tipo da chave">
                        <select
                          className={inputClass}
                          value={form.pixTipoChave ?? ""}
                          onChange={(event) =>
                            atualizar(
                              "pixTipoChave",
                              (event.target.value || undefined) as
                                | TipoChavePix
                                | undefined,
                            )
                          }
                        >
                          <option value="">Não informar</option>
                          {TIPOS_CHAVE_PIX.map((tipo) => (
                            <option key={tipo} value={tipo}>
                              {TIPO_CHAVE_PIX_LABEL[tipo]}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Chave PIX">
                        <input
                          className={inputClass}
                          value={form.pixChave ?? ""}
                          onChange={(event) =>
                            atualizar("pixChave", event.target.value)
                          }
                          placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória"
                          required={form.pixAtivo}
                        />
                      </Field>
                      <Field label="Titular da conta">
                        <input
                          className={inputClass}
                          value={form.pixTitular ?? ""}
                          onChange={(event) =>
                            atualizar("pixTitular", event.target.value)
                          }
                          placeholder="Nome do titular"
                        />
                      </Field>
                      <Field label="Banco">
                        <input
                          className={inputClass}
                          value={form.pixBanco ?? ""}
                          onChange={(event) =>
                            atualizar("pixBanco", event.target.value)
                          }
                          placeholder="Ex.: Nubank, Banco do Brasil"
                        />
                      </Field>
                    </div>
                  ) : null}
                </section>

                <section className="space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                  <Toggle
                    ativo={form.linkPagamentoAtivo}
                    onChange={(valor) => atualizar("linkPagamentoAtivo", valor)}
                    label="Aceitar link de pagamento"
                    hint="Cartão/Pix online via Mercado Pago, PagSeguro etc."
                  />
                  {form.linkPagamentoAtivo ? (
                    <div className="grid gap-3 border-t border-slate-100 pt-4 dark:border-white/10">
                      <Field label="URL do link de pagamento">
                        <input
                          type="url"
                          className={inputClass}
                          value={form.linkPagamentoUrl ?? ""}
                          onChange={(event) =>
                            atualizar("linkPagamentoUrl", event.target.value)
                          }
                          placeholder="https://..."
                          required={form.linkPagamentoAtivo}
                        />
                      </Field>
                      <Field label="Descrição exibida" hint='Ex.: "Cartão em até 6x via Mercado Pago".'>
                        <input
                          className={inputClass}
                          value={form.linkPagamentoDescricao ?? ""}
                          onChange={(event) =>
                            atualizar("linkPagamentoDescricao", event.target.value)
                          }
                          placeholder="Cartão em até 6x via Mercado Pago"
                        />
                      </Field>
                    </div>
                  ) : null}
                </section>

                <section className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                  <Toggle
                    ativo={form.dinheiroEmbarqueAtivo}
                    onChange={(valor) => atualizar("dinheiroEmbarqueAtivo", valor)}
                    label="Aceitar dinheiro no embarque"
                    hint="Informa aos passageiros que o pagamento em espécie é aceito no dia da viagem."
                  />
                </section>

                <section className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                  <Field
                    label="Condições de pagamento"
                    hint='Ex.: "Entrada de 30% para garantir a vaga e restante até 5 dias antes da viagem". Aparece na reserva e na passagem.'
                  >
                    <textarea
                      className={`${inputClass} min-h-20 resize-y`}
                      value={form.condicoesTexto ?? ""}
                      onChange={(event) =>
                        atualizar("condicoesTexto", event.target.value)
                      }
                      placeholder="Entrada de 30% para garantir a vaga e restante até 5 dias antes da viagem"
                    />
                  </Field>
                  <Field
                    label="WhatsApp para receber comprovantes"
                    hint="Com DDD, somente números. Se vazio, usa o número global do sistema."
                  >
                    <input
                      className={inputClass}
                      inputMode="tel"
                      value={form.whatsappComprovante ?? ""}
                      onChange={(event) =>
                        atualizar("whatsappComprovante", event.target.value)
                      }
                      placeholder="(51) 99999-9999"
                    />
                  </Field>
                </section>
              </div>

              {/* Pré-visualização de como o passageiro verá */}
              <div className="space-y-4">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  <Wallet className="size-4 text-orange-600" />
                  Pré-visualização para o passageiro
                </p>
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-3 dark:border-white/15 dark:bg-white/[0.02]">
                  <p className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                    Antes de enviar o formulário de reserva
                  </p>
                  <FormasPagamentoBloco config={form} />
                </div>
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-3 dark:border-white/15 dark:bg-white/[0.02]">
                  <p className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                    Tela de confirmação após a reserva
                  </p>
                  <CardPagamentoConfirmacao
                    config={form}
                    excursao={{
                      titulo: "Nome da excursão",
                      destino: "Destino",
                      dataSaida: new Date().toISOString().slice(0, 10),
                    }}
                    nomePassageiro="Nome do passageiro"
                    valorTotal={890}
                  />
                </div>
                <p className="flex items-start gap-1.5 px-1 text-[11px] leading-4 text-slate-400 dark:text-slate-500">
                  <Landmark className="mt-0.5 size-3 shrink-0" />
                  Os exemplos acima usam dados fictícios; na página real aparecem o
                  nome do passageiro, a excursão e o valor da reserva.
                </p>
              </div>
            </div>
          </form>
        </div>

        {/* Rodapé fixo com Cancelar e Salvar (sempre acessíveis) */}
        <div
          className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:flex-col-reverse sm:items-end sm:justify-end shrink-0 px-6 py-4 dark:border-white/10 dark:bg-slate-900/80"
        >
          {erro ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200 w-full sm:w-auto"
            >
              {erro}
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={salvando}
              className={btnSecondary}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-config-pagamento"
              disabled={salvando || salvo}
              className={btnPrimary}
            >
              {salvando ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : salvo ? (
                <Check className="size-4" />
              ) : (
                <Save className="size-4" />
              )}
              {salvo ? "Salvo!" : "Salvar formas de pagamento"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
