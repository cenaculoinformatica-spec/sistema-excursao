"use client";

import { useMemo, useState } from "react";
import {
  Armchair,
  Baby,
  BedDouble,
  Info,
  LoaderCircle,
  Users,
  X,
} from "lucide-react";

import { inputClass } from "@/components/admin/ui";
import { updatePassageiro } from "@/services/firestore";
import type { Excursao, Passageiro } from "@/types";

export function MapaTab({
  excursao,
  passageiros,
}: {
  excursao: Excursao;
  passageiros: Passageiro[];
}) {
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

  const pagantesSemPoltrona = useMemo(
    () =>
      passageiros.filter(
        (passageiro) =>
          passageiro.tipoPassageiro === "pagante" &&
          passageiro.poltrona === null,
      ),
    [passageiros],
  );

  const colos = useMemo(
    () =>
      passageiros.filter(
        (passageiro) => passageiro.tipoPassageiro === "colo",
      ),
    [passageiros],
  );

  const passageirosSemQuarto = useMemo(
    () => passageiros.filter((passageiro) => !passageiro.quartoId),
    [passageiros],
  );

  async function atribuirPoltrona(
    numero: number,
    passageiroId: string,
  ): Promise<void> {
    setErro(null);
    const ocupanteAtual = ocupantePorPoltrona.get(numero);

    setAtualizando(`poltrona-${numero}`);
    try {
      if (ocupanteAtual && ocupanteAtual.id !== passageiroId) {
        await updatePassageiro(ocupanteAtual.id, { poltrona: null });
      }
      if (passageiroId) {
        await updatePassageiro(passageiroId, { poltrona: numero });
      }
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

  async function atribuirQuarto(
    passageiroId: string,
    quartoId: string,
  ): Promise<void> {
    setErro(null);
    setAtualizando(`quarto-${passageiroId}`);
    try {
      await updatePassageiro(passageiroId, {
        quartoId: quartoId || null,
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

  return (
    <div className="space-y-8">
      {erro ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200">
          {erro}
        </div>
      ) : null}

      <section>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
              Mapa de poltronas
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Selecione um passageiro para ocupar cada poltrona. Crianças de
              colo não ocupam vaga pagante.
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            {ocupantePorPoltrona.size}/{excursao.vagasPagantes} ocupadas
          </span>
        </div>

        {pagantesSemPoltrona.length > 0 ? (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200">
            <Info className="mt-0.5 size-4 shrink-0" />
            <span>
              {pagantesSemPoltrona.length} pagante(s) sem poltrona:{" "}
              {pagantesSemPoltrona.map((p) => p.nome).join(", ")}.
            </span>
          </div>
        ) : null}

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: excursao.vagasPagantes }, (_, index) => {
            const numero = index + 1;
            const ocupante = ocupantePorPoltrona.get(numero);
            const bloqueado = atualizando === `poltrona-${numero}`;

            return (
              <div
                key={numero}
                className={`rounded-2xl border p-3 transition ${
                  ocupante
                    ? "border-orange-200 bg-orange-50/70 dark:border-orange-400/25 dark:bg-orange-400/10"
                    : "border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Poltrona {numero}
                  </span>
                  {bloqueado ? (
                    <LoaderCircle className="size-4 animate-spin text-orange-500" />
                  ) : (
                    <Armchair
                      className={`size-4 ${
                        ocupante
                          ? "text-orange-600 dark:text-orange-400"
                          : "text-slate-300 dark:text-slate-600"
                      }`}
                    />
                  )}
                </div>
                <p
                  className={`mt-1 truncate text-sm font-semibold ${
                    ocupante
                      ? "text-slate-900 dark:text-white"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                  title={ocupante?.nome}
                >
                  {ocupante?.nome ?? "Livre"}
                </p>
                <select
                  className={`${inputClass} mt-2 px-2 py-1.5 text-xs`}
                  value={ocupante?.id ?? ""}
                  disabled={bloqueado}
                  onChange={(event) =>
                    void atribuirPoltrona(numero, event.target.value)
                  }
                  aria-label={`Ocupante da poltrona ${numero}`}
                >
                  <option value="">Livre</option>
                  {pagantesSemPoltrona.map((passageiro) => (
                    <option key={passageiro.id} value={passageiro.id}>
                      {passageiro.nome}
                    </option>
                  ))}
                  {ocupante ? (
                    <option value={ocupante.id}>{ocupante.nome}</option>
                  ) : null}
                </select>
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-2xl border border-violet-200 bg-violet-50/60 p-4 dark:border-violet-400/20 dark:bg-violet-400/5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-violet-800 dark:text-violet-200">
            <Baby className="size-4" />
            Crianças de colo — sem poltrona
          </h3>
          {colos.length === 0 ? (
            <p className="mt-2 text-sm text-violet-700/80 dark:text-violet-300/80">
              Nenhuma criança de colo cadastrada.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {colos.map((passageiro) => (
                <span
                  key={passageiro.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-white px-3 py-1.5 text-sm text-violet-800 dark:border-violet-400/20 dark:bg-slate-900 dark:text-violet-200"
                  title="Passageiro de colo: não consome vaga pagante"
                >
                  <Baby className="size-3.5" />
                  {passageiro.nome}
                  <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-violet-400/15">
                    COLO
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <section>
        <div>
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Quartos
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ocupação visual dos quartos e capacidade disponível.
          </p>
        </div>

        {excursao.tipoViagem === "bate_volta" ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500 dark:border-white/10 dark:bg-slate-900 dark:text-slate-400">
            <Info className="size-4" />
            Excursão de bate e volta: não há gestão de quartos.
          </div>
        ) : excursao.quartos.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-white/15 dark:text-slate-400">
            Nenhum quarto cadastrado. Edite a excursão para adicionar quartos.
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {excursao.quartos.map((quarto) => {
                const ocupantes = passageiros.filter(
                  (passageiro) => passageiro.quartoId === quarto.id,
                );
                const percentual = Math.min(
                  100,
                  Math.round((ocupantes.length / quarto.capacidade) * 100),
                );
                const lotado = ocupantes.length >= quarto.capacidade;

                return (
                  <div
                    key={quarto.id}
                    className={`rounded-2xl border p-4 ${
                      lotado
                        ? "border-amber-200 bg-amber-50/60 dark:border-amber-400/25 dark:bg-amber-400/5"
                        : "border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        <BedDouble className="size-4 text-sky-600 dark:text-sky-400" />
                        {quarto.nome}
                      </h3>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {ocupantes.length}/{quarto.capacidade}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      <div
                        className={`h-full rounded-full ${
                          lotado ? "bg-amber-500" : "bg-sky-500"
                        }`}
                        style={{ width: `${percentual}%` }}
                      />
                    </div>
                    <ul className="mt-3 space-y-1.5">
                      {ocupantes.length === 0 ? (
                        <li className="text-sm text-slate-400 dark:text-slate-500">
                          Quarto vazio
                        </li>
                      ) : (
                        ocupantes.map((passageiro) => (
                          <li
                            key={passageiro.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-sm dark:bg-white/5"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate text-slate-700 dark:text-slate-200">
                                {passageiro.nome}
                              </span>
                              {passageiro.tipoPassageiro === "colo" ? (
                                <span className="rounded bg-violet-100 px-1 text-[10px] font-semibold text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">
                                  COLO
                                </span>
                              ) : null}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void atribuirQuarto(passageiro.id, "")
                              }
                              disabled={
                                atualizando === `quarto-${passageiro.id}`
                              }
                              className="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-400/10"
                              title="Remover do quarto"
                              aria-label={`Remover ${passageiro.nome} do quarto`}
                            >
                              {atualizando ===
                              `quarto-${passageiro.id}` ? (
                                <LoaderCircle className="size-3.5 animate-spin" />
                              ) : (
                                <X className="size-3.5" />
                              )}
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>

            {passageirosSemQuarto.length > 0 ? (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Users className="size-4 text-orange-600" />
                  Passageiros sem quarto ({passageirosSemQuarto.length})
                </h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {passageirosSemQuarto.map((passageiro) => (
                    <div
                      key={passageiro.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 dark:border-white/10"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm text-slate-700 dark:text-slate-200">
                        {passageiro.nome}
                        {passageiro.tipoPassageiro === "colo" ? (
                          <span className="ml-1.5 rounded bg-violet-100 px-1 text-[10px] font-semibold text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">
                            COLO
                          </span>
                        ) : null}
                      </span>
                      <select
                        className={`${inputClass} w-40 px-2 py-1.5 text-xs`}
                        value=""
                        disabled={
                          atualizando === `quarto-${passageiro.id}`
                        }
                        onChange={(event) =>
                          void atribuirQuarto(
                            passageiro.id,
                            event.target.value,
                          )
                        }
                        aria-label={`Atribuir quarto para ${passageiro.nome}`}
                      >
                        <option value="">Atribuir quarto...</option>
                        {excursao.quartos.map((quarto) => {
                          const ocupacao = passageiros.filter(
                            (item) => item.quartoId === quarto.id,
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
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
