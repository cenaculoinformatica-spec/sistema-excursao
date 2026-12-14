"use client";

import { useState } from "react";
import { AlertTriangle, LoaderCircle, Trash2 } from "lucide-react";

import {
  btnDanger,
  btnSecondary,
  Modal,
} from "@/components/admin/ui";
import { useAuth } from "@/components/auth/auth-provider";
import { deleteExcursaoCompleta } from "@/services/firestore";
import {
  STATUS_EXCURSAO_LABEL,
  type Excursao,
} from "@/types";

/**
 * Modal de confirmação explícita para excluir uma excursão (inclusive quando
 * já está finalizada/concluída). Remove em lote a excursão e as reservas e
 * passageiros vinculados, validando que pertencem ao organizador logado.
 */
export function ExcluirExcursaoModal({
  excursao,
  totalPassageiros = 0,
  totalReservas = 0,
  onClose,
  onExcluida,
}: {
  excursao: Excursao;
  totalPassageiros?: number;
  totalReservas?: number;
  onClose: () => void;
  onExcluida: () => void;
}) {
  const { user } = useAuth();
  const [confirmado, setConfirmado] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const finalizada = excursao.status === "concluida";

  async function handleExcluir() {
    if (!user?.uid || !confirmado || excluindo) {
      return;
    }

    setExcluindo(true);
    setErro(null);
    try {
      // Validação de tenant acontece no serviço: só exclui se a excursão
      // pertencer a organizadorId === user.uid.
      await deleteExcursaoCompleta(excursao.id, user.uid);
      onExcluida();
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível excluir a excursão. Tente novamente.",
      );
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="Excluir excursão"
      description={`"${excursao.titulo}" · status: ${STATUS_EXCURSAO_LABEL[excursao.status]}`}
    >
      <div className="space-y-5">
        {erro ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200"
          >
            {erro}
          </div>
        ) : null}

        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-400/25 dark:bg-rose-400/10">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="text-sm leading-6 text-rose-900 dark:text-rose-200">
            <p className="font-semibold">Esta ação é permanente e não pode ser desfeita.</p>
            <p className="mt-1">
              Serão removidos <strong>{totalPassageiros} passageiro(s)</strong> e{" "}
              <strong>{totalReservas} reserva(s)</strong> vinculados a esta
              excursão, além do próprio cadastro.
            </p>
          </div>
        </div>

        {finalizada ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
            <p className="font-semibold">
              Atenção: esta excursão está finalizada (concluída).
            </p>
            <p className="mt-1">
              A exclusão apaga também o histórico de passageiros, reservas,
              pagamentos e check-ins desta viagem. Se precisar manter o
              registro, cancele e use outra ação.
            </p>
          </div>
        ) : null}

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 p-3.5 text-sm text-slate-700 transition has-[:checked]:border-rose-300 has-[:checked]:bg-rose-50/60 dark:border-white/10 dark:text-slate-200 dark:has-[:checked]:border-rose-400/30 dark:has-[:checked]:bg-rose-400/10">
          <input
            type="checkbox"
            checked={confirmado}
            onChange={(event) => setConfirmado(event.target.checked)}
            className="mt-0.5 size-4 accent-rose-600"
          />
          <span>
            Entendi que a exclusão de <strong>“{excursao.titulo}”</strong> é
            permanente e remove todos os registros vinculados.
          </span>
        </label>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end dark:border-white/10">
          <button
            type="button"
            onClick={onClose}
            className={btnSecondary}
            disabled={excluindo}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleExcluir()}
            disabled={!confirmado || excluindo || !user?.uid}
            className={btnDanger}
          >
            {excluindo ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Trash2 className="size-4" />
            )}
            {excluindo ? "Excluindo…" : "Excluir excursão"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
