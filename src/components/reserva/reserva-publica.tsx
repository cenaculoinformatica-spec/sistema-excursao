"use client";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Baby,
  BedDouble,
  BusFront,
  CalendarDays,
  CircleCheck,
  CircleX,
  Clock,
  IdCard,
  Images,
  Info,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Plus,
  Ticket,
  Trash,
  Triangle,
  UserRound,
  Users,
  Video,
  Wallet,
  ZoomIn,
} from "lucide-react";

import {
  btnPrimary,
  btnSecondary,
  Field,
  inputClass,
} from "@/components/admin/ui";
import {
  CardPagamentoConfirmacao,
  FormasPagamentoBloco,
} from "@/components/pagamento/pagamento-publico";
import { LogoVamojunto } from "@/components/brand/logo-vamojunto";
import { Lightbox } from "@/components/lightbox/lightbox";
import { useReservaPublica } from "@/hooks/use-reserva-publica";
import { calcularIdade, novoId } from "@/lib/admin";
import { isFirebaseConfigured } from "@/lib/firebase";
import { formatCurrency, formatDate, formatDateRange } from "@/lib/format";
import {
  apenasDigitos,
  buildWhatsAppOrganizadorComMensagem,
  normalizarDocumento,
  validarCpf,
} from "@/lib/reserva";
import {
  registrarPreCadastro,
  type PassageiroPreCadastro,
} from "@/services/firestore";
import {
  TIPO_PASSAGEIRO_LABEL,
  TIPO_VIAGEM_LABEL,
  type ConfigPagamento,
  type Excursao,
  type MidiaExcursao,
  type PontoEmbarque,
  type TipoPassageiro,
} from "@/types";

interface CriancaForm {
  id: string;
  nome: string;
  documento: string;
  dataNascimento: string;
}

interface FormularioReserva {
  nome: string;
  cpf: string;
  rg: string;
  dataNascimento: string;
  telefone: string;
  contatoEmergencia: string;
  observacoes: string;
  pontoEmbarqueId: string;
  criancas: CriancaForm[];
}

interface ConfirmacaoReserva {
  excursao: Excursao;
  passageiros: { nome: string; tipoPassageiro: TipoPassageiro }[];
  ponto: PontoEmbarque;
  valorTotal: number;
}

function formularioInicial(): FormularioReserva {
  return {
    nome: "",
    cpf: "",
    rg: "",
    dataNascimento: "",
    telefone: "",
    contatoEmergencia: "",
    observacoes: "",
    pontoEmbarqueId: "",
    criancas: [],
  };
}

function dataValida(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [ano, mes, dia] = value.split("-").map(Number);
  const data = new Date(ano, mes - 1, dia);

  return (
    data.getFullYear() === ano &&
    data.getMonth() === mes - 1 &&
    data.getDate() === dia
  );
}

function dataDaViagem(dataSaida: string): Date {
  const data = new Date(`${dataSaida}T12:00:00`);
  return Number.isNaN(data.getTime()) ? new Date() : data;
}

