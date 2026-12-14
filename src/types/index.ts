import type { Timestamp } from "firebase/firestore";

/* -------------------------------------------------------------------------- */
/*                                  Enums                                     */
/* -------------------------------------------------------------------------- */

export const TIPOS_VIAGEM = ["bate_volta", "pernoite"] as const;
export type TipoViagem = (typeof TIPOS_VIAGEM)[number];

export const TIPOS_PASSAGEIRO = ["pagante", "colo"] as const;
export type TipoPassageiro = (typeof TIPOS_PASSAGEIRO)[number];

export const PERIODOS_CHECKIN = ["ida", "volta"] as const;
export type PeriodoCheckin = (typeof PERIODOS_CHECKIN)[number];

export const FORMAS_PAGAMENTO = ["pix", "dinheiro", "cartao"] as const;
export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number];

export const STATUS_EXCURSAO = ["aberta", "lotada", "concluida"] as const;
export type StatusExcursao = (typeof STATUS_EXCURSAO)[number];

export const STATUS_PAGAMENTO = [
  "pendente",
  "sinal_pago",
  "quitado",
] as const;
export type StatusPagamento = (typeof STATUS_PAGAMENTO)[number];

export const STATUS_RESERVA = ["ativa", "cancelada"] as const;
export type StatusReserva = (typeof STATUS_RESERVA)[number];

export const TIPOS_CHAVE_PIX = [
  "cpf",
  "cnpj",
  "email",
  "telefone",
  "aleatoria",
] as const;
export type TipoChavePix = (typeof TIPOS_CHAVE_PIX)[number];

export const TIPO_VIAGEM_LABEL: Record<TipoViagem, string> = {
  bate_volta: "Bate e volta",
  pernoite: "Pernoite",
};

export const TIPO_PASSAGEIRO_LABEL: Record<TipoPassageiro, string> = {
  pagante: "Pagante",
  colo: "Colo",
};

export const FORMA_PAGAMENTO_LABEL: Record<FormaPagamento, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  cartao: "Cartão",
};

export const STATUS_EXCURSAO_LABEL: Record<StatusExcursao, string> = {
  aberta: "Aberta",
  lotada: "Lotada",
  concluida: "Concluída",
};

export const STATUS_PAGAMENTO_LABEL: Record<StatusPagamento, string> = {
  pendente: "Pendente",
  sinal_pago: "Sinal pago",
  quitado: "Quitado",
};

export const STATUS_RESERVA_LABEL: Record<StatusReserva, string> = {
  ativa: "Ativa",
  cancelada: "Cancelada",
};

export const TIPO_CHAVE_PIX_LABEL: Record<TipoChavePix, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  telefone: "Telefone",
  aleatoria: "Chave aleatória",
};

/* -------------------------------------------------------------------------- */
/*                                Estruturas                                  */
/* -------------------------------------------------------------------------- */

/**
 * Formas e condições de pagamento configuradas pelo organizador. Exibidas na
 * página pública de reserva e na passagem digital. Campos opcionais só são
 * gravados quando preenchidos (nunca `undefined` no Firestore).
 */
export interface ConfigPagamento {
  pixAtivo: boolean;
  pixTipoChave?: TipoChavePix;
  pixChave?: string;
  pixTitular?: string;
  pixBanco?: string;
  linkPagamentoAtivo: boolean;
  linkPagamentoUrl?: string;
  linkPagamentoDescricao?: string;
  dinheiroEmbarqueAtivo: boolean;
  /** Ex.: "Entrada de 30% para garantir a vaga e restante até 5 dias antes da viagem". */
  condicoesTexto?: string;
  /** WhatsApp (com DDD) que recebe os comprovantes de pagamento. */
  whatsappComprovante?: string;
}

/**
 * Perfil do organizador (multi-tenant). Um documento em `organizadores/{uid}`
 * por conta Google; é criado automaticamente no primeiro login.
 */
