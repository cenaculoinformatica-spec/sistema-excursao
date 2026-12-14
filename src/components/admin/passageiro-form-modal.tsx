"use client";

import { useState } from "react";
import { LoaderCircle, Save, UserPlus } from "lucide-react";

import { calcularIdade } from "@/lib/admin";
import {
  createPassageiroComReserva,
  updatePassageiro,
} from "@/services/firestore";
import {
  TIPOS_PASSAGEIRO,
  TIPO_PASSAGEIRO_LABEL,
  type Excursao,
  type Passageiro,
  type PassageiroInput,
  type TipoPassageiro,
} from "@/types";

import {
  btnPrimary,
  btnSecondary,
  Field,
  inputClass,
  Modal,
} from "@/components/admin/ui";

interface PassageiroFormState {
  nome: string;
  cpf: string;
  rg: string;
  dataNascimento: string;
  telefone: string;
  contatoEmergencia: string;
  tipoPassageiro: TipoPassageiro;
  pontoEmbarqueId: string;
  quartoId: string;
  poltrona: string;
  observacoes: string;
}

function formularioInicial(passageiro?: Passageiro | null): PassageiroFormState {
  return {
    nome: passageiro?.nome ?? "",
    cpf: passageiro?.cpf ?? "",
    rg: passageiro?.rg ?? "",
    dataNascimento: passageiro?.dataNascimento ?? "",
    telefone: passageiro?.telefone ?? "",
    contatoEmergencia: passageiro?.contatoEmergencia ?? "",
    tipoPassageiro: passageiro?.tipoPassageiro ?? "pagante",
    pontoEmbarqueId: passageiro?.pontoEmbarqueId ?? "",
    quartoId: passageiro?.quartoId ?? "",
    poltrona: passageiro?.poltrona ? String(passageiro.poltrona) : "",
    observacoes: passageiro?.observacoes ?? "",
  };
}

function dataDeReferencia(excursao: Excursao): Date {
  const data = new Date(`${excursao.dataSaida}T12:00:00`);
  return Number.isNaN(data.getTime()) ? new Date() : data;
}

