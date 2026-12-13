"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BedDouble,
  CircleX,
  LoaderCircle,
  MapPin,
  Plus,
  Save,
  Trash,
  Users,
  Wallet,
  WandSparkles,
} from "lucide-react";

import { novoId, slugify } from "@/lib/admin";
import { calcularProjecaoPacotes } from "@/lib/financeiro";
import { formatCurrency } from "@/lib/format";
import { createExcursao, updateExcursao } from "@/services/firestore";
import {
  STATUS_EXCURSAO,
  STATUS_EXCURSAO_LABEL,
  TIPOS_VIAGEM,
  TIPO_VIAGEM_LABEL,
  type CustosExcursao,
  type Excursao,
  type ExcursaoInput,
  type StatusExcursao,
  type TipoViagem,
} from "@/types";

import {
  btnPrimary,
  btnSecondary,
  Field,
  inputClass,
  Modal,
} from "@/components/admin/ui";

interface PontoForm {
  id: string;
  nome: string;
  horario: string;
  ordem: number;
}

interface QuartoForm {
  id: string;
  nome: string;
  capacidade: number;
}

interface ExcursaoFormState {
  titulo: string;
  destino: string;
  slug: string;
  tipoViagem: TipoViagem;
  dataSaida: string;
  dataRetorno: string;
  horarioSaida: string;
  horarioRetorno: string;
  vagasPagantes: number;
  valorPassagem: number;
  idadeLimiteColo: number;
  status: StatusExcursao;
  custos: CustosExcursao;
  pontosEmbarque: PontoForm[];
  quartos: QuartoForm[];
  observacoes: string;
}

const custosZerados: CustosExcursao = {
  frete: 0,
  guia: 0,
  hospedagem: 0,
  taxasVariaveisPorPassageiro: 0,
  extras: 0,
};

function formularioInicial(excursao?: Excursao | null): ExcursaoFormState {
  if (!excursao) {
    return {
      titulo: "",
      destino: "",
      slug: "",
      tipoViagem: "pernoite",
      dataSaida: "",
      dataRetorno: "",
      horarioSaida: "",
      horarioRetorno: "",
      vagasPagantes: 20,
      valorPassagem: 0,
      idadeLimiteColo: 5,
      status: "aberta",
      custos: custosZerados,
      pontosEmbarque: [
        { id: novoId("ponto"), nome: "", horario: "", ordem: 1 },
      ],
      quartos: [],
      observacoes: "",
    };
  }

  return {
    titulo: excursao.titulo,
    destino: excursao.destino,
    slug: excursao.slug,
    tipoViagem: excursao.tipoViagem,
    dataSaida: excursao.dataSaida,
    dataRetorno: excursao.dataRetorno ?? "",
    horarioSaida: excursao.horarioSaida ?? "",
    horarioRetorno: excursao.horarioRetorno ?? "",
    vagasPagantes: excursao.vagasPagantes,
    valorPassagem: excursao.valorPassagem,
    idadeLimiteColo: excursao.idadeLimiteColo,
    status: excursao.status,
    custos: { ...excursao.custos },
    pontosEmbarque: excursao.pontosEmbarque.length
      ? excursao.pontosEmbarque.map((ponto, index) => ({
          id: ponto.id,
          nome: ponto.nome,
          horario: ponto.horario,
          ordem: ponto.ordem || index + 1,
        }))
      : [{ id: novoId("ponto"), nome: "", horario: "", ordem: 1 }],
    quartos: excursao.quartos.map((quarto) => ({
      id: quarto.id,
      nome: quarto.nome,
      capacidade: quarto.capacidade,
    })),
    observacoes: excursao.observacoes,
  };
}