export function ReservaPublica({ slug }: { slug: string }) {
  const {
    excursao,
    organizador,
    totalPagantes,
    vagasRestantes,
    carregando,
    naoEncontrada,
    erro,
    atualizarVagas,
  } = useReservaPublica(slug);

  const nomeAgencia = organizador?.nomeAgencia ?? "VamoJunto";
  const linkPacotes = organizador ? `/pacotes/${organizador.slug}` : "/pacotes";

  const [formulario, setFormulario] =
    useState<FormularioReserva>(formularioInicial);
  const [enviando, setEnviando] = useState(false);
  const [erroFormulario, setErroFormulario] = useState<string | null>(null);
  const [confirmacao, setConfirmacao] =
    useState<ConfirmacaoReserva | null>(null);

  const referenciaViagem = useMemo(
    () => (excursao ? dataDaViagem(excursao.dataSaida) : new Date()),
    [excursao],
  );

  useEffect(() => {
    if (!excursao) {
      return;
    }

    setFormulario((atual) => {
      if (atual.pontoEmbarqueId) {
        return atual;
      }

      const primeiroPonto = excursao.pontosEmbarque[0]?.id ?? "";
      return primeiroPonto
        ? { ...atual, pontoEmbarqueId: primeiroPonto }
        : atual;
    });
  }, [excursao]);

  useEffect(() => {
    setFormulario(formularioInicial());
    setErroFormulario(null);
    setConfirmacao(null);
  }, [slug]);

  function atualizarCampo<K extends keyof FormularioReserva>(
    campo: K,
    valor: FormularioReserva[K],
  ) {
    setFormulario((atual) => ({ ...atual, [campo]: valor }));
  }

  function adicionarCrianca() {
    setFormulario((atual) => ({
      ...atual,
      criancas: [
        ...atual.criancas,
        {
          id: novoId("crianca"),
          nome: "",
          documento: "",
          dataNascimento: "",
        },
      ],
    }));
  }

  function removerCrianca(id: string) {
    setFormulario((atual) => ({
      ...atual,
      criancas: atual.criancas.filter((crianca) => crianca.id !== id),
    }));
  }

  function atualizarCrianca(
    id: string,
    campo: keyof Omit<CriancaForm, "id">,
    valor: string,
  ) {
    setFormulario((atual) => ({
      ...atual,
      criancas: atual.criancas.map((crianca) =>
        crianca.id === id ? { ...crianca, [campo]: valor } : crianca,
      ),
    }));
  }

  function validarFormulario(): string | null {
    if (!excursao) {
      return "A excursão não está mais disponível.";
    }

    if (excursao.status === "concluida") {
      return "Esta excursão já foi concluída e não aceita novos pré-cadastros.";
    }

    if (!formulario.nome.trim()) {
      return "Informe o nome completo do passageiro principal.";
    }

    if (!validarCpf(formulario.cpf)) {
      return "Informe um CPF válido (11 dígitos e verificadores corretos).";
    }

    if (!dataValida(formulario.dataNascimento)) {
      return "Informe uma data de nascimento válida para o passageiro principal.";
    }

    if (calcularIdade(formulario.dataNascimento) === null) {
      return "A data de nascimento do passageiro principal não pode estar no futuro.";
    }

    if (apenasDigitos(formulario.telefone).length < 10) {
      return "Informe um telefone/WhatsApp válido com DDD.";
    }

    if (!formulario.contatoEmergencia.trim()) {
      return "Informe um contato de emergência.";
    }

    if (excursao.pontosEmbarque.length === 0) {
      return "A organização ainda não cadastrou os pontos de embarque desta excursão. Entre em contato para concluir o pré-cadastro.";
    }

    if (
      !formulario.pontoEmbarqueId ||
      !excursao.pontosEmbarque.some(
        (ponto) => ponto.id === formulario.pontoEmbarqueId,
      )
    ) {
      return "Escolha um ponto de embarque.";
    }

    const documentos = new Set<string>([normalizarDocumento(formulario.cpf)]);

    for (const crianca of formulario.criancas) {
      const nome = crianca.nome.trim();
      const documento = normalizarDocumento(crianca.documento);

      if (!nome) {
        return "Informe o nome completo de todas as crianças de colo.";
      }

      if (!documento) {
        return `Informe o documento de ${nome} (CPF, RG ou certidão).`;
      }

      if (documentos.has(documento)) {
        return `O documento de ${nome} está repetido. Use um documento diferente para cada passageiro.`;
      }
      documentos.add(documento);

      if (!dataValida(crianca.dataNascimento)) {
        return `Informe uma data de nascimento válida para ${nome}.`;
      }

      const idade = calcularIdade(crianca.dataNascimento, referenciaViagem);

      if (idade === null) {
        return `A data de nascimento de ${nome} não é válida para a data da viagem.`;
      }

      if (idade > excursao.idadeLimiteColo) {
        return `${nome} terá ${idade} anos na data da viagem. O limite para colo é ${excursao.idadeLimiteColo} anos; cadastre como passageiro pagante.`;
      }
    }

    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (enviando || !excursao) {
      return;
    }

    setErroFormulario(null);
    const validacao = validarFormulario();

    if (validacao) {
      setErroFormulario(validacao);
      return;
    }

    const ponto = excursao.pontosEmbarque.find(
      (item) => item.id === formulario.pontoEmbarqueId,
    );

    if (!ponto) {
      setErroFormulario("Escolha um ponto de embarque válido.");
      return;
    }

    const entradas: PassageiroPreCadastro[] = [
      {
        nome: formulario.nome.trim(),
        cpf: formulario.cpf.trim(),
        rg: formulario.rg.trim(),
        dataNascimento: formulario.dataNascimento,
        telefone: formulario.telefone.trim(),
        contatoEmergencia: formulario.contatoEmergencia.trim(),
        observacoes: formulario.observacoes.trim(),
        pontoEmbarqueId: formulario.pontoEmbarqueId,
        tipoPassageiro: "pagante",
      },
      ...formulario.criancas.map(
        (crianca): PassageiroPreCadastro => {
          const documento = crianca.documento.trim();
          const pareceCpf = apenasDigitos(documento).length === 11;

          return {
            nome: crianca.nome.trim(),
            cpf: pareceCpf ? documento : "",
            rg: pareceCpf ? "" : documento,
            dataNascimento: crianca.dataNascimento,
            telefone: formulario.telefone.trim(),
            contatoEmergencia: formulario.contatoEmergencia.trim(),
            observacoes: "",
            pontoEmbarqueId: formulario.pontoEmbarqueId,
            tipoPassageiro: "colo",
          };
        },
      ),
    ];

    setEnviando(true);
    try {
      const resultado = await registrarPreCadastro(excursao, entradas);

      setConfirmacao({
        excursao,
        passageiros: resultado.passageiros.map((passageiro) => ({
          nome: passageiro.nome,
          tipoPassageiro: passageiro.tipoPassageiro,
        })),
        ponto,
        valorTotal: resultado.valorTotal,
      });
      setFormulario(formularioInicial());
      window.scrollTo({ top: 0, behavior: "smooth" });
      // Recontagem agregada para refletir as vagas já ocupadas pelo pré-cadastro.
      atualizarVagas();
    } catch (error) {
      console.error(
        "[reserva-publica] Falha ao concluir pré-cadastro:",
        {
          code: error instanceof Error ? (error as { code?: string }).code : "unknown",
          message: error instanceof Error ? error.message : String(error),
          nome: formulario.nome,
          cpf: formulario.cpf,
          excursao: excursao?.titulo,
          excursaoId: excursao?.id,
          organizadorId: excursao?.organizadorId,
          pontoEmbarqueId: formulario.pontoEmbarqueId,
          totalPagantes: formulario.criancas.length + 1,
        },
      );
      setErroFormulario(
        error instanceof Error
          ? error.message
          : "Não foi possível concluir o pré-cadastro. Tente novamente.",
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-50/80 dark:bg-slate-950">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/2 h-[26rem] w-[46rem] -translate-x-1/2 rounded-full bg-orange-200/50 blur-3xl dark:bg-orange-500/10" />
        <div className="absolute -bottom-40 -right-32 size-[24rem] rounded-full bg-sky-200/40 blur-3xl dark:bg-sky-500/10" />
      </div>

      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-orange-600 text-white shadow-lg shadow-orange-600/25">
            <BusFront className="size-5" />
          </span>
          <span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
              Excursões
            </span>
            <span className="block text-sm font-semibold text-slate-950 dark:text-white">
              {nomeAgencia}
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href={linkPacotes}
            className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 shadow-sm transition hover:bg-orange-100 dark:border-orange-400/25 dark:bg-orange-400/10 dark:text-orange-300 dark:hover:bg-orange-400/20"
          >
            <Images className="size-3.5" />
            <span className="hidden sm:inline">Outras excursões</span>
            <span className="sm:hidden">Pacotes</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm backdrop-blur transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <ArrowLeft className="size-3.5" />
            Voltar ao site
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-14 pt-2 sm:px-6">
        {!isFirebaseConfigured ? (
          <EstadoCard
            icon={<Info className="size-8 text-amber-500" />}
            titulo="Configuração pendente"
            descricao="O pré-cadastro online será exibido após configurar as variáveis NEXT_PUBLIC_FIREBASE_* em .env.local."
          />
        ) : carregando ? (
          <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <LoaderCircle className="size-7 animate-spin text-orange-600" />
            Carregando excursão…
          </div>
        ) : naoEncontrada ? (
          <EstadoCard
            icon={<BusFront className="size-8 text-slate-400" />}
            titulo="Excursão não encontrada"
            descricao="Confira o link recebido. A excursão pode ter sido removida ou o endereço está incorreto."
            acao={
              <Link href="/" className={btnPrimary}>
                <ArrowLeft className="size-4" />
                Ir para a página inicial
              </Link>
            }
          />
        ) : erro ? (
          <EstadoCard
            icon={<CircleX className="size-8 text-rose-500" />}
            titulo="Não foi possível carregar"
            descricao={erro}
          />
        ) : excursao && confirmacao ? (
          <ConfirmacaoView
            confirmacao={confirmacao}
            configPagamento={organizador?.configPagamento ?? null}
            onNovaReserva={() => {
              setConfirmacao(null);
              setFormulario({
                ...formularioInicial(),
                pontoEmbarqueId:
                  confirmacao.excursao.pontosEmbarque[0]?.id ?? "",
              });
              setErroFormulario(null);
            }}
          />
        ) : excursao ? (
          <>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <ResumoExcursao
              excursao={excursao}
              vagasRestantes={vagasRestantes}
              totalPagantes={totalPagantes}
              className="order-1 lg:order-2 lg:sticky lg:top-5"
            />

            <div className="order-2 lg:order-1">
              {vagasRestantes <= 0 ? (
                <EsgotadoCard excursao={excursao} />
              ) : (
                <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 dark:border-white/10 dark:bg-slate-900">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-400/10 dark:text-orange-300">
                      <UserRound className="size-5" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-600 dark:text-orange-400">
                        Pré-cadastro online
                      </p>
                      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
                        Garanta sua vaga
                      </h1>
                      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                        Preencha os dados do passageiro principal e, se houver,
                        das crianças de colo. O pagamento do sinal confirma a
                        reserva.
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSubmit}
                    className="mt-6 space-y-7"
                    noValidate
                  >
                    {erroFormulario ? (
                      <div className="flex gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200">
                        <CircleX className="mt-0.5 size-4 shrink-0" />
                        <p className="leading-5">{erroFormulario}</p>
                      </div>
                    ) : null}

                    <div>
                      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <UserRound className="size-4 text-orange-600" />
                        Passageiro principal
                      </h2>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Ocupa 1 vaga pagante.
                      </p>

                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        <Field
                          label="Nome completo"
                          className="sm:col-span-2"
                        >
                          <input
                            className={inputClass}
                            value={formulario.nome}
                            onChange={(event) =>
                              atualizarCampo("nome", event.target.value)
                            }
                            autoComplete="name"
                            placeholder="Como está no documento"
                            required
                          />
                        </Field>

                        <Field label="CPF">
                          <input
                            className={inputClass}
                            value={formulario.cpf}
                            onChange={(event) =>
                              atualizarCampo("cpf", event.target.value)
                            }
                            inputMode="numeric"
                            autoComplete="off"
                            placeholder="000.000.000-00"
                            required
                          />
                        </Field>

                        <Field label="RG">
                          <input
                            className={inputClass}
                            value={formulario.rg}
                            onChange={(event) =>
                              atualizarCampo("rg", event.target.value)
                            }
                            autoComplete="off"
                            placeholder="Opcional"
                          />
                        </Field>

                        <Field label="Data de nascimento">
                          <input
                            type="date"
                            className={inputClass}
                            value={formulario.dataNascimento}
                            onChange={(event) =>
                              atualizarCampo(
                                "dataNascimento",
                                event.target.value,
                              )
                            }
                            required
                          />
                        </Field>

                        <Field label="Telefone / WhatsApp">
                          <input
                            type="tel"
                            className={inputClass}
                            value={formulario.telefone}
                            onChange={(event) =>
                              atualizarCampo("telefone", event.target.value)
                            }
                            inputMode="tel"
                            autoComplete="tel"
                            placeholder="(51) 99999-9999"
                            required
                          />
                        </Field>

                        <Field
                          label="Contato de emergência"
                          className="sm:col-span-2"
                          hint="Nome e telefone de alguém para contato durante a viagem."
                        >
                          <input
                            className={inputClass}
                            value={formulario.contatoEmergencia}
                            onChange={(event) =>
                              atualizarCampo(
                                "contatoEmergencia",
                                event.target.value,
                              )
                            }
                            placeholder="Nome — (51) 99999-9999"
                            required
                          />
                        </Field>

                        <Field
                          label="Ponto de embarque"
                          className="sm:col-span-2"
                        >
                          <select
                            className={inputClass}
                            value={formulario.pontoEmbarqueId}
                            onChange={(event) =>
                              atualizarCampo(
                                "pontoEmbarqueId",
                                event.target.value,
                              )
                            }
                            required
                          >
                            <option value="">Selecione o ponto</option>
                            {excursao.pontosEmbarque.map((ponto) => (
                              <option key={ponto.id} value={ponto.id}>
                                {ponto.ordem}. {ponto.nome} — {ponto.horario}
                              </option>
                            ))}
                          </select>
                        </Field>

                        <Field
                          label="Observações médicas"
                          className="sm:col-span-2"
                          hint="Alergias, medicamentos de uso contínuo ou outras informações importantes."
                        >
                          <textarea
                            className={`${inputClass} min-h-20 resize-y`}
                            value={formulario.observacoes}
                            onChange={(event) =>
                              atualizarCampo(
                                "observacoes",
                                event.target.value,
                              )
                            }
                            placeholder="Opcional"
                          />
                        </Field>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-6 dark:border-white/10">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                            <Baby className="size-4 text-violet-500" />
                            Crianças de colo
                          </h2>
                          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                            Até {excursao.idadeLimiteColo} anos na data da
                            viagem. Não consomem vaga pagante.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            adicionarCrianca();
                          }}
                          className={btnSecondary}
                        >
                          <Plus className="size-4" />
                          Adicionar criança
                        </button>
                      </div>

                      {formulario.criancas.length === 0 ? (
                        <p className="mt-3 rounded-xl border border-dashed border-slate-300 px-4 py-4 text-center text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
                          Nenhuma criança de colo nesta reserva.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-3">
                          {formulario.criancas.map((crianca, index) => {
                            const idade = calcularIdade(
                              crianca.dataNascimento || null,
                              referenciaViagem,
                            );

                            return (
                              <div
                                key={crianca.id}
                                className="rounded-2xl border border-violet-200 bg-violet-50/40 p-3.5 dark:border-violet-400/20 dark:bg-violet-400/5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                                    Criança {index + 1}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      removerCrianca(crianca.id);
                                    }}
                                    className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-100 dark:hover:bg-rose-400/10"
                                    aria-label={`Remover criança ${index + 1}`}
                                  >
                                    <Trash className="size-4" />
                                  </button>
                                </div>

                                <div className="mt-2 grid gap-3 sm:grid-cols-3">
                                  <Field
                                    label="Nome completo"
                                    className="sm:col-span-3"
                                  >
                                    <input
                                      className={inputClass}
                                      value={crianca.nome}
                                      onChange={(event) =>
                                        atualizarCrianca(
                                          crianca.id,
                                          "nome",
                                          event.target.value,
                                        )
                                      }
                                      placeholder="Nome da criança"
                                      required
                                    />
                                  </Field>

                                  <Field
                                    label="Documento"
                                    hint="CPF, RG ou certidão."
                                  >
                                    <input
                                      className={inputClass}
                                      value={crianca.documento}
                                      onChange={(event) =>
                                        atualizarCrianca(
                                          crianca.id,
                                          "documento",
                                          event.target.value,
                                        )
                                      }
                                      placeholder="CPF/RG/certidão"
                                      required
                                    />
                                  </Field>

                                  <Field
                                    label="Data de nascimento"
                                    className="sm:col-span-2"
                                    hint={
                                      idade !== null
                                        ? `${idade} ano(s) na data da viagem.`
                                        : "Será validada pelo limite de colo."
                                    }
                                  >
                                    <input
                                      type="date"
                                      className={inputClass}
                                      value={crianca.dataNascimento}
                                      onChange={(event) =>
                                        atualizarCrianca(
                                          crianca.id,
                                          "dataNascimento",
                                          event.target.value,
                                        )
                                      }
                                      required
                                    />
                                  </Field>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <FormasPagamentoBloco
                      config={organizador?.configPagamento}
                    />

                    <div className="border-t border-slate-100 pt-5 dark:border-white/10">
                      <button
                        type="submit"
                        disabled={enviando}
                        className={`${btnPrimary} w-full py-3 text-base sm:w-auto`}
                      >
                        {enviando ? (
                          <LoaderCircle className="size-5 animate-spin" />
                        ) : (
                          <ArrowRight className="size-5" />
                        )}
                        {enviando
                          ? "Registrando pré-cadastro…"
                          : "Enviar pré-cadastro"}
                      </button>
                      <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        A reserva fica com pagamento pendente até a confirmação
                        do sinal pela organização.
                      </p>
                    </div>
                  </form>
                </section>
              )}
            </div>
            </div>

            <GaleriaMidias midias={excursao.midias} />

            <Link
              href={linkPacotes}
              className="mt-5 flex flex-col gap-3 rounded-3xl border border-orange-200 bg-gradient-to-r from-orange-50 to-white p-5 shadow-sm transition hover:border-orange-300 hover:shadow-md sm:flex-row sm:items-center sm:justify-between dark:border-orange-400/25 dark:from-orange-400/10 dark:to-slate-900"
            >
              <span className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300">
                  <Images className="size-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-950 dark:text-white">
                    Outras excursões disponíveis
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-slate-600 dark:text-slate-400">
                    Conheça o catálogo completo de pacotes, com datas, valores
                    e vagas atualizadas.
                  </span>
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-orange-600/20">
                Ver catálogo
                <ArrowRight className="size-4" />
              </span>
            </Link>
          </>
        ) : null}
      </main>

      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 pb-6 text-xs text-slate-400 sm:px-6 dark:text-slate-500">
        <p>{nomeAgencia} · Pré-cadastro de excursões</p>
        <p className="flex items-center gap-1.5">
          <LogoVamojunto altura={16} />
          <span>
            Desenvolvido com <strong className="font-semibold">VamoJunto</strong>{" "}
            • Gestão de Excursões
          </span>
        </p>
      </footer>
    </div>
  );
}

function GaleriaMidias({ midias }: { midias: MidiaExcursao[] }) {
  if (midias.length === 0) {
    return null;
  }

  const [lightboxAberto, setLightboxAberto] = useState(false);
  const [indiceLightbox, setIndiceLightbox] = useState(0);

  const urlsImagens = midias
    .filter((midia) => midia.tipo === "imagem")
    .map((midia) => midia.url);

  // Reseta o índice imediatamente quando o lightbox fecha.
  const resetarIndiceLightbox = () => {
    setIndiceLightbox(0);
  };

  if (urlsImagens.length === 0) {
    return null;
  }

  return (
    <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-white/10 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Images className="size-4 text-orange-600" />
          Fotos e vídeos
        </h2>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
          {midias.length} mídia(s)
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {midias.map((midia, index) => (
          <figure
            key={`${midia.publicId || midia.url}-${index}`}
            className={`overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-white/10 ${
              index === 0 ? "sm:col-span-2 lg:col-span-2" : ""
            }`}
          >
            <div className="aspect-video cursor-pointer hover:opacity-90 transition group">
              {midia.tipo === "imagem" ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setIndiceLightbox(urlsImagens.indexOf(midia.url));
                    setLightboxAberto(true);
                  }}
                  className="w-full h-full block"
                  aria-label={`Ampliar ${midia.nome}`}
                >
                  <img
                    src={midia.url}
                    alt={midia.nome}
                    loading="lazy"
                    className="size-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-end px-3 py-2 pointer-events-none">
                    <ZoomIn className="size-4 text-white" />
                  </div>
                </button>
              ) : (
                <video
                  src={midia.url}
                  controls
                  playsInline
                  preload="metadata"
                  className="size-full object-cover"
                />
              )}
            </div>
            <figcaption className="flex items-center gap-1.5 bg-white px-3 py-2 text-[11px] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              {midia.tipo === "imagem" ? (
                <Images className="size-3.5 shrink-0 text-sky-500" />
              ) : (
                <Video className="size-3.5 shrink-0 text-violet-500" />
              )}
              <span className="truncate">{midia.nome}</span>
            </figcaption>
          </figure>
        ))}
      </div>

      {lightboxAberto && urlsImagens.length > 0 ? (
        <Lightbox
          imagens={urlsImagens}
          indiceInicial={0}
          onClose={() => {
            resetarIndiceLightbox();
            setLightboxAberto(false);
          }}
        />
      ) : null}
    </section>
  );
}

