"use client";

import { useMemo, useState } from "react";
import { LoaderCircle, Save, Wallet } from "lucide-react";

import { formatCurrency } from "@/lib/format";
import { createReserva, updateReserva } from "@/services/firestore";
import {
  FORMAS_PAGAMENTO,
  FORMA_PAGAMENTO_LABEL,
  STATUS_PAGAMENTO,
  STATUS_PAGAMENTO_LABEL,
  type Excursao,
  type FormaPagamento,
  type Passageiro,
  type Reserva,
  type StatusPagamento,
} from "@/types";

import {
  btnPrimary,
  btnSecondary,
  Field,
  inputClass,
  Modal,
} from "@/components/admin/ui";

export function PagamentoModal({
  excursao,
  passageiro,
  reserva,
  onClose,
}: {
  excursao: Excursao;
  passageiro: Passageiro;
  reserva?: Reserva | null;
  onClose: () => void;
}) {
  const valorBrutoAcordado =
    reserva?.valorBrutoAcordado ??
    (passageiro.tipoPassageiro === "pagante" ? excursao.valorPassagem : 0);

  const [valorPago, setValorPago] = useState(reserva?.valorPago ?? 0);
  const [taxaCartao, setTaxaCartao] = useState(reserva?.taxaCartao ?? 0);
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>(
    reserva?.formaPagamento ?? "pix",
  );
  const [statusPagamento, setStatusPagamento] = useState<StatusPagamento>(
    reserva?.statusPagamento ??
      (valorBrutoAcordado <= 0 ? "quitado" : "pendente"),
  );
  const [parcelas, setParcelas] = useState(reserva?.parcelas ?? 1);
  const [observacoes, setObservacoes] = useState(reserva?.observacoes ?? "");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const saldo = useMemo(
    () => Math.max(0, valorBrutoAcordado - valorPago),
    [valorBrutoAcordado, valorPago],
  );

  function atualizarPago(valor: number) {
    setValorPago(valor);
    if (valorBrutoAcordado <= 0 || valor >= valorBrutoAcordado) {
      setStatusPagamento("quitado");
    } else if (valor > 0) {
      setStatusPagamento("sinal_pago");
    } else {
      setStatusPagamento("pendente");
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    if (
      statusPagamento === "quitado" &&
      valorBrutoAcordado > 0 &&
      valorPago < valorBrutoAcordado
    ) {
      setErro(
        "Para marcar como quitado, o valor pago deve cobrir o valor acordado.",
      );
      return;
    }

    setSalvando(true);
    try {
      if (reserva) {
        await updateReserva(reserva.id, {
          valorPago,
          taxaCartao,
          formaPagamento,
          statusPagamento,
          parcelas,
          observacoes,
        });
      } else {
        await createReserva(
          {
            excursaoId: excursao.id,
            passageiroId: passageiro.id,
            valorBrutoAcordado,
            taxaCartao,
            valorPago,
            formaPagamento,
            statusPagamento,
            parcelas,
            observacoes,
            checkinIda: false,
            checkinVolta: false,
          },
          excursao.organizadorId,
        );
      }
      onClose();
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível registrar o pagamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="Registrar pagamento"
      description={`${passageiro.nome} · ${excursao.titulo}`}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {erro ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200">
            {erro}
          </div>
        ) : null}

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500 dark:text-slate-400">
              Valor acordado
            </span>
            <strong className="text-slate-900 dark:text-white">
              {formatCurrency(valorBrutoAcordado)}
            </strong>
          </div>
          <div className="mt-2 flex items-center justify-between text-sm">
            <span className="text-slate-500 dark:text-slate-400">
              Saldo em aberto
            </span>
            <strong
              className={
                saldo > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }
            >
              {formatCurrency(saldo)}
            </strong>
          </div>
          <div className="mt-2 flex items-center justify-between text-sm">
            <span className="text-slate-500 dark:text-slate-400">
              Receita líquida paga
            </span>
            <strong className="text-slate-900 dark:text-white">
              {formatCurrency(valorPago - taxaCartao)}
            </strong>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Valor pago (R$)">
            <input
              type="number"
              min={0}
              step="0.01"
              className={inputClass}
              value={valorPago}
              onChange={(event) =>
                atualizarPago(Number(event.target.value) || 0)
              }
            />
          </Field>
          <Field label="Taxa do cartão (R$)">
            <input
              type="number"
              min={0}
              step="0.01"
              className={inputClass}
              value={taxaCartao}
              onChange={(event) =>
                setTaxaCartao(Number(event.target.value) || 0)
              }
            />
          </Field>
          <Field label="Forma de pagamento">
            <select
              className={inputClass}
              value={formaPagamento}
              onChange={(event) =>
                setFormaPagamento(event.target.value as FormaPagamento)
              }
            >
              {FORMAS_PAGAMENTO.map((forma) => (
                <option key={forma} value={forma}>
                  {FORMA_PAGAMENTO_LABEL[forma]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status do pagamento">
            <select
              className={inputClass}
              value={statusPagamento}
              onChange={(event) =>
                setStatusPagamento(event.target.value as StatusPagamento)
              }
            >
              {STATUS_PAGAMENTO.map((status) => (
                <option key={status} value={status}>
                  {STATUS_PAGAMENTO_LABEL[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Parcelas">
            <input
              type="number"
              min={1}
              className={inputClass}
              value={parcelas}
              onChange={(event) =>
                setParcelas(Math.max(1, Number(event.target.value) || 1))
              }
            />
          </Field>
        </div>

        <Field label="Observações do pagamento">
          <textarea
            className={`${inputClass} min-h-20 resize-y`}
            value={observacoes}
            onChange={(event) => setObservacoes(event.target.value)}
            placeholder="Ex.: sinal de R$ 300,00 via Pix; saldo na saída."
          />
        </Field>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end dark:border-white/10">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className={btnPrimary}>
            {salvando ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Salvar pagamento
          </button>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-400 dark:text-slate-500">
          <Wallet className="size-3.5" />
          A receita líquida considera o valor pago menos a taxa do cartão.
        </p>
      </form>
    </Modal>
  );
}