export interface Organizacao {
  uid: string;
  nome: string;
  email: string;
  fotoUrl: string;
  /** Nome exibido da agência (editável pelo organizador). */
  nomeAgencia: string;
  /** Slug público único usado em /pacotes/[organizadorSlug]. */
  slug: string;
  /** Formas/condições de pagamento exibidas nas páginas públicas. */
  configPagamento?: ConfigPagamento;
  /** Pontos de embarque padrão do organizador, reutilizáveis ao criar/editar excursões. */
  pontosEmbarquePadrao?: PontoEmbarqueSalvo[];
  criadoEm: Timestamp | null;
  atualizadoEm: Timestamp | null;
}

/** Ponto de embarque salvo pelo organizador, para reuso em múltiplas excursões. */
export interface PontoEmbarqueSalvo {
  id: string;
  nome: string;
  /** Referência/localização opcional (ex.: "Em frente à rodoviária"). */
  referencia?: string;
  /** Horário padrão sugerido (HH:mm), preenchido ao aplicar o ponto em uma excursão. */
  horarioPadrao?: string;
}

/** Ponto de embarque configurado dentro de uma excursão. */
export interface PontoEmbarque {
  id: string;
  nome: string;
  /** Horário no formato HH:mm. */
  horario: string;
  ordem: number;
}

/** Quarto disponível em uma excursão de pernoite. */
export interface Quarto {
  id: string;
  nome: string;
  capacidade: number;
}

export const TIPOS_MIDIA = ["imagem", "video"] as const;
export type TipoMidia = (typeof TIPOS_MIDIA)[number];

/**
 * Foto/vídeo vinculado à excursão. Mídias novas vêm do Cloudinary; links
 * externos também são aceitos. Documentos antigos gravados como `foto` são
 * normalizados para `imagem` na leitura do Firestore.
 */
export interface MidiaExcursao {
  /** URL pública (Cloudinary `secure_url` ou link externo). */
  url: string;
  tipo: TipoMidia;
  /** Nome original do arquivo, exibido na pré-visualização. */
  nome: string;
  /** Identificador no Cloudinary (`public_id`); vazio para links externos. */
  publicId?: string;
  /** Largura em pixels, quando informada pelo provedor. */
  largura?: number;
  /** Altura em pixels, quando informada pelo provedor. */
  altura?: number;
  /** Duração em segundos, para vídeos. */
  duracao?: number;
  /** Tamanho do arquivo em bytes. */
  bytes?: number;
}

export interface CustosExcursao {
  frete: number;
  guia: number;
  hospedagem: number;
  /**
   * Orçamento variável **total** da excursão (não por passageiro). O nome foi
   * mantido por compatibilidade com documentos antigos; o custo unitário é
   * obtido dividindo este valor pela quantidade de vagas pagantes.
   */
  taxasVariaveisPorPassageiro: number;
  extras: number;
}