export function PassageiroFormModal({
  excursao,
  passageiros,
  passageiro,
  onClose,
}: {
  excursao: Excursao;
  passageiros: Passageiro[];
  passageiro?: Passageiro | null;
  onClose: () => void;
}) {
  const [form, setForm] = useState<PassageiroFormState>(() =>
    formularioInicial(passageiro),
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const editando = Boolean(passageiro);
  const idade = calcularIdade(
    form.dataNascimento || null,
    dataDeReferencia(excursao),
  );

  function atualizar<K extends keyof PassageiroFormState>(
    campo: K,
    valor: PassageiroFormState[K],
  ) {
    setForm((atual) => {
      const proximo = { ...atual, [campo]: valor };
      if (campo === "tipoPassageiro" && valor === "colo") {
        proximo.poltrona = "";
      }
      return proximo;
    });
  }

  const poltronasOcupadas = new Map<number, string>();
  passageiros.forEach((item) => {
    if (
      item.id !== passageiro?.id &&
      item.tipoPassageiro === "pagante" &&
      item.poltrona
    ) {
      poltronasOcupadas.set(item.poltrona, item.nome);
    }
  });

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    if (!form.nome.trim()) {
      setErro("Informe o nome do passageiro.");
      return;
    }
    if (
      form.tipoPassageiro === "colo" &&
      idade !== null &&
      idade > excursao.idadeLimiteColo
    ) {
      setErro(
        `Passageiros de colo devem ter até ${excursao.idadeLimiteColo} anos na data da viagem. Este passageiro terá ${idade} anos.`,
      );
      return;
    }

    const poltrona =
      form.tipoPassageiro === "pagante" && form.poltrona
        ? Number(form.poltrona)
        : null;

    if (poltrona && poltronasOcupadas.has(poltrona)) {
      setErro("A poltrona selecionada já está ocupada por outro passageiro.");
      return;
    }

    const input: PassageiroInput = {
      excursaoId: excursao.id,
      nome: form.nome.trim(),
      cpf: form.cpf.trim(),
      rg: form.rg.trim(),
      dataNascimento: form.dataNascimento || null,
      telefone: form.telefone.trim(),
      contatoEmergencia: form.contatoEmergencia.trim(),
      tipoPassageiro: form.tipoPassageiro,
      pontoEmbarqueId: form.pontoEmbarqueId || null,
      quartoId: form.quartoId || null,
      poltrona,
      observacoes: form.observacoes,
    };

    setSalvando(true);
    try {
      if (passageiro) {
        await updatePassageiro(passageiro.id, input);
      } else {
        const ehPagante = form.tipoPassageiro === "pagante";
        await createPassageiroComReserva(
          input,
          {
            statusPagamento: ehPagante ? "pendente" : "quitado",
            valorBrutoAcordado: ehPagante ? excursao.valorPassagem : 0,
            taxaCartao: 0,
            valorPago: 0,
            formaPagamento: "pix",
            parcelas: 1,
            observacoes: ehPagante ? "" : "Passageiro de colo sem cobrança.",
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
          : "Não foi possível salvar o passageiro.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={editando ? "Editar passageiro" : "Novo passageiro"}
      description={`${excursao.titulo} · limite de colo: ${excursao.idadeLimiteColo} anos`}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {erro ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200">
            {erro}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome completo" className="sm:col-span-2">
            <input
              className={inputClass}
              value={form.nome}
              onChange={(event) => atualizar("nome", event.target.value)}
              required
            />
          </Field>
          <Field label="CPF">
            <input
              className={inputClass}
              value={form.cpf}
              onChange={(event) => atualizar("cpf", event.target.value)}
              placeholder="000.000.000-00"
            />
          </Field>
          <Field label="RG">
            <input
              className={inputClass}
              value={form.rg}
              onChange={(event) => atualizar("rg", event.target.value)}
            />
          </Field>
          <Field label="Data de nascimento">
            <input
              type="date"
              className={inputClass}
              value={form.dataNascimento}
              max={`${excursao.dataSaida}`}
              onChange={(event) =>
                atualizar("dataNascimento", event.target.value)
              }
            />
          </Field>
          <Field
            label="Tipo"
            hint={
              idade !== null
                ? `Idade na data da viagem: ${idade} anos.`
                : "Informe a data de nascimento para calcular a idade."
            }
          >
            <select
              className={inputClass}
              value={form.tipoPassageiro}
              onChange={(event) =>
                atualizar(
                  "tipoPassageiro",
                  event.target.value as TipoPassageiro,
                )
              }
            >
              {TIPOS_PASSAGEIRO.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {TIPO_PASSAGEIRO_LABEL[tipo]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Telefone / WhatsApp">
            <input
              className={inputClass}
              value={form.telefone}
              onChange={(event) => atualizar("telefone", event.target.value)}
              placeholder="(51) 99999-9999"
            />
          </Field>
          <Field label="Contato de emergência">
            <input
              className={inputClass}
              value={form.contatoEmergencia}
              onChange={(event) =>
                atualizar("contatoEmergencia", event.target.value)
              }
              placeholder="Nome — (51) 99999-9999"
            />
          </Field>
          <Field label="Ponto de embarque">
            <select
              className={inputClass}
              value={form.pontoEmbarqueId}
              onChange={(event) =>
                atualizar("pontoEmbarqueId", event.target.value)
              }
            >
              <option value="">Selecionar ponto</option>
              {excursao.pontosEmbarque.map((ponto) => (
                <option key={ponto.id} value={ponto.id}>
                  {ponto.ordem}. {ponto.nome} — {ponto.horario}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Poltrona"
            hint={
              form.tipoPassageiro === "colo"
                ? "Passageiro de colo não ocupa poltrona."
                : "Deixe vazio para atribuir depois no mapa."
            }
          >
            <select
              className={inputClass}
              value={form.poltrona}
              disabled={form.tipoPassageiro === "colo"}
              onChange={(event) =>
                atualizar("poltrona", event.target.value)
              }
            >
              <option value="">Sem poltrona</option>
              {Array.from({ length: excursao.vagasPagantes }, (_, index) => {
                const numero = index + 1;
                const ocupante = poltronasOcupadas.get(numero);
                return (
                  <option key={numero} value={numero} disabled={Boolean(ocupante)}>
                    Poltrona {numero}
                    {ocupante ? ` — ${ocupante}` : ""}
                  </option>
                );
              })}
            </select>
          </Field>
          {excursao.tipoViagem === "pernoite" ? (
            <Field label="Quarto">
              <select
                className={inputClass}
                value={form.quartoId}
                onChange={(event) =>
                  atualizar("quartoId", event.target.value)
                }
              >
                <option value="">Sem quarto</option>
                {excursao.quartos.map((quarto) => {
                  const ocupacao = passageiros.filter(
                    (item) =>
                      item.quartoId === quarto.id &&
                      item.id !== passageiro?.id,
                  ).length;
                  const lotado = ocupacao >= quarto.capacidade;
                  return (
                    <option
                      key={quarto.id}
                      value={quarto.id}
                      disabled={lotado}
                    >
                      {quarto.nome} ({ocupacao}/{quarto.capacidade})
                      {lotado ? " — lotado" : ""}
                    </option>
                  );
                })}
              </select>
            </Field>
          ) : null}
        </div>

        <Field label="Observações">
          <textarea
            className={`${inputClass} min-h-20 resize-y`}
            value={form.observacoes}
            onChange={(event) => atualizar("observacoes", event.target.value)}
            placeholder="Preferências, restrições alimentares, etc."
          />
        </Field>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end dark:border-white/10">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className={btnPrimary}>
            {salvando ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : editando ? (
              <Save className="size-4" />
            ) : (
              <UserPlus className="size-4" />
            )}
            {editando ? "Salvar alterações" : "Cadastrar passageiro"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
