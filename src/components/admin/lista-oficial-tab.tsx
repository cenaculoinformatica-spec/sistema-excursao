"use client";

import { useMemo, useState } from "react";
import { Printer, Route, Users } from "lucide-react";

import { btnPrimary, inputClass } from "@/components/admin/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  TIPO_PASSAGEIRO_LABEL,
  type Excursao,
  type Passageiro,
} from "@/types";

type Ordenacao = "ponto" | "alfabetica";

function idadeNaViagem(
  dataNascimento: string | null,
  dataSaida: string,
): string {
  if (!dataNascimento) {
    return "—";
  }

  const nascimento = new Date(`${dataNascimento}T12:00:00`);
  const referencia = new Date(`${dataSaida}T12:00:00`);
  if (Number.isNaN(nascimento.getTime()) || Number.isNaN(referencia.getTime())) {
    return "—";
  }

  let idade = referencia.getFullYear() - nascimento.getFullYear();
  const antesDoAniversario =
    referencia.getMonth() < nascimento.getMonth() ||
    (referencia.getMonth() === nascimento.getMonth() &&
      referencia.getDate() < nascimento.getDate());
  if (antesDoAniversario) {
    idade -= 1;
  }

  return idade >= 0 ? `${idade} anos` : "—";
}

export function ListaOficialTab({
  excursao,
  passageiros,
}: {
  excursao: Excursao;
  passageiros: Passageiro[];
}) {
  const [ordenacao, setOrdenacao] = useState<Ordenacao>("ponto");

  const pontosPorId = useMemo(() => {
    const mapa = new Map<string, { nome: string; horario: string; ordem: number }>();
    excursao.pontosEmbarque.forEach((ponto) => mapa.set(ponto.id, ponto));
    return mapa;
  }, [excursao.pontosEmbarque]);

  const quartosPorId = useMemo(() => {
    const mapa = new Map<string, string>();
    excursao.quartos.forEach((quarto) => mapa.set(quarto.id, quarto.nome));
    return mapa;
  }, [excursao.quartos]);

  const passageirosOrdenados = useMemo(() => {
    const lista = [...passageiros];

    if (ordenacao === "alfabetica") {
      return lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    }

    return lista.sort((a, b) => {
      const pontoA = pontosPorId.get(a.pontoEmbarqueId ?? "");
      const pontoB = pontosPorId.get(b.pontoEmbarqueId ?? "");

      const ordemA = pontoA?.ordem ?? Number.MAX_SAFE_INTEGER;
      const ordemB = pontoB?.ordem ?? Number.MAX_SAFE_INTEGER;

      if (ordemA !== ordemB) {
        return ordemA - ordemB;
      }

      if (a.tipoPassageiro !== b.tipoPassageiro) {
        return a.tipoPassageiro === "pagante" ? -1 : 1;
      }

      return a.nome.localeCompare(b.nome, "pt-BR");
    });
  }, [passageiros, ordenacao, pontosPorId]);

  const totalPagantes = passageiros.filter(
    (passageiro) => passageiro.tipoPassageiro === "pagante",
  ).length;
  const totalColo = passageiros.length - totalPagantes;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Lista oficial de passageiros
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Use a ordenação por ponto de embarque para o motorista ou
            alfabética para fins de seguro/ANTT. A impressão inclui todos os
            passageiros, inclusive crianças de colo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className={`${inputClass} w-auto`}
            value={ordenacao}
            onChange={(event) => setOrdenacao(event.target.value as Ordenacao)}
            aria-label="Ordenação da lista oficial"
          >
            <option value="ponto">Ordenar por ponto de embarque</option>
            <option value="alfabetica">Ordenar alfabeticamente</option>
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className={btnPrimary}
          >
            <Printer className="size-4" />
            Imprimir lista
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:bg-white print:p-0 print:shadow-none dark:border-white/10 dark:bg-slate-900">
        <header className="border-b border-slate-200 pb-4 print:border-slate-400 dark:border-white/10">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400 print:text-black">
                Lista oficial de passageiros
              </p>
              <h1 className="mt-1 text-xl font-semibold text-slate-950 print:text-black dark:text-white">
                {excursao.titulo}
              </h1>
              <p className="mt-1 text-sm text-slate-600 print:text-black dark:text-slate-400">
                {excursao.destino} · Saída{" "}
                {formatDateTime(
                  excursao.dataSaida,
                  excursao.horarioSaida,
                )}
                {excursao.dataRetorno
                  ? ` · Retorno ${formatDateTime(
                      excursao.dataRetorno,
                      excursao.horarioRetorno,
                    )}`
                  : excursao.horarioRetorno
                    ? ` · Retorno ${formatDateTime(
                        excursao.dataSaida,
                        excursao.horarioRetorno,
                      )}`
                    : " · Bate e volta"}
              </p>
            </div>
            <div className="text-right text-sm text-slate-600 print:text-black dark:text-slate-400">
              <p>
                <strong className="text-slate-900 print:text-black dark:text-white">
                  {passageiros.length}
                </strong>{" "}
                a bordo
              </p>
              <p>
                {totalPagantes} pagante(s) · {totalColo} colo
              </p>
              <p className="mt-1 text-xs">
                Ordenação:{" "}
                {ordenacao === "ponto"
                  ? "ponto de embarque"
                  : "alfabética"}{" "}
                · Emitida em {formatDate(new Date().toISOString().slice(0, 10))}
              </p>
            </div>
          </div>
        </header>

        {passageiros.length === 0 ? (
          <p className="mt-6 text-center text-sm text-slate-500 print:text-black dark:text-slate-400">
            Nenhum passageiro cadastrado nesta excursão.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs print:min-w-0">
              <thead>
                <tr className="border-b border-slate-300 text-[10px] uppercase tracking-wide text-slate-500 print:text-black dark:border-white/15 dark:text-slate-400">
                  <th className="px-2 py-2 font-semibold">#</th>
                  <th className="px-2 py-2 font-semibold">Nome completo</th>
                  <th className="px-2 py-2 font-semibold">Tipo</th>
                  <th className="px-2 py-2 font-semibold">CPF / RG</th>
                  <th className="px-2 py-2 font-semibold">Nascimento</th>
                  <th className="px-2 py-2 font-semibold">Telefone</th>
                  <th className="px-2 py-2 font-semibold">
                    Contato de emergência
                  </th>
                  <th className="px-2 py-2 font-semibold">Embarque</th>
                  <th className="px-2 py-2 font-semibold">Quarto</th>
                  <th className="px-2 py-2 font-semibold">Poltrona</th>
                </tr>
              </thead>
              <tbody>
                {passageirosOrdenados.map((passageiro, index) => {
                  const ponto = pontosPorId.get(
                    passageiro.pontoEmbarqueId ?? "",
                  );
                  const quarto = quartosPorId.get(passageiro.quartoId ?? "");

                  return (
                    <tr
                      key={passageiro.id}
                      className="border-b border-slate-100 align-top print:break-inside-avoid dark:border-white/10"
                    >
                      <td className="px-2 py-2 text-slate-500 print:text-black dark:text-slate-400">
                        {index + 1}
                      </td>
                      <td className="px-2 py-2 font-semibold text-slate-900 print:text-black dark:text-white">
                        {passageiro.nome}
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={
                            passageiro.tipoPassageiro === "colo"
                              ? "font-semibold text-violet-700 print:text-black dark:text-violet-300"
                              : "text-slate-700 print:text-black dark:text-slate-200"
                          }
                        >
                          {TIPO_PASSAGEIRO_LABEL[passageiro.tipoPassageiro]}
                          {passageiro.tipoPassageiro === "colo"
                            ? " (sem poltrona)"
                            : ""}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-slate-700 print:text-black dark:text-slate-200">
                        {[passageiro.cpf, passageiro.rg]
                          .filter(Boolean)
                          .join(" / ") || "—"}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap text-slate-700 print:text-black dark:text-slate-200">
                        {formatDate(passageiro.dataNascimento)}
                        <span className="block text-[10px] text-slate-400 print:text-black dark:text-slate-500">
                          {idadeNaViagem(
                            passageiro.dataNascimento,
                            excursao.dataSaida,
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap text-slate-700 print:text-black dark:text-slate-200">
                        {passageiro.telefone || "—"}
                      </td>
                      <td className="px-2 py-2 text-slate-700 print:text-black dark:text-slate-200">
                        {passageiro.contatoEmergencia || "—"}
                      </td>
                      <td className="px-2 py-2 text-slate-700 print:text-black dark:text-slate-200">
                        {ponto ? (
                          <>
                            {ponto.nome}
                            <span className="block font-semibold">
                              {ponto.horario}
                            </span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-2 py-2 text-slate-700 print:text-black dark:text-slate-200">
                        {quarto ?? "—"}
                      </td>
                      <td className="px-2 py-2 text-slate-700 print:text-black dark:text-slate-200">
                        {passageiro.tipoPassageiro === "colo"
                          ? "COLO"
                          : (passageiro.poltrona ?? "—")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-[11px] text-slate-500 print:border-slate-400 print:text-black dark:border-white/10 dark:text-slate-400">
          <p className="flex items-center gap-1.5">
            <Users className="size-3.5" />
            {passageiros.length} passageiro(s) listado(s) —{" "}
            {totalPagantes} pagante(s), {totalColo} de colo.
          </p>
          <p className="flex items-center gap-1.5">
            <Route className="size-3.5" />
            {excursao.pontosEmbarque.length} ponto(s) de embarque cadastrado(s).
          </p>
        </footer>
      </div>
    </div>
  );
}