export interface Excursao {
  id: string;
  /** UID do organizador (dono) deste registro — isolamento multi-tenant. */
  organizadorId: string;
  titulo: string;
  destino: string;
  slug: string;
  tipoViagem: TipoViagem;
  /** Data no formato YYYY-MM-DD. */
  dataSaida: string;
  /**
   * Data no formato YYYY-MM-DD. Pode ser nula em documentos antigos; no
   * cadastro de bate e volta, assume a mesma data de saída.
   */
  dataRetorno: string | null;
  /** Horário de saída no formato HH:mm. Opcional para dados antigos. */
  horarioSaida?: string;
  /** Horário de retorno no formato HH:mm. Opcional para dados antigos. */
  horarioRetorno?: string;
  vagasPagantes: number;
  valorPassagem: number;
  /** Idade máxima para ser considerado passageiro de colo. */
  idadeLimiteColo: number;
  status: StatusExcursao;
  custos: CustosExcursao;
  /**
   * Quantidade mínima de passageiros pagantes para cobrir os custos fixos,
   * calculada no cadastro/edição. `null` quando o valor do pacote não cobre
   * o custo variável unitário. Opcional para documentos antigos.
   */
  minimoPacotes?: number | null;
  pontosEmbarque: PontoEmbarque[];
  /** Vazio em excursões de bate e volta. */
  quartos: Quarto[];
  /** Fotos e vídeos da galeria pública (Cloudinary ou links externos). */
  midias: MidiaExcursao[];
  observacoes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Passageiro {
  id: string;
  /** UID do organizador dono deste passageiro. */
  organizadorId: string;
  excursaoId: string;
  nome: string;
  cpf: string;
  rg: string;
  /** Data no formato YYYY-MM-DD. */
  dataNascimento: string | null;
  telefone: string;
  contatoEmergencia: string;
  tipoPassageiro: TipoPassageiro;
  pontoEmbarqueId: string | null;
  quartoId: string | null;
  /** Número da poltrona. Nulo para passageiros de colo. */
  poltrona: number | null;
  observacoes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/**
 * Cópia dos dados do passageiro/excursão no momento da reserva. Mantém o
 * painel e o check-in funcionando mesmo se o cadastro original for alterado.
 */
export interface ReservaSnapshot {
  passageiroNome: string;
  passageiroCpf: string;
  passageiroRg: string;
  passageiroDataNascimento: string | null;
  passageiroTelefone: string;
  passageiroContatoEmergencia: string;
  tipoPassageiro: TipoPassageiro;
  pontoEmbarqueId: string | null;
  pontoEmbarqueNome: string;
  pontoEmbarqueHorario: string;
  excursaoId: string;
  excursaoTitulo: string;
  excursaoSlug: string;
  dataSaida: string;
  dataRetorno: string | null;
}

export interface Reserva {
  id: string;
  /** UID do organizador dono desta reserva. */
  organizadorId: string;
  excursaoId: string;
  passageiroId: string;
  statusPagamento: StatusPagamento;
  valorBrutoAcordado: number;
  /** Taxa da operadora de cartão, descontada da receita líquida. */
  taxaCartao: number;
  valorPago: number;
  formaPagamento: FormaPagamento;
  parcelas: number;
  observacoes: string;
  /** Embarque confirmado na ida. */
  checkinIda: boolean;
  /** Embarque confirmado na volta. */
  checkinVolta: boolean;
  /**
   * Status da reserva. Ausente em documentos antigos, que são tratados como
   * "ativa" na leitura.
   */
  status?: StatusReserva;
  /** Horário da última validação de embarque por QR Code (`embarcouEm`). */
  embarcouEm?: Timestamp | null;
  /** Opcional para manter compatibilidade com reservas antigas. */
  snapshot?: ReservaSnapshot | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/* -------------------------------------------------------------------------- */
/*                              Inputs de escrita                             */
/* -------------------------------------------------------------------------- */

// `organizadorId` não entra nos inputs: é sempre carimbado no serviço com o
// UID do usuário autenticado, evitando que um cliente forje outro tenant.
export type ExcursaoInput = Omit<
  Excursao,
  "id" | "createdAt" | "updatedAt" | "organizadorId"
>;
export type PassageiroInput = Omit<
  Passageiro,
  "id" | "createdAt" | "updatedAt" | "organizadorId"
>;
export type ReservaInput = Omit<
  Reserva,
  "id" | "createdAt" | "updatedAt" | "organizadorId"
>;

/* -------------------------------------------------------------------------- */
/*                                 Agregados                                  */
/* -------------------------------------------------------------------------- */

export interface ResumoFinanceiro {
  totalPassageiros: number;
  totalPagantes: number;
  totalColo: number;
  /** Apenas pagantes ocupam vaga. */
  vagasOcupadas: number;
  vagasPagantes: number;
  vagasRestantes: number;
  valorBrutoAcordado: number;
  totalTaxasCartao: number;
  valorPago: number;
  /** valorPago - totalTaxasCartao. */
  receitaLiquida: number;
  /** valorBrutoAcordado - valorPago. */
  saldoDevedor: number;
  custosFixos: number;
  custosVariaveisTotais: number;
  /** Passageiros pagantes necessários para cobrir os custos fixos. */
  pontoEquilibrio: number | null;
  /** Receita projetada - taxas - custos fixos - custos variáveis. */
  lucroLiquidoProjetado: number;
}

export interface ExcursaoCompleta {
  excursao: Excursao;
  passageiros: Passageiro[];
  reservas: Reserva[];
  resumo: ResumoFinanceiro;
}

export interface ResultadoSeed {
  excursaoId: string;
  titulo: string;
  tipoViagem: TipoViagem;
  passageiros: number;
  reservas: number;
  resumo: ResumoFinanceiro;
}