function ResumoExcursao({
  excursao,
  vagasRestantes,
  totalPagantes,
  className = "",
}: {
  excursao: Excursao;
  vagasRestantes: number;
  totalPagantes: number;
  className?: string;
}) {
  const esgotado = vagasRestantes <= 0;
  const horarioSaida =
    excursao.horarioSaida ||
    excursao.pontosEmbarque[0]?.horario ||
    "A definir";

  return (
    <aside
      className={`overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900 ${className}`}
    >
      <div className="border-b border-slate-100 bg-slate-50/70 p-5 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300">
            {excursao.tipoViagem === "pernoite" ? (
              <BedDouble className="size-3.5" />
            ) : (
              <BusFront className="size-3.5" />
            )}
            {TIPO_VIAGEM_LABEL[excursao.tipoViagem]}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
              esgotado
                ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300"
            }`}
          >
            <Users className="size-3.5" />
            {esgotado
              ? "Esgotado"
              : `${vagasRestantes} vaga(s) restante(s)`}
          </span>
        </div>

        <h2 className="mt-3 text-xl font-semibold leading-snug text-slate-950 dark:text-white">
          {excursao.titulo}
        </h2>
        <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600 dark:text-slate-400">
          <MapPin className="mt-0.5 size-4 shrink-0" />
          {excursao.destino}
        </p>
      </div>

      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl border border-slate-100 p-3 dark:border-white/10">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <CalendarDays className="size-3.5" /> Datas
            </p>
            <p className="mt-1 font-medium text-slate-900 dark:text-white">
              {formatDateRange(
                excursao.dataSaida,
                excursao.dataRetorno,
                excursao.horarioSaida,
                excursao.horarioRetorno,
              )}
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 p-3 dark:border-white/10">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <Wallet className="size-3.5" /> Passagem
            </p>
            <p className="mt-1 font-medium text-slate-900 dark:text-white">
              {formatCurrency(excursao.valorPassagem)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 p-3 dark:border-white/10">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <Ticket className="size-3.5" /> Vagas
            </p>
            <p className="mt-1 font-medium text-slate-900 dark:text-white">
              {Math.max(0, excursao.vagasPagantes - totalPagantes)} de{" "}
              {excursao.vagasPagantes}
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 p-3 dark:border-white/10">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <Clock className="size-3.5" /> Horários
            </p>
            <p className="mt-1 font-medium text-slate-900 dark:text-white">
              {horarioSaida}
              {excursao.horarioRetorno
                ? ` → ${excursao.horarioRetorno}`
                : ""}
            </p>
          </div>
        </div>

        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <BusFront className="size-3.5" /> Pontos de embarque
          </h3>
          <ul className="mt-2 space-y-2">
            {excursao.pontosEmbarque.map((ponto) => (
              <li
                key={ponto.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2 text-sm dark:border-white/10"
              >
                <span className="flex items-start gap-1.5 text-slate-700 dark:text-slate-200">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-orange-500" />
                  {ponto.nome}
                </span>
                <span className="shrink-0 font-semibold text-slate-900 dark:text-white">
                  {ponto.horario}
                </span>
              </li>
            ))}
            {excursao.pontosEmbarque.length === 0 ? (
              <li className="rounded-xl border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-500 dark:border-white/15 dark:text-slate-400">
                Pontos de embarque serão informados pela organização.
              </li>
            ) : null}
          </ul>
        </div>

        <p className="flex items-start gap-1.5 rounded-xl bg-sky-50 px-3 py-2.5 text-xs leading-5 text-sky-800 dark:bg-sky-400/10 dark:text-sky-200">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Crianças de colo não ocupam vagas pagantes, mas precisam constar na
          lista oficial.
        </p>
      </div>
    </aside>
  );
}

function EsgotadoCard({ excursao }: { excursao: Excursao }) {
  const whatsappUrl = buildWhatsAppOrganizadorComMensagem(
    `Olá! Gostaria de entrar na lista de espera da excursão "${excursao.titulo}" (${formatDate(excursao.dataSaida)}).`,
  );

  return (
    <div className="rounded-3xl border border-amber-300/80 bg-amber-50 p-6 text-center shadow-sm dark:border-amber-400/30 dark:bg-amber-400/10">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
        <Triangle className="size-7" />
      </span>
      <h2 className="mt-4 text-xl font-semibold text-amber-950 dark:text-amber-100">
        Vagas pagantes esgotadas
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-amber-900/80 dark:text-amber-200/80">
        Todas as {excursao.vagasPagantes} vagas pagantes desta excursão já
        foram preenchidas. Entre em contato com a organização para saber sobre
        desistências ou lista de espera.
      </p>
      <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={btnPrimary}
          >
            <MessageCircle className="size-4" />
            Falar no WhatsApp
          </a>
        ) : null}
        <Link href="/" className={btnSecondary}>
          <ArrowLeft className="size-4" />
          Voltar ao início
        </Link>
        <Link href="/pacotes" className={btnSecondary}>
          <Images className="size-4" />
          Ver outras excursões
        </Link>
      </div>
    </div>
  );
}

function ConfirmacaoView({
  confirmacao,
  configPagamento,
  onNovaReserva,
}: {
  confirmacao: ConfirmacaoReserva;
  configPagamento: ConfigPagamento | null;
  onNovaReserva: () => void;
}) {
  const passageiroPrincipal = confirmacao.passageiros[0]?.nome ?? "";
  const whatsappUrl = buildWhatsAppOrganizadorComMensagem(
    `Olá! Fiz o pré-cadastro para "${confirmacao.excursao.titulo}".\nNome: ${passageiroPrincipal}\nPonto de embarque: ${confirmacao.ponto.nome} — ${confirmacao.ponto.horario}\nSegue o comprovante de pagamento.`,
    configPagamento?.whatsappComprovante,
  );
  const totalColo = confirmacao.passageiros.filter(
    (passageiro) => passageiro.tipoPassageiro === "colo",
  ).length;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-8 dark:border-emerald-400/25 dark:bg-slate-900">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
          <CircleCheck className="size-8" />
        </span>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">
          Pré-cadastro registrado
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
          Agora envie o comprovante do sinal
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">
          Seus dados foram salvos e a reserva está com pagamento pendente. A
          vaga é confirmada pela organização após a conferência do sinal.
        </p>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold text-slate-950 dark:text-white">
                {confirmacao.excursao.titulo}
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                <MapPin className="size-3.5" />
                {confirmacao.excursao.destino}
              </p>
            </div>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300">
              Pagamento pendente
            </span>
          </div>

          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Datas
              </dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">
                {formatDateRange(
                  confirmacao.excursao.dataSaida,
                  confirmacao.excursao.dataRetorno,
                  confirmacao.excursao.horarioSaida,
                  confirmacao.excursao.horarioRetorno,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Ponto de embarque
              </dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">
                {confirmacao.ponto.nome} — {confirmacao.ponto.horario}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Valor da passagem
              </dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">
                {formatCurrency(confirmacao.valorTotal)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Crianças de colo
              </dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">
                {totalColo}
              </dd>
            </div>
          </dl>

          <div className="mt-4 border-t border-slate-200 pt-4 dark:border-white/10">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Passageiros
            </h3>
            <ul className="mt-2 space-y-2">
              {confirmacao.passageiros.map((passageiro, index) => (
                <li
                  key={`${index}-${passageiro.nome}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm dark:bg-slate-950/40"
                >
                  <span className="font-medium text-slate-900 dark:text-white">
                    {passageiro.nome}
                  </span>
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
                    {passageiro.tipoPassageiro === "colo"
                      ? " · sem vaga"
                      : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <CardPagamentoConfirmacao
          config={configPagamento}
          excursao={confirmacao.excursao}
          nomePassageiro={passageiroPrincipal}
          valorTotal={confirmacao.valorTotal}
        />

        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <h3 className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <IdCard className="size-4 text-orange-600" />
            Próximo passo
          </h3>
          <p className="mx-auto mt-1 max-w-lg text-xs leading-5 text-slate-500 dark:text-slate-400">
            Envie o comprovante do sinal pelo WhatsApp com seus dados,
            ponto de embarque e tipo de vaga. Se preferir, a organização
            entrará em contato pelo telefone informado.
          </p>

          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:w-auto"
            >
              <MessageCircle className="size-4" />
              Enviar comprovante pelo WhatsApp
            </a>
          ) : (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200">
              O WhatsApp da organização ainda não foi configurado. Defina{" "}
              <code className="font-mono">
                NEXT_PUBLIC_WHATSAPP_ORGANIZADOR
              </code>{" "}
              para habilitar o envio do comprovante.
            </p>
          )}
        </div>

        <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onNovaReserva();
            }}
            className={btnSecondary}
          >
            <Plus className="size-4" />
            Fazer outro pré-cadastro
          </button>
          <Link href="/" className={btnSecondary}>
            <ArrowLeft className="size-4" />
            Voltar ao início
          </Link>
          <Link href="/pacotes" className={btnSecondary}>
            <Images className="size-4" />
            Ver outras excursões
          </Link>
        </div>
      </div>

      <p className="mt-4 text-center text-xs leading-5 text-slate-400 dark:text-slate-500">
        Guarde esta confirmação. A lista oficial da excursão inclui todos os
        passageiros cadastrados, inclusive crianças de colo.
      </p>
    </div>
  );
}

function EstadoCard({
  icon,
  titulo,
  descricao,
  acao,
}: {
  icon: ReactNode;
  titulo: string;
  descricao: string;
  acao?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center dark:border-white/15 dark:bg-white/[0.03]">
      {icon}
      <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
        {titulo}
      </h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
        {descricao}
      </p>
      {acao ? <div className="mt-5">{acao}</div> : null}
    </div>
  );
}