export function ExcursaoFormModal({
  excursao,
  onClose,
}: {
  excursao?: Excursao | null;
  onClose: () => void;
}) {
  const [form, setForm] = useState<ExcursaoFormState>(() =>
    formularioInicial(excursao),
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const editando = Boolean(excursao);

  // Recalcula a cada digitação: valor do pacote, vagas e custos.
  const projecaoPacotes = calcularProjecaoPacotes({
    valorPacote: form.valorPassagem,
    vagasPagantes: form.vagasPagantes,
    custos: form.custos,
  });

  function atualizar<K extends keyof ExcursaoFormState>(
    campo: K,
    valor: ExcursaoFormState[K],
  ) {
    setForm((atual) => ({ ...atual, [campo]: valor }));
  }

  function atualizarTitulo(valor: string) {
    setForm((atual) => {
      const slugAutomatico =
        !atual.slug || atual.slug === slugify(atual.titulo);
      return {
        ...atual,
        titulo: valor,
        slug: slugAutomatico ? slugify(valor) : atual.slug,
      };
    });
  }

  function atualizarTipoViagem(tipo: TipoViagem) {
    setForm((atual) => ({
      ...atual,
      tipoViagem: tipo,
      dataRetorno:
        tipo === "bate_volta" && !atual.dataRetorno
          ? atual.dataSaida
          : atual.dataRetorno,
    }));
  }

  function atualizarDataSaida(valor: string) {
    setForm((atual) => ({
      ...atual,
      dataSaida: valor,
      dataRetorno:
        atual.tipoViagem === "bate_volta" && !atual.dataRetorno
          ? valor
          : atual.dataRetorno,
    }));
  }

  function atualizarCusto(campo: keyof CustosExcursao, valor: number) {
    setForm((atual) => ({
      ...atual,
      custos: { ...atual.custos, [campo]: valor },
    }));
  }

  function adicionarPonto() {
    setForm((atual) => ({
      ...atual,
      pontosEmbarque: [
        ...atual.pontosEmbarque,
        {
          id: novoId("ponto"),
          nome: "",
          horario: "",
          ordem: atual.pontosEmbarque.length + 1,
        },
      ],
    }));
  }

  function removerPonto(id: string) {
    setForm((atual) => ({
      ...atual,
      pontosEmbarque: atual.pontosEmbarque
        .filter((ponto) => ponto.id !== id)
        .map((ponto, index) => ({ ...ponto, ordem: index + 1 })),
    }));
  }

  function moverPonto(index: number, direcao: -1 | 1) {
    setForm((atual) => {
      const pontos = [...atual.pontosEmbarque];
      const destino = index + direcao;
      if (destino < 0 || destino >= pontos.length) {
        return atual;
      }
      [pontos[index], pontos[destino]] = [pontos[destino], pontos[index]];
      return {
        ...atual,
        pontosEmbarque: pontos.map((ponto, ordem) => ({
          ...ponto,
          ordem: ordem + 1,
        })),
      };
    });
  }

  function atualizarPonto(
    id: string,
    campo: "nome" | "horario",
    valor: string,
  ) {
    setForm((atual) => ({
      ...atual,
      pontosEmbarque: atual.pontosEmbarque.map((ponto) =>
        ponto.id === id ? { ...ponto, [campo]: valor } : ponto,
      ),
    }));
  }

  function adicionarQuarto() {
    setForm((atual) => ({
      ...atual,
      quartos: [
        ...atual.quartos,
        {
          id: novoId("quarto"),
          nome: `Quarto ${atual.quartos.length + 1}`,
          capacidade: 3,
        },
      ],
    }));
  }

  function removerQuarto(id: string) {
    setForm((atual) => ({
      ...atual,
      quartos: atual.quartos.filter((quarto) => quarto.id !== id),
    }));
  }

  function atualizarQuarto(
    id: string,
    campo: "nome" | "capacidade",
    valor: string | number,
  ) {
    setForm((atual) => ({
      ...atual,
      quartos: atual.quartos.map((quarto) =>
        quarto.id === id ? { ...quarto, [campo]: valor } : quarto,
      ),
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (salvando) {
      return;
    }

    setErro(null);
    setSalvando(true);

    try {
      if (!form.titulo.trim()) {
        throw new Error("Informe o título da excursão.");
      }
      if (!form.destino.trim()) {
        throw new Error("Informe o destino.");
      }
      if (!form.slug.trim()) {
        throw new Error("Informe o slug.");
      }
      if (!form.dataSaida) {
        throw new Error("Informe a data de saída.");
      }
      if (form.tipoViagem === "pernoite" && !form.dataRetorno) {
        throw new Error("Informe a data de retorno para excursões de pernoite.");
      }
      if (form.dataRetorno && form.dataRetorno < form.dataSaida) {
        throw new Error(
          "A data de retorno não pode ser anterior à data de saída.",
        );
      }
      if (form.horarioSaida && !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.horarioSaida)) {
        throw new Error("Informe um horário de saída válido (HH:mm).");
      }
      if (
        form.horarioRetorno &&
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.horarioRetorno)
      ) {
        throw new Error("Informe um horário de retorno válido (HH:mm).");
      }
      if (form.vagasPagantes < 1) {
        throw new Error(
          "A excursão precisa de pelo menos uma vaga pagante.",
        );
      }
      if (form.pontosEmbarque.some((ponto) => !ponto.nome.trim())) {
        throw new Error("Preencha o nome de todos os pontos de embarque.");
      }
      if (form.pontosEmbarque.some((ponto) => !ponto.horario)) {
        throw new Error(
          "Preencha o horário de todos os pontos de embarque.",
        );
      }
      if (
        form.tipoViagem === "pernoite" &&
        form.quartos.some(
          (quarto) => !quarto.nome.trim() || quarto.capacidade < 1,
        )
      ) {
        throw new Error("Preencha nome e capacidade de todos os quartos.");
      }

      const input: ExcursaoInput = {
        titulo: form.titulo.trim(),
        destino: form.destino.trim(),
        slug: slugify(form.slug),
        tipoViagem: form.tipoViagem,
        dataSaida: form.dataSaida,
        dataRetorno:
          form.tipoViagem === "pernoite"
            ? form.dataRetorno
            : form.dataRetorno || form.dataSaida,
        horarioSaida: form.horarioSaida,
        horarioRetorno: form.horarioRetorno,
        vagasPagantes: form.vagasPagantes,
        valorPassagem: form.valorPassagem,
        idadeLimiteColo: form.idadeLimiteColo,
        status: form.status,
        custos: form.custos,
        minimoPacotes: projecaoPacotes.minimoPacotes,
        pontosEmbarque: form.pontosEmbarque.map((ponto, index) => ({
          id: ponto.id,
          nome: ponto.nome.trim(),
          horario: ponto.horario,
          ordem: index + 1,
        })),
        quartos:
          form.tipoViagem === "pernoite"
            ? form.quartos.map((quarto) => ({
                id: quarto.id,
                nome: quarto.nome.trim(),
                capacidade: Math.max(1, quarto.capacidade),
              }))
            : [],
        observacoes: form.observacoes,
      };

      if (excursao) {
        await updateExcursao(excursao.id, input);
      } else {
        await createExcursao(input);
      }
      onClose();
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar a excursão.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={editando ? "Editar excursão" : "Nova excursão"}
      description="Defina os dados comerciais, custos, pontos de embarque e quartos."
    >
      <form onSubmit={handleSubmit} className="space-y-7" noValidate>
        {erro ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200"
          >
            <CircleX className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Não foi possível salvar</p>
              <p className="mt-0.5 leading-5 break-words">{erro}</p>
            </div>
          </div>
        ) : null}

        <section>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <MapPin className="size-4 text-orange-600" />
            Identificação
          </h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Título" className="sm:col-span-2">
              <input
                className={inputClass}
                value={form.titulo}
                onChange={(event) => atualizarTitulo(event.target.value)}
                placeholder="Ex.: Serra Gaúcha — Natal Luz"
                required
              />
            </Field>
            <Field label="Destino">
              <input
                className={inputClass}
                value={form.destino}
                onChange={(event) => atualizar("destino", event.target.value)}
                placeholder="Gramado e Canela - RS"
                required
              />
            </Field>
            <Field
              label="Slug"
              hint="Usado na rota pública /reserva/[slug]."
            >
              <div className="flex gap-2">
                <input
                  className={inputClass}
                  value={form.slug}
                  onChange={(event) =>
                    atualizar(
                      "slug",
                      event.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]/g, "-"),
                    )
                  }
                  placeholder="serra-gaucha-natal-luz"
                  required
                />
                <button
                  type="button"
                  onClick={() => atualizar("slug", slugify(form.titulo))}
                  className={btnSecondary}
                  title="Gerar slug pelo título"
                >
                  <WandSparkles className="size-4" />
                </button>
              </div>
            </Field>
            <Field label="Tipo de viagem">
              <select
                className={inputClass}
                value={form.tipoViagem}
                onChange={(event) =>
                  atualizarTipoViagem(event.target.value as TipoViagem)
                }
              >
                {TIPOS_VIAGEM.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {TIPO_VIAGEM_LABEL[tipo]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select
                className={inputClass}
                value={form.status}
                onChange={(event) =>
                  atualizar("status", event.target.value as StatusExcursao)
                }
              >
                {STATUS_EXCURSAO.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_EXCURSAO_LABEL[status]}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                Datas e horários
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Data de saída">
                  <input
                    type="date"
                    className={inputClass}
                    value={form.dataSaida}
                    onChange={(event) =>
                      atualizarDataSaida(event.target.value)
                    }
                    required
                  />
                </Field>
                <Field label="Horário de saída">
                  <input
                    type="time"
                    className={inputClass}
                    value={form.horarioSaida}
                    onChange={(event) =>
                      atualizar("horarioSaida", event.target.value)
                    }
                  />
                </Field>
                <Field
                  label="Data de retorno"
                  hint="Em bate e volta, se vazio, usa a data de saída."
                >
                  <input
                    type="date"
                    className={inputClass}
                    value={form.dataRetorno}
                    min={form.dataSaida || undefined}
                    onChange={(event) =>
                      atualizar("dataRetorno", event.target.value)
                    }
                  />
                </Field>
                <Field label="Horário de retorno">
                  <input
                    type="time"
                    className={inputClass}
                    value={form.horarioRetorno}
                    onChange={(event) =>
                      atualizar("horarioRetorno", event.target.value)
                    }
                  />
                </Field>
              </div>
            </div>
            <Field label="Vagas pagantes">
              <input
                type="number"
                min={1}
                className={inputClass}
                value={form.vagasPagantes}
                onChange={(event) =>
                  atualizar("vagasPagantes", Number(event.target.value) || 0)
                }
              />
            </Field>
            <Field label="Valor da passagem (R$)">
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputClass}
                value={form.valorPassagem}
                onChange={(event) =>
                  atualizar("valorPassagem", Number(event.target.value) || 0)
                }
              />
            </Field>
            <Field
              label="Idade limite para colo"
              hint="Crianças até essa idade não consomem vaga pagante."
            >
              <input
                type="number"
                min={0}
                className={inputClass}
                value={form.idadeLimiteColo}
                onChange={(event) =>
                  atualizar("idadeLimiteColo", Number(event.target.value) || 0)
                }
              />
            </Field>
          </div>
        </section>

        <section>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Wallet className="size-4 text-orange-600" />
            Custos da excursão
          </h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Frete">
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputClass}
                value={form.custos.frete}
                onChange={(event) =>
                  atualizarCusto("frete", Number(event.target.value) || 0)
                }
              />
            </Field>
            <Field label="Guia">
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputClass}
                value={form.custos.guia}
                onChange={(event) =>
                  atualizarCusto("guia", Number(event.target.value) || 0)
                }
              />
            </Field>
            <Field label="Hospedagem">
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputClass}
                value={form.custos.hospedagem}
                onChange={(event) =>
                  atualizarCusto(
                    "hospedagem",
                    Number(event.target.value) || 0,
                  )
                }
              />
            </Field>
            <Field
              label="Custos variáveis (total)"
              hint="Orçamento variável da excursão inteira. O custo por passageiro é rateado pelas vagas pagantes."
            >
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputClass}
                value={form.custos.taxasVariaveisPorPassageiro}
                onChange={(event) =>
                  atualizarCusto(
                    "taxasVariaveisPorPassageiro",
                    Number(event.target.value) || 0,
                  )
                }
              />
            </Field>
            <Field label="Extras">
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputClass}
                value={form.custos.extras}
                onChange={(event) =>
                  atualizarCusto("extras", Number(event.target.value) || 0)
                }
              />
            </Field>
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Mínimo de pacotes vendidos
              </p>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  projecaoPacotes.minimoPacotes === null
                    ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-300"
                    : projecaoPacotes.excedeVagas
                      ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300"
                }`}
              >
                {projecaoPacotes.minimoPacotes === null
                  ? "Não fecha a conta"
                  : projecaoPacotes.custosFixos <= 0 &&
                      form.valorPassagem <= 0
                    ? "Aguardando dados"
                    : `${projecaoPacotes.minimoPacotes} de ${projecaoPacotes.vagasPagantes} vaga(s)`}
              </span>
            </div>

            <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Custos fixos
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {formatCurrency(projecaoPacotes.custosFixos)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Custo variável/pax
                </dt>
                <dd
                  className={`mt-0.5 text-sm font-semibold ${
                    projecaoPacotes.valorCobreCustoVariavel
                      ? "text-slate-900 dark:text-white"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatCurrency(projecaoPacotes.custoVariavelPorPacote)}
                </dd>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {formatCurrency(projecaoPacotes.custoVariavelTotal)} ÷{" "}
                  {projecaoPacotes.vagasPagantes} vaga(s)
                </p>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Margem por pacote
                </dt>
                <dd
                  className={`mt-0.5 text-sm font-semibold ${
                    projecaoPacotes.valorCobreCustoVariavel
                      ? "text-slate-900 dark:text-white"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatCurrency(projecaoPacotes.margemPorPacote)}
                </dd>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {formatCurrency(form.valorPassagem)} -{" "}
                  {formatCurrency(projecaoPacotes.custoVariavelPorPacote)}
                </p>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Lucro na lotação
                </dt>
                <dd
                  className={`mt-0.5 text-sm font-semibold ${
                    projecaoPacotes.lucroProjetadoNaLotacao >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatCurrency(projecaoPacotes.lucroProjetadoNaLotacao)}
                </dd>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {projecaoPacotes.vagasPagantes} vaga(s) pagante(s)
                </p>
              </div>
            </dl>

            {!projecaoPacotes.valorCobreCustoVariavel &&
            (projecaoPacotes.custosFixos > 0 || form.valorPassagem > 0) ? (
              <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-300">
                O valor do pacote não cobre o custo variável por passageiro
                ({formatCurrency(projecaoPacotes.custoVariavelPorPacote)}). O
                orçamento variável total de{" "}
                {formatCurrency(projecaoPacotes.custoVariavelTotal)} é rateado
                entre as {projecaoPacotes.vagasPagantes} vaga(s). Aumente o
                valor do pacote, as vagas ou reduza o custo variável total.
              </p>
            ) : projecaoPacotes.vagasPagantes < 1 ? (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300">
                Informe pelo menos uma vaga pagante para ratear o custo
                variável e comparar com o mínimo de pacotes.
              </p>
            ) : projecaoPacotes.excedeVagas ? (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300">
                O mínimo de {projecaoPacotes.minimoPacotes} passageiro(s)
                pagante(s) ultrapassa as {projecaoPacotes.vagasPagantes}{" "}
                vaga(s) disponíveis. Ajuste o valor do pacote, os custos ou as
                vagas para fechar a conta.
              </p>
            ) : form.valorPassagem <= 0 && projecaoPacotes.custosFixos <= 0 ? (
              <p className="mt-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-5 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                Informe o valor do pacote e os custos orçados para calcular o
                mínimo de pacotes vendidos.
              </p>
            ) : (
              <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-5 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300">
                Venda {projecaoPacotes.minimoPacotes} passageiro(s) pagante(s) —
                ou seja, {projecaoPacotes.minimoPacotes} de{" "}
                {projecaoPacotes.vagasPagantes} vaga(s) — para cobrir os custos.
                O lucro projetado na lotação é{" "}
                {formatCurrency(projecaoPacotes.lucroProjetadoNaLotacao)}.
              </p>
            )}
          </div>
        </section>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Users className="size-4 text-orange-600" />
              Pontos de embarque
            </h3>
            <button
              type="button"
              onClick={adicionarPonto}
              className={btnSecondary}
            >
              <Plus className="size-4" />
              Adicionar ponto
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {form.pontosEmbarque.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500 dark:border-white/15 dark:text-slate-400">
                Nenhum ponto de embarque cadastrado.
              </p>
            ) : null}

            {form.pontosEmbarque.map((ponto, index) => (
              <div
                key={ponto.id}
                className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-[auto_1fr_120px_auto] sm:items-end dark:border-white/10 dark:bg-white/[0.03]"
              >
                <span className="grid size-9 place-items-center rounded-lg bg-white text-sm font-semibold text-slate-600 shadow-sm dark:bg-slate-900 dark:text-slate-300">
                  {index + 1}
                </span>
                <Field label="Nome">
                  <input
                    className={inputClass}
                    value={ponto.nome}
                    onChange={(event) =>
                      atualizarPonto(ponto.id, "nome", event.target.value)
                    }
                    placeholder="Centro — Av. Borges de Medeiros"
                  />
                </Field>
                <Field label="Horário">
                  <input
                    type="time"
                    className={inputClass}
                    value={ponto.horario}
                    onChange={(event) =>
                      atualizarPonto(ponto.id, "horario", event.target.value)
                    }
                  />
                </Field>
                <div className="flex items-center gap-1 pb-0.5">
                  <button
                    type="button"
                    onClick={() => moverPonto(index, -1)}
                    disabled={index === 0}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-slate-900 disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label="Mover para cima"
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moverPonto(index, 1)}
                    disabled={index === form.pontosEmbarque.length - 1}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-slate-900 disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label="Mover para baixo"
                  >
                    <ArrowDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removerPonto(ponto.id)}
                    className="rounded-lg p-2 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-400/10"
                    aria-label="Remover ponto"
                  >
                    <Trash className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {form.tipoViagem === "pernoite" ? (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <BedDouble className="size-4 text-orange-600" />
                Quartos
              </h3>
              <button
                type="button"
                onClick={adicionarQuarto}
                className={btnSecondary}
              >
                <Plus className="size-4" />
                Adicionar quarto
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {form.quartos.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500 dark:border-white/15 dark:text-slate-400">
                  Nenhum quarto cadastrado. Adicione os quartos para controlar a
                  ocupação.
                </p>
              ) : null}

              {form.quartos.map((quarto, index) => (
                <div
                  key={quarto.id}
                  className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-[1fr_140px_auto] sm:items-end dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <Field label={`Quarto ${index + 1} — nome`}>
                    <input
                      className={inputClass}
                      value={quarto.nome}
                      onChange={(event) =>
                        atualizarQuarto(
                          quarto.id,
                          "nome",
                          event.target.value,
                        )
                      }
                      placeholder="Quarto 101"
                    />
                  </Field>
                  <Field label="Capacidade">
                    <input
                      type="number"
                      min={1}
                      className={inputClass}
                      value={quarto.capacidade}
                      onChange={(event) =>
                        atualizarQuarto(
                          quarto.id,
                          "capacidade",
                          Number(event.target.value) || 1,
                        )
                      }
                    />
                  </Field>
                  <button
                    type="button"
                    onClick={() => removerQuarto(quarto.id)}
                    className="mb-0.5 rounded-lg p-2.5 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-400/10"
                    aria-label="Remover quarto"
                  >
                    <Trash className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <Field label="Observações">
          <textarea
            className={`${inputClass} min-h-24 resize-y`}
            value={form.observacoes}
            onChange={(event) => atualizar("observacoes", event.target.value)}
            placeholder="Informações internas sobre a excursão..."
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
            {editando ? "Salvar alterações" : "Criar excursão"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
