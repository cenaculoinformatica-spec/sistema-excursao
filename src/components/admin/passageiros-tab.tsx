"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Baby,
  BedDouble,
  CircleDollarSign,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  QrCode,
  Search,
  Send,
  Trash,
  Users,
} from "lucide-react";

import { btnPrimary, inputClass } from "@/components/admin/ui";
import { buildWhatsAppUrl } from "@/lib/admin";
import { formatCurrency } from "@/lib/format";
import { buildWhatsAppPassagemUrl, linkPassagem } from "@/lib/passagem";
import {
  deletePassageiro,
  updatePassageiro,
} from "@/services/firestore";
import {
  STATUS_PAGAMENTO,
  STATUS_PAGAMENTO_LABEL,
  TIPOS_PASSAGEIRO,
  TIPO_PASSAGEIRO_LABEL,
  type Excursao,
  type Passageiro,
  type Reserva,
  type StatusPagamento,
} from "@/types";

const statusPagamentoStyles: Record<StatusPagamento, string> = {
  pendente:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-300",
  sinal_pago:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
  quitado:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300",
};

export function PassageirosTab({
  excursao,
  passageiros,
  reservas,
  onNovoPassageiro,
  onEditarPassageiro,
  onRegistrarPagamento,
}: {
  excursao: Excursao;
  passageiros: Passageiro[];
  reservas: Reserva[];
  onNovoPassageiro: () => void;
  onEditarPassageiro: (passageiro: Passageiro) => void;
  onRegistrarPagamento: (
    passageiro: Passageiro,
    reserva: Reserva | null,
  ) => void;
}) {
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<"todos" | StatusPagamento>(
    "todos",
  );
  const [tipoFiltro, setTipoFiltro] = useState<"todos" | "pagante" | "colo">(
    "todos",
  );
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const [atualizando, setAtualizando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const ocupantePorPoltrona = useMemo(() => {
    const mapa = new Map<number, Passageiro>();
    passageiros.forEach((passageiro) => {
      if (
        passageiro.tipoPassageiro === "pagante" &&
        passageiro.poltrona !== null
      ) {
        mapa.set(passageiro.poltrona, passageiro);
      }
    });
    return mapa;
  }, [passageiros]);

  const reservaPorPassageiro = useMemo(() => {
    const mapa = new Map<string, Reserva>();
    reservas.forEach((reserva) => {
      if (!mapa.has(reserva.passageiroId)) {
        mapa.set(reserva.passageiroId, reserva);
      }
    });
    return mapa;
  }, [reservas]);

  const passageirosFiltrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");

    return passageiros.filter((passageiro) => {
      const reserva = reservaPorPassageiro.get(passageiro.id);
      const correspondeBusca =
        !termo ||
        passageiro.nome.toLocaleLowerCase("pt-BR").includes(termo) ||
        passageiro.cpf.toLocaleLowerCase("pt-BR").includes(termo) ||
        passageiro.rg.toLocaleLowerCase("pt-BR").includes(termo);
      const correspondeStatus =
        statusFiltro === "todos" ||
        (reserva?.statusPagamento ?? "pendente") === statusFiltro;
      const correspondeTipo =
        tipoFiltro === "todos" || passageiro.tipoPassageiro === tipoFiltro;

      return correspondeBusca && correspondeStatus && correspondeTipo;
    });
  }, [passageiros, busca, statusFiltro, tipoFiltro, reservaPorPassageiro]);

  async function atribuirPoltrona(passageiro: Passageiro, valor: string) {
    setErro(null);
    setAtualizando(`poltrona-${passageiro.id}`);
    try {
      await updatePassageiro(passageiro.id, {
        poltrona: valor ? Number(valor) : null,
      });
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível atualizar a poltrona.",
      );
    } finally {
      setAtualizando(null);
    }
  }

  async function atribuirQuarto(passageiro: Passageiro, valor: string) {
    setErro(null);
    setAtualizando(`quarto-${passageiro.id}`);
    try {
      await updatePassageiro(passageiro.id, {
        quartoId: valor || null,
      });
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível atualizar o quarto.",
      );
    } finally {
      setAtualizando(null);
    }
  }

  /** Abre o WhatsApp do passageiro com a mensagem contendo o link da passagem. */
  function enviarPassagemWhatsApp(passageiro: Passageiro, reserva: Reserva) {
    const url = buildWhatsAppPassagemUrl({
      telefone: passageiro.telefone,
      nomePassageiro: passageiro.nome,
      excursaoTitulo: excursao.titulo,
      dataSaida: excursao.dataSaida,
      linkPassagem: linkPassagem(reserva.id),
    });

    if (!url) {
      setErro(
        "Informe o telefone/WhatsApp do passageiro para enviar a passagem.",
      );
      return;
    }

    setErro(null);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function handleExcluir(passageiro: Passageiro) {
    const confirmado = window.confirm(
      `Excluir o passageiro "${passageiro.nome}"?\n\nA reserva vinculada também será removida.`,
    );
    if (!confirmado) {
      return;
    }

    setErro(null);
    setExcluindoId(passageiro.id);
    try {
      await deletePassageiro(passageiro.id);
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível excluir o passageiro.",
      );
    } finally {
      setExcluindoId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              className={`${inputClass} pl-9`}
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Buscar por nome, CPF ou RG..."
              aria-label="Buscar passageiros"
            />
          </div>
          <select
            className={`${inputClass} w-auto`}
            value={statusFiltro}
            onChange={(event) =>
              setStatusFiltro(
                event.target.value as "todos" | StatusPagamento,
              )
            }
            aria-label="Filtrar por status de pagamento"
          >
            <option value="todos">Status: todos</option>
            {STATUS_PAGAMENTO.map((status) => (
              <option key={status} value={status}>
                {STATUS_PAGAMENTO_LABEL[status]}
              </option>
            ))}
          </select>
          <select
            className={`${inputClass} w-auto`}
            value={tipoFiltro}
            onChange={(event) =>
              setTipoFiltro(
                event.target.value as "todos" | "pagante" | "colo",
              )
            }
            aria-label="Filtrar por tipo"
          >
            <option value="todos">Tipo: todos</option>
            {TIPOS_PASSAGEIRO.map((tipo) => (
              <option key={tipo} value={tipo}>
                {TIPO_PASSAGEIRO_LABEL[tipo]}
              </option>
            ))}
          </select>
        </div>

        <button type="button" onClick={onNovoPassageiro} className={btnPrimary}>
          <Plus className="size-4" />
          Novo passageiro
        </button>
      </div>

      {erro ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200">
          {erro}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>
          {passageirosFiltrados.length} de {passageiros.length} passageiro(s)
        </span>
        <span className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" />
            {passageiros.filter((p) => p.tipoPassageiro === "pagante").length}{" "}
            pagantes
          </span>
          <span className="inline-flex items-center gap-1">
            <Baby className="size-3.5" />
            {passageiros.filter((p) => p.tipoPassageiro === "colo").length} colo
          </span>
        </span>
      </div>

      {passageirosFiltrados.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center dark:border-white/15 dark:bg-white/[0.03]">
          <Users className="size-8 text-slate-400" />
          <p className="mt-3 font-medium text-slate-700 dark:text-slate-200">
            Nenhum passageiro encontrado
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Cadastre um passageiro ou ajuste os filtros.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900">
          <table className="min-w-[1180px] w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Passageiro</th>
                <th className="px-4 py-3 font-semibold">Tipo</th>
                <th className="px-4 py-3 font-semibold">Embarque</th>
                <th className="px-4 py-3 font-semibold">Poltrona</th>
                <th className="px-4 py-3 font-semibold">Quarto</th>
                <th className="px-4 py-3 font-semibold">Pagamento</th>
                <th className="px-4 py-3 text-right font-semibold">Bruto</th>
                <th className="px-4 py-3 text-right font-semibold">Pago</th>
                <th className="px-4 py-3 text-right font-semibold">Saldo</th>
                <th className="px-4 py-3 text-center font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/10">
              {passageirosFiltrados.map((passageiro) => {
                const reserva = reservaPorPassageiro.get(passageiro.id);
                const bruto =
                  reserva?.valorBrutoAcordado ??
                  (passageiro.tipoPassageiro === "pagante"
                    ? excursao.valorPassagem
                    : 0);
                const pago = reserva?.valorPago ?? 0;
                const saldo = Math.max(0, bruto - pago);
                const status = reserva?.statusPagamento ?? "pendente";
                const ponto = excursao.pontosEmbarque.find(
                  (item) => item.id === passageiro.pontoEmbarqueId,
                );
                const whatsappUrl = buildWhatsAppUrl({
                  passageiro,
                  excursao,
                  saldo,
                });

                return (
                  <tr
                    key={passageiro.id}
                    className="align-top transition hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {passageiro.nome}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {[passageiro.cpf, passageiro.rg]
                          .filter(Boolean)
                          .join(" · ") || "Sem documento"}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {passageiro.telefone || "Sem telefone"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${
                          passageiro.tipoPassageiro === "colo"
                            ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300"
                            : "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-300"
                        }`}
                      >
                        {passageiro.tipoPassageiro === "colo" ? (
                          <Baby className="size-3" />
                        ) : (
                          <Users className="size-3" />
                        )}
                        {TIPO_PASSAGEIRO_LABEL[passageiro.tipoPassageiro]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {ponto ? (
                        <span className="inline-flex items-start gap-1">
                          <MapPin className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                          <span>
                            {ponto.nome}
                            <span className="block text-slate-400 dark:text-slate-500">
                              {ponto.horario}
                            </span>
                          </span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {passageiro.tipoPassageiro === "colo" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300">
                          <Baby className="size-3" />
                          COLO
                        </span>
                      ) : (
                        <select
                          className={`${inputClass} w-28 px-2 py-1.5 text-xs`}
                          value={passageiro.poltrona ?? ""}
                          disabled={
                            atualizando === `poltrona-${passageiro.id}`
                          }
                          onChange={(event) =>
                            void atribuirPoltrona(
                              passageiro,
                              event.target.value,
                            )
                          }
                          aria-label={`Poltrona de ${passageiro.nome}`}
                          title="Atribuir poltrona"
                        >
                          <option value="">—</option>
                          {Array.from(
                            { length: excursao.vagasPagantes },
                            (_, index) => {
                              const numero = index + 1;
                              const ocupante =
                                ocupantePorPoltrona.get(numero);
                              const deOutro =
                                Boolean(ocupante) &&
                                ocupante?.id !== passageiro.id;

                              return (
                                <option
                                  key={numero}
                                  value={numero}
                                  disabled={deOutro}
                                >
                                  {numero}
                                  {deOutro ? ` — ${ocupante?.nome}` : ""}
                                </option>
                              );
                            },
                          )}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {excursao.tipoViagem === "bate_volta" ||
                      excursao.quartos.length === 0 ? (
                        <span className="text-slate-400 dark:text-slate-500">
                          —
                        </span>
                      ) : (
                        <div className="flex items-center gap-1">
                          <BedDouble className="size-3.5 shrink-0 text-slate-400" />
                          <select
                            className={`${inputClass} w-36 px-2 py-1.5 text-xs`}
                            value={passageiro.quartoId ?? ""}
                            disabled={atualizando === `quarto-${passageiro.id}`}
                            onChange={(event) =>
                              void atribuirQuarto(
                                passageiro,
                                event.target.value,
                              )
                            }
                            aria-label={`Quarto de ${passageiro.nome}`}
                            title="Atribuir quarto"
                          >
                            <option value="">—</option>
                            {excursao.quartos.map((quarto) => {
                              const ocupacao = passageiros.filter(
                                (item) =>
                                  item.quartoId === quarto.id &&
                                  item.id !== passageiro.id,
                              ).length;

                              return (
                                <option
                                  key={quarto.id}
                                  value={quarto.id}
                                  disabled={ocupacao >= quarto.capacidade}
                                >
                                  {quarto.nome} ({ocupacao}/{quarto.capacidade})
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusPagamentoStyles[status]}`}
                      >
                        {STATUS_PAGAMENTO_LABEL[status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200">
                      {formatCurrency(bruto)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900 dark:text-white">
                      {formatCurrency(pago)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-medium ${
                        saldo > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {formatCurrency(saldo)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onRegistrarPagamento(passageiro, reserva ?? null)
                          }
                          className="rounded-lg p-2 text-emerald-600 transition hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-400/10"
                          title="Registrar pagamento"
                          aria-label={`Registrar pagamento de ${passageiro.nome}`}
                        >
                          <CircleDollarSign className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditarPassageiro(passageiro)}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                          title="Editar passageiro"
                          aria-label={`Editar ${passageiro.nome}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                        {whatsappUrl ? (
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg p-2 text-green-600 transition hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-400/10"
                            title={
                              saldo > 0
                                ? "Cobrar saldo pelo WhatsApp"
                                : "Confirmar reserva pelo WhatsApp"
                            }
                            aria-label={`Enviar WhatsApp para ${passageiro.nome}`}
                          >
                            <MessageCircle className="size-4" />
                          </a>
                        ) : (
                          <span
                            className="cursor-not-allowed rounded-lg p-2 text-slate-300 dark:text-slate-600"
                            title="Telefone não informado"
                          >
                            <MessageCircle className="size-4" />
                          </span>
                        )}
                        {reserva ? (
                          <Link
                            href={`/passagem/${reserva.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg p-2 text-orange-600 transition hover:bg-orange-50 dark:text-orange-400 dark:hover:bg-orange-400/10"
                            title="Ver passagem digital (cartão de embarque)"
                            aria-label={`Ver passagem digital de ${passageiro.nome}`}
                          >
                            <QrCode className="size-4" />
                          </Link>
                        ) : (
                          <span
                            className="cursor-not-allowed rounded-lg p-2 text-slate-300 dark:text-slate-600"
                            title="Sem reserva vinculada"
                          >
                            <QrCode className="size-4" />
                          </span>
                        )}
                        {reserva ? (
                          <button
                            type="button"
                            onClick={() =>
                              enviarPassagemWhatsApp(passageiro, reserva)
                            }
                            className="rounded-lg p-2 text-green-600 transition hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-400/10"
                            title="Enviar passagem digital pelo WhatsApp"
                            aria-label={`Enviar passagem digital de ${passageiro.nome} pelo WhatsApp`}
                          >
                            <Send className="size-4" />
                          </button>
                        ) : (
                          <span
                            className="cursor-not-allowed rounded-lg p-2 text-slate-300 dark:text-slate-600"
                            title="Sem reserva vinculada"
                          >
                            <Send className="size-4" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleExcluir(passageiro)}
                          disabled={excluindoId === passageiro.id}
                          className="rounded-lg p-2 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 dark:hover:bg-rose-400/10"
                          title="Excluir passageiro"
                          aria-label={`Excluir ${passageiro.nome}`}
                        >
                          {excluindoId === passageiro.id ? (
                            <LoaderCircle className="size-4 animate-spin" />
                          ) : (
                            <Trash className="size-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
