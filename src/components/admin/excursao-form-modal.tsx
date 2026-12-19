"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  BedDouble,
  Check,
  CircleX,
  Copy,
  ImagePlus,
  Link2,
  LoaderCircle,
  MapPin,
  Plus,
  Save,
  Share2,
  Trash,
  Upload,
  Users,
  Video,
  Wallet,
  WandSparkles,
  ZoomIn,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { novoId, slugify } from "@/lib/admin";
import { calcularProjecaoPacotes } from "@/lib/financeiro";
import { formatCurrency, formatDateRange } from "@/lib/format";
import { compartilharLink, copiarTexto, linkReserva } from "@/lib/share";
import { createExcursao, updateExcursao } from "@/services/firestore";
import {
  ACCEPT_MIDIA,
  classificarLinkExterno,
  formatarBytes,
  LIMITE_FOTO_BYTES,
  LIMITE_VIDEO_BYTES,
  limparMidiaExcursao,
  mensagemErroUpload,
  uploadMidiaExcursao,
  validarArquivoMidia,
} from "@/services/storage";
import {
  STATUS_EXCURSAO,
  STATUS_EXCURSAO_LABEL,
  TIPOS_VIAGEM,
  TIPO_VIAGEM_LABEL,
  type CustosExcursao,
  type Excursao,
  type ExcursaoInput,
  type MidiaExcursao,
  type PontoEmbarqueSalvo,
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
import { Lightbox } from "@/components/lightbox/lightbox";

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

interface UploadEmAndamento {
  id: string;
  nome: string;
  progresso: number;
}

interface ExcursaoCriada {
  slug: string;
  titulo: string;
  dataSaida: string;
  dataRetorno: string | null;
  horarioSaida?: string;
  horarioRetorno?: string;
  valorPassagem: number;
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
  const { organizador } = useAuth();
  const [form, setForm] = useState<ExcursaoFormState>(() =>
    formularioInicial(excursao),
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [midias, setMidias] = useState<MidiaExcursao[]>(
    () => excursao?.midias ?? [],
  );
  const [uploads, setUploads] = useState<UploadEmAndamento[]>([]);
  const [erroMidia, setErroMidia] = useState<string | null>(null);
  const [linkExterno, setLinkExterno] = useState("");
  const [criada, setCriada] = useState<ExcursaoCriada | null>(null);
  const [linkCopiado, setLinkCopiado] = useState(false);
  const [pontosEmbarquePadrao, setPontosEmbarquePadrao] =
    useState<PontoEmbarqueSalvo[]>([]);
  const inputMidiaRef = useRef<HTMLInputElement>(null);
  const [lightboxAberto, setLightboxAberto] = useState(false);
  const [indiceLightbox, setIndiceLightbox] = useState(0);

  const editando = Boolean(excursao);
  const enviandoMidias = uploads.length > 0;
  const urlPublica =
    criada && typeof window !== "undefined" ? linkReserva(criada.slug) : "";

  useEffect(() => {
    if (!linkCopiado) {
      return;
    }

    const timeoutId = window.setTimeout(() => setLinkCopiado(false), 3500);
    return () => window.clearTimeout(timeoutId);
  }, [linkCopiado]);

  // Carrega os pontos de embarque padrão do organizador (reutilizáveis).
  useEffect(() => {
    if (!organizador) {
      return;
    }
    setPontosEmbarquePadrao(organizador.pontosEmbarquePadrao ?? []);
  }, [organizador]);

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

  /**
   * Aplica um ponto de embarque padrão salvo pelo organizador à lista de
   * pontos desta excursão, preservando o nome e o horário padrão (que podem
   * ser editados depois sem afetar o ponto salvo).
   */
  function aplicarPontoPadrao(pontoSalvo: PontoEmbarqueSalvo) {
    setForm((atual) => ({
      ...atual,
      pontosEmbarque: [
        ...atual.pontosEmbarque,
        {
          id: novoId("ponto"),
          nome: pontoSalvo.nome,
          horario: pontoSalvo.horarioPadrao ?? "",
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

  async function selecionarMidias(event: ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(event.target.files ?? []);
    // Permite selecionar o mesmo arquivo novamente após removê-lo.
    event.target.value = "";

    if (arquivos.length === 0) {
      return;
    }

    setErroMidia(null);
    const erros: string[] = [];

    for (const arquivo of arquivos) {
      const validacao = validarArquivoMidia(arquivo);
      if (validacao) {
        erros.push(validacao);
        continue;
      }

      const id = novoId("upload");
      setUploads((atual) => [
        ...atual,
        { id, nome: arquivo.name, progresso: 0 },
      ]);

      try {
        const midia = await uploadMidiaExcursao({
          arquivo,
          onProgress: (progresso) =>
            setUploads((atual) =>
              atual.map((item) =>
                item.id === id ? { ...item, progresso } : item,
              ),
            ),
        });
        setMidias((atual) => [...atual, midia]);
      } catch (error) {
        erros.push(`${arquivo.name}: ${mensagemErroUpload(error)}`);
      } finally {
        setUploads((atual) => atual.filter((item) => item.id !== id));
      }
    }

    if (erros.length > 0) {
      setErroMidia(erros.join(" "));
    }
  }

  function adicionarLinkExterno() {
    const valor = linkExterno.trim();

    if (!valor) {
      return;
    }

    let url: URL;
    try {
      url = new URL(valor);
    } catch {
      setErroMidia(
        "Informe um link válido começando com http:// ou https://.",
      );
      return;
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      setErroMidia("O link precisa usar http:// ou https://.");
      return;
    }

    const endereco = url.toString();

    if (midias.some((midia) => midia.url === endereco)) {
      setErroMidia("Este link já foi adicionado à galeria.");
      return;
    }

    const tipo = classificarLinkExterno(endereco);
    const nomeArquivo = decodeURIComponent(
      url.pathname.split("/").filter(Boolean).pop() || "",
    );

    setMidias((atual) => [
      ...atual,
      {
        url: endereco,
        tipo,
        nome: nomeArquivo || (tipo === "video" ? "Vídeo externo" : "Imagem externa"),
        publicId: "",
      },
    ]);
    setLinkExterno("");
    setErroMidia(null);
  }

  function removerMidia(midia: MidiaExcursao) {
    // Uploads unsigned do Cloudinary não podem ser excluídos pelo navegador.
    // Removemos o item da excursão; o arquivo pode ser limpo no painel do
    // Cloudinary quando necessário.
    setMidias((atual) => atual.filter((item) => item !== midia));
  }

  async function copiarLinkCriada() {
    if (!criada || !urlPublica) {
      return;
    }

    try {
      await copiarTexto(urlPublica);
      setLinkCopiado(true);
      setErro(null);
    } catch {
      setErro(
        "Não foi possível copiar o link. Selecione o endereço acima e copie manualmente.",
      );
    }
  }

  async function compartilharCriada() {
    if (!criada || !urlPublica) {
      return;
    }

    const data = formatDateRange(
      criada.dataSaida,
      criada.dataRetorno,
      criada.horarioSaida,
      criada.horarioRetorno,
    );

    await compartilharLink({
      titulo: `${criada.titulo} — VamoJunto`,
      texto: `${data} · ${formatCurrency(criada.valorPassagem)} por pessoa`,
      url: urlPublica,
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (salvando || enviandoMidias) {
      if (enviandoMidias) {
        setErro("Aguarde o upload das fotos e vídeos terminar.");
      }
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
        // Sanitiza cada mídia (remove campos undefined) para o Firestore
        // aceitar o array `midias` sem erro e persistir a galeria.
        midias: midias.map(limparMidiaExcursao),
        observacoes: form.observacoes,
      };

      if (excursao) {
        await updateExcursao(excursao.id, input);
        onClose();
      } else {
        if (!organizador?.uid) {
          throw new Error("Faça login novamente para criar a excursão.");
        }
        await createExcursao(input, organizador.uid);
        // Mantém o modal aberto para divulgar o link público da nova excursão.
        setCriada({
          slug: input.slug,
          titulo: input.titulo,
          dataSaida: input.dataSaida,
          dataRetorno: input.dataRetorno,
          horarioSaida: input.horarioSaida,
          horarioRetorno: input.horarioRetorno,
          valorPassagem: input.valorPassagem,
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar a excursão.",
      );
      // Leva o alerta de erro para a frente do usuário, mesmo se ele estava
      // rolando a seção de mídias no fim do formulário.
      requestAnimationFrame(() => {
        document
          .querySelector('[role="alert"]')
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={
        criada ? "Excursão criada!" : editando ? "Editar excursão" : "Nova excursão"
      }
      description={
        criada
          ? "Divulgue o link público para os passageiros fazerem o pré-cadastro."
          : "Defina os dados comerciais, custos, fotos, vídeos, pontos de embarque e quartos."
      }
    >
      {criada ? (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 dark:border-emerald-400/25 dark:bg-emerald-400/10">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
              <Check className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                {criada.titulo} já está publicada
              </p>
              <p className="mt-0.5 text-xs leading-5 text-emerald-700/80 dark:text-emerald-300/80">
                {formatDateRange(
                  criada.dataSaida,
                  criada.dataRetorno,
                  criada.horarioSaida,
                  criada.horarioRetorno,
                )}{" "}
                · {formatCurrency(criada.valorPassagem)} por pessoa
              </p>
            </div>
          </div>

          {erro ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-300"
            >
              {erro}
            </p>
          ) : null}

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Link público da reserva
            </p>
            <p className="mt-1.5 break-all rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              {urlPublica}
            </p>
            <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Envie para os passageiros ou cole nos grupos. O cliente confere a
              galeria, as vagas e faz o pré-cadastro pelo próprio celular.
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={copiarLinkCriada}
              className={btnPrimary}
            >
              {linkCopiado ? (
                <Check className="size-4" />
              ) : (
                <Copy className="size-4" />
              )}
              {linkCopiado ? "Link copiado!" : "Copiar link"}
            </button>
            <button
              type="button"
              onClick={compartilharCriada}
              className={btnSecondary}
            >
              <Share2 className="size-4" />
              Compartilhar
            </button>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end dark:border-white/10">
            <button type="button" onClick={onClose} className={btnSecondary}>
              Concluir
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          onClick={(event) => {
            const target = event.target as HTMLElement;
            if (
              target.tagName === 'INPUT' ||
              target.tagName === 'TEXTAREA' ||
              target.tagName === 'SELECT' ||
              target.isContentEditable
            ) {
              event.stopPropagation();
            }
          }}
          className="space-y-7"
          noValidate
        >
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

        {pontosEmbarquePadrao.length > 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <MapPin className="size-4" />
                Pontos salvos da agência
              </h3>
              <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
                Clique em um ponto para aplicá-lo rapidamente a esta excursão.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {pontosEmbarquePadrao.map((ponto) => (
                <button
                  key={ponto.id}
                  type="button"
                  onClick={() => void aplicarPontoPadrao(ponto)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                    ponto.horarioPadrao
                      ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-white/10"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300 dark:hover:bg-emerald-200"
                  }`}
                >
                  <span className="font-semibold">{ponto.nome}</span>
                  {ponto.referencia ? (
                    <span
                      className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      — {ponto.referencia}
                    </span>
                  ) : null}
                  {ponto.horarioPadrao ? (
                    <span className="text-[11px] font-medium">
                      {ponto.horarioPadrao}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </section>
        ) : null}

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

        <section>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <ImagePlus className="size-4 text-orange-600" />
                Fotos e vídeos
              </h3>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Aparecem na galeria da página pública da excursão.
              </p>
            </div>
            <button
              type="button"
              onClick={() => inputMidiaRef.current?.click()}
              disabled={enviandoMidias}
              className={btnSecondary}
            >
              {enviandoMidias ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              {enviandoMidias ? "Enviando…" : "Selecionar mídia"}
            </button>
            <input
              ref={inputMidiaRef}
              type="file"
              accept={ACCEPT_MIDIA}
              multiple
              className="sr-only"
              onChange={selecionarMidias}
            />
          </div>

          <p className="mt-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
            JPG, JPEG, JFIF, PNG ou WEBP até {formatarBytes(LIMITE_FOTO_BYTES)}{" "}
            · MP4 ou WEBM até {formatarBytes(LIMITE_VIDEO_BYTES)}. Os arquivos
            são enviados direto ao Cloudinary; você pode selecionar vários de
            uma vez.
          </p>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                type="url"
                value={linkExterno}
                onChange={(event) => setLinkExterno(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    adicionarLinkExterno();
                  }
                }}
                className={`${inputClass} pl-9`}
                placeholder="https://... link direto de imagem ou vídeo"
                aria-label="Link externo de imagem ou vídeo"
              />
            </div>
            <button
              type="button"
              onClick={adicionarLinkExterno}
              disabled={!linkExterno.trim()}
              className={btnSecondary}
            >
              <Plus className="size-4" />
              Adicionar link
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
            Opcional: use um link direto de imagem (.jpg, .jpeg, .jfif, .png,
            .webp) ou vídeo (.mp4, .webm) já hospedado em outro serviço.
          </p>

          {erroMidia ? (
            <p
              role="alert"
              className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-300"
            >
              {erroMidia}
            </p>
          ) : null}

          {midias.length === 0 && uploads.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500 dark:border-white/15 dark:text-slate-400">
              Nenhuma mídia enviada. Adicione fotos do destino, do ônibus ou
              vídeos para divulgar a excursão.
            </p>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {midias.length > 0 ? (
                midias.map((midia, index) => (
                  <figure
                    key={`${midia.publicId || midia.url}-${index}`}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <div className="aspect-video bg-slate-950 relative hover:opacity-90 transition group">
                      {midia.tipo === "imagem" ? (
                        <>
                          <img
                            src={midia.url}
                            alt={midia.nome}
                            loading="lazy"
                            className="size-full object-cover"
                            onClick={(event) => {
                              event.stopPropagation();
                            }}
                          />
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              const target = event.target as HTMLElement;
                              // Não abrir Lightbox se o alvo for um elemento de formulário
                              if (
                                target.tagName === 'INPUT' ||
                                target.tagName === 'TEXTAREA' ||
                                target.tagName === 'SELECT' ||
                                target.isContentEditable
                              ) {
                                return;
                              }
                              const urlsImagens = midias
                                .filter((m) => m.tipo === "imagem")
                                .map((m) => m.url);
                              setIndiceLightbox(urlsImagens.indexOf(midia.url));
                              setLightboxAberto(true);
                            }}
                            className="absolute inset-0 z-10 w-full h-full bg-black/20 hover:bg-black/40 transition opacity-0 group-hover:opacity-100"
                            aria-label={`Ampliar ${midia.nome}`}
                          >
                            <span className="absolute inset-0 flex items-center justify-center">
                              <ZoomIn className="size-5 text-white" />
                            </span>
                          </button>
                        </>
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
                    <figcaption className="flex items-center justify-between gap-2 px-2.5 py-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {midia.tipo === "imagem" ? (
                          <ImagePlus className="size-3.5 shrink-0 text-sky-500" />
                        ) : (
                          <Video className="size-3.5 shrink-0 text-violet-500" />
                        )}
                        <span className="truncate">{midia.nome}</span>
                      </span>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          removerMidia(midia);
                        }}
                        className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-400/10"
                        aria-label={`Excluir ${midia.nome}`}
                      >
                        <Trash className="size-3.5" />
                      </button>
                    </figcaption>
                  </figure>
                ))
              ) : null}
              {uploads.length > 0 ? (
                uploads.map((upload) => (
                  <div
                    key={upload.id}
                    className="rounded-xl border border-dashed border-orange-300 bg-orange-50/50 p-3 dark:border-orange-400/30 dark:bg-orange-400/5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                        {upload.nome}
                      </span>
                      <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                        {upload.progresso}%
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-orange-100 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-orange-500 transition-[width] duration-300"
                        style={{ width: `${upload.progresso}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Enviando para o Cloudinary…
                    </p>
                  </div>
                ))
              ) : null}
            </div>
          )}

          {lightboxAberto ? (
            <Lightbox
              imagens={midias
                .filter((m) => m.tipo === "imagem")
                .map((m) => m.url)}
              indiceInicial={indiceLightbox}
              onClose={() => setLightboxAberto(false)}
            />
          ) : null}
        </section>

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
          <button
            type="submit"
            disabled={salvando || enviandoMidias}
            className={btnPrimary}
          >
            {salvando ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {enviandoMidias
              ? "Aguardando upload…"
              : editando
                ? "Salvar alterações"
                : "Criar excursão"}
          </button>
        </div>
      </form>
      )}
    </Modal>
  );
}
