import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";

import { getDb } from "@/lib/firebase";
import { calcularProjecaoPacotes } from "@/lib/financeiro";
import { novoId } from "@/lib/admin";
import {
  normalizarTipoChavePix,
  sanitizarConfigPagamento,
} from "@/lib/pagamento";
import {
  type ConfigPagamento,
  type CustosExcursao,
  type Excursao,
  type ExcursaoCompleta,
  type ExcursaoInput,
  type MidiaExcursao,
  type Organizacao,
  type Passageiro,
  type PassageiroInput,
  type PontoEmbarque,
  type PontoEmbarqueSalvo,
  type Quarto,
  type Reserva,
  type ReservaInput,
  type ReservaSnapshot,
  type ResultadoSeed,
  type ResumoFinanceiro,
  type StatusExcursao,
  type StatusPagamento,
  type PeriodoCheckin,
  type TipoPassageiro,
  type TipoViagem,
} from "@/types";

export const COLLECTIONS = {
  organizadores: "organizadores",
  excursoes: "excursoes",
  passageiros: "passageiros",
  reservas: "reservas",
} as const;

/* -------------------------------------------------------------------------- */
/*                      Resiliência de rede (mobile/túnel)                    */
/* -------------------------------------------------------------------------- */

/**
 * Tempo máximo que as telas esperam pela primeira resposta do Firestore.
 * Em 4G, túneis externos e proxies o stream do Firestore pode demorar ou
 * ficar preso; depois disso a interface precisa sair do "carregando".
 */
export const TIMEOUT_CONSULTA_MS = 6000;

/** Extrai a mensagem real de erro, com um fallback legível. */
export function mensagemErroConsulta(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }

  return "Não foi possível consultar o Firestore. Verifique sua conexão e tente novamente.";
}

/** Mensagem usada quando o Firestore não responde dentro do tempo limite. */
export function mensagemTimeoutConsulta(): string {
  return `O banco de dados não respondeu em ${
    TIMEOUT_CONSULTA_MS / 1000
  } segundos. Verifique sua conexão móvel e tente novamente.`;
}

/* -------------------------------------------------------------------------- */
/*                              Normalização                                  */
/* -------------------------------------------------------------------------- */

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function nullableStr(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value
    : null;
}

function nullableNum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = num(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeStatus(value: string): StatusExcursao {
  if (value === "lotada" || value === "concluida") {
    return value;
  }
  if (value === "realizada" || value === "cancelada") {
    return "concluida";
  }
  return "aberta";
}

function normalizeCustos(value: unknown): CustosExcursao {
  const raw =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};

  return {
    frete: num(raw.frete),
    guia: num(raw.guia),
    hospedagem: num(raw.hospedagem),
    taxasVariaveisPorPassageiro: num(raw.taxasVariaveisPorPassageiro),
    extras: num(raw.extras),
  };
}

function normalizePontos(value: unknown): PontoEmbarque[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item, index): PontoEmbarque => {
      const raw =
        item && typeof item === "object"
          ? (item as Record<string, unknown>)
          : {};

      return {
        id: str(raw.id) || `ponto-${index + 1}`,
        nome: str(raw.nome),
        horario: str(raw.horario),
        ordem: num(raw.ordem, index + 1),
      };
    })
    .sort((a, b) => a.ordem - b.ordem);
}

function normalizeQuartos(value: unknown): Quarto[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item, index): Quarto => {
    const raw =
      item && typeof item === "object"
        ? (item as Record<string, unknown>)
        : {};

    return {
      id: str(raw.id) || `quarto-${index + 1}`,
      nome: str(raw.nome) || `Quarto ${index + 1}`,
      capacidade: Math.max(1, num(raw.capacidade, 1)),
    };
  });
}

function normalizeMidias(value: unknown): MidiaExcursao[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const midias: MidiaExcursao[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const raw = item as Record<string, unknown>;
    const url = str(raw.url).trim();
    // `foto` é o valor gravado por versões antigas (Firebase Storage).
    const tipo =
      raw.tipo === "video"
        ? "video"
        : raw.tipo === "foto" || raw.tipo === "imagem"
          ? "imagem"
          : null;

    // Documentos antigos podem ter entradas incompletas; ignoramos em vez de
    // renderizar mídia quebrada na galeria pública.
    if (!url || !tipo) {
      continue;
    }

    // Monta sem chaves undefined: o Firestore rejeita `undefined` na escrita,
    // e campos ausentes não devem virar `undefined` no estado do cliente.
    const midia: MidiaExcursao = {
      url,
      tipo,
      nome: str(raw.nome) || (tipo === "video" ? "Vídeo" : "Imagem"),
      // Mídias do Storage antigo guardavam o caminho em `path`.
      publicId: str(raw.publicId) || str(raw.path) || "",
    };

    const largura = num(raw.largura, 0);
    const altura = num(raw.altura, 0);
    const duracao = num(raw.duracao, 0);
    const bytes = num(raw.bytes, 0);

    if (largura > 0) midia.largura = largura;
    if (altura > 0) midia.altura = altura;
    if (duracao > 0) midia.duracao = duracao;
    if (bytes > 0) midia.bytes = bytes;

    midias.push(midia);
  }

  return midias;
}

function toExcursao(snapshot: {
  id: string;
  data: () => DocumentData;
}): Excursao {
  const raw = snapshot.data();

  const titulo = str(raw.titulo) || str(raw.nome) || "Excursão sem título";
  const dataRetornoRaw = raw.dataRetorno ?? raw.dataVolta;
  const statusRaw = str(raw.status);
  const vagasPagantes = Math.max(0, num(raw.vagasPagantes, 0));
  const valorPassagem = num(
    raw.valorPassagem,
    num(raw.valorPadraoPagante, 0),
  );
  const custos = normalizeCustos(raw.custos);
  // Recalcula sempre a partir dos campos atuais. Valores gravados por versões
  // anteriores usavam outra fórmula (taxa variável tratada como unitária) e
  // ficariam defasados; o campo salvo serve apenas como snapshot para relatórios.
  const minimoPacotes = calcularProjecaoPacotes({
    valorPacote: valorPassagem,
    vagasPagantes,
    custos,
  }).minimoPacotes;

  return {
    id: snapshot.id,
    organizadorId: str(raw.organizadorId),
    titulo,
    destino: str(raw.destino),
    slug: str(raw.slug) || slugify(titulo) || snapshot.id,
    tipoViagem: raw.tipoViagem === "bate_volta" ? "bate_volta" : "pernoite",
    dataSaida: str(raw.dataSaida) || str(raw.dataIda),
    dataRetorno:
      typeof dataRetornoRaw === "string" && dataRetornoRaw.length > 0
        ? dataRetornoRaw
        : null,
    horarioSaida: str(raw.horarioSaida) || undefined,
    horarioRetorno: str(raw.horarioRetorno) || undefined,
    vagasPagantes,
    valorPassagem,
    idadeLimiteColo: Math.max(0, num(raw.idadeLimiteColo, 5)),
    status: normalizeStatus(statusRaw),
    custos,
    minimoPacotes,
    pontosEmbarque: normalizePontos(raw.pontosEmbarque),
    quartos: normalizeQuartos(raw.quartos),
    midias: normalizeMidias(raw.midias),
    observacoes: str(raw.observacoes),
    createdAt: (raw.createdAt as Timestamp | null | undefined) ?? null,
    updatedAt: (raw.updatedAt as Timestamp | null | undefined) ?? null,
  };
}

function toPassageiro(snapshot: {
  id: string;
  data: () => DocumentData;
}): Passageiro {
  const raw = snapshot.data();

  return {
    id: snapshot.id,
    organizadorId: str(raw.organizadorId),
    excursaoId: str(raw.excursaoId),
    nome: str(raw.nome),
    cpf: str(raw.cpf) || str(raw.documento),
    rg: str(raw.rg),
    dataNascimento: nullableStr(raw.dataNascimento),
    telefone: str(raw.telefone),
    contatoEmergencia: str(raw.contatoEmergencia),
    tipoPassageiro: raw.tipoPassageiro === "colo" ? "colo" : "pagante",
    pontoEmbarqueId: nullableStr(raw.pontoEmbarqueId),
    quartoId: nullableStr(raw.quartoId),
    poltrona: nullableNum(raw.poltrona),
    observacoes: str(raw.observacoes),
    createdAt: (raw.createdAt as Timestamp | null | undefined) ?? null,
    updatedAt: (raw.updatedAt as Timestamp | null | undefined) ?? null,
  };
}

function normalizeSnapshot(value: unknown): ReservaSnapshot | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const raw = value as Record<string, unknown>;

  return {
    passageiroNome: str(raw.passageiroNome),
    passageiroCpf: str(raw.passageiroCpf),
    passageiroRg: str(raw.passageiroRg),
    passageiroDataNascimento: nullableStr(raw.passageiroDataNascimento),
    passageiroTelefone: str(raw.passageiroTelefone),
    passageiroContatoEmergencia: str(raw.passageiroContatoEmergencia),
    tipoPassageiro: raw.tipoPassageiro === "colo" ? "colo" : "pagante",
    pontoEmbarqueId: nullableStr(raw.pontoEmbarqueId),
    pontoEmbarqueNome: str(raw.pontoEmbarqueNome),
    pontoEmbarqueHorario: str(raw.pontoEmbarqueHorario),
    excursaoId: str(raw.excursaoId),
    excursaoTitulo: str(raw.excursaoTitulo),
    excursaoSlug: str(raw.excursaoSlug),
    dataSaida: str(raw.dataSaida),
    dataRetorno: nullableStr(raw.dataRetorno),
  };
}

function toReserva(snapshot: {
  id: string;
  data: () => DocumentData;
}): Reserva {
  const raw = snapshot.data();

  const bruto = num(raw.valorBrutoAcordado);
  const pago = num(raw.valorPago);
  const taxa = num(raw.taxaCartao);
  const statusRaw = str(raw.statusPagamento);

  const statusPagamento: StatusPagamento =
    statusRaw === "pendente" ||
    statusRaw === "sinal_pago" ||
    statusRaw === "quitado"
      ? statusRaw
      : bruto <= 0
        ? "quitado"
        : pago >= bruto
          ? "quitado"
          : pago > 0
            ? "sinal_pago"
            : "pendente";

  const formaPagamento =
    raw.formaPagamento === "dinheiro" || raw.formaPagamento === "cartao"
      ? raw.formaPagamento
      : "pix";

  return {
    id: snapshot.id,
    organizadorId: str(raw.organizadorId),
    excursaoId: str(raw.excursaoId),
    passageiroId: str(raw.passageiroId),
    statusPagamento,
    valorBrutoAcordado: bruto,
    taxaCartao: taxa,
    valorPago: pago,
    formaPagamento,
    parcelas: Math.max(1, num(raw.parcelas, 1)),
    observacoes: str(raw.observacoes),
    checkinIda: raw.checkinIda === true,
    checkinVolta: raw.checkinVolta === true,
    // Documentos antigos não têm `status`: são tratados como "ativa".
    status: raw.status === "cancelada" ? "cancelada" : "ativa",
    embarcouEm: (raw.embarcouEm as Timestamp | null | undefined) ?? null,
    snapshot: normalizeSnapshot(raw.snapshot),
    createdAt: (raw.createdAt as Timestamp | null | undefined) ?? null,
    updatedAt: (raw.updatedAt as Timestamp | null | undefined) ?? null,
  };
}

function timestampMillis(value: Timestamp | null | undefined): number {
  return typeof value?.toMillis === "function" ? value.toMillis() : 0;
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

async function deleteDocuments(
  db: Firestore,
  references: DocumentReference[],
): Promise<void> {
  // O limite de operações de um WriteBatch é 500.
  const CHUNK_SIZE = 400;

  for (let index = 0; index < references.length; index += CHUNK_SIZE) {
    const batch = writeBatch(db);
    references
      .slice(index, index + CHUNK_SIZE)
      .forEach((reference) => batch.delete(reference));
    await batch.commit();
  }
}

/**
 * Isolamento estrito multi-tenant: quando `organizadorId` é informado como
 * string (mesmo vazia), ele é tratado como filtro obrigatório — uma string
 * vazia nunca casa com nenhum registro (bloqueia documentos órfãos sem dono).
 * `undefined`/`null` significam "sem filtro de tenant" (leitura pública).
 */
function tenantInformado(
  organizadorId?: string | null,
): organizadorId is string {
  return organizadorId !== undefined && organizadorId !== null;
}

/** True quando o filtro de tenant é válido (informado e não vazio). */
function tenantValido(organizadorId?: string | null): boolean {
  return !tenantInformado(organizadorId) || organizadorId.length > 0;
}

async function getPassageirosSnapshots(
  excursaoId: string | null,
  organizadorId?: string | null,
) {
  const collectionRef = collection(getDb(), COLLECTIONS.passageiros);
  const filtros: ReturnType<typeof where>[] = [];
  if (excursaoId) {
    filtros.push(where("excursaoId", "==", excursaoId));
  }
  // Chamadores internos só repassam tenant já validado; a trava pública
  // (string vazia => lista vazia) fica em listPassageiros/deleteExcursaoCompleta.
  if (organizadorId) {
    filtros.push(where("organizadorId", "==", organizadorId));
  }

  return getDocs(
    filtros.length > 0 ? query(collectionRef, ...filtros) : collectionRef,
  );
}

async function getReservasSnapshots(
  excursaoId: string | null,
  organizadorId?: string | null,
) {
  const collectionRef = collection(getDb(), COLLECTIONS.reservas);
  const filtros: ReturnType<typeof where>[] = [];
  if (excursaoId) {
    filtros.push(where("excursaoId", "==", excursaoId));
  }
  if (organizadorId) {
    filtros.push(where("organizadorId", "==", organizadorId));
  }

  return getDocs(
    filtros.length > 0 ? query(collectionRef, ...filtros) : collectionRef,
  );
}

/* -------------------------------------------------------------------------- */
/*                               Organizadores                                 */
/* -------------------------------------------------------------------------- */

/**
 * Normaliza `configPagamento` lido do Firestore. Documentos antigos não têm o
 * campo (retorna `undefined`); campos opcionais só entram no objeto quando
 * preenchidos, sem chaves `undefined`.
 */
function normalizeConfigPagamento(
  value: unknown,
): ConfigPagamento | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const raw = value as Record<string, unknown>;
  const config: ConfigPagamento = {
    pixAtivo: raw.pixAtivo === true,
    linkPagamentoAtivo: raw.linkPagamentoAtivo === true,
    dinheiroEmbarqueAtivo: raw.dinheiroEmbarqueAtivo === true,
  };

  const pixTipoChave = normalizarTipoChavePix(raw.pixTipoChave);
  if (pixTipoChave) {
    config.pixTipoChave = pixTipoChave;
  }

  if (str(raw.pixChave).trim()) config.pixChave = str(raw.pixChave).trim();
  if (str(raw.pixTitular).trim()) config.pixTitular = str(raw.pixTitular).trim();
  if (str(raw.pixBanco).trim()) config.pixBanco = str(raw.pixBanco).trim();
  if (str(raw.linkPagamentoUrl).trim()) {
    config.linkPagamentoUrl = str(raw.linkPagamentoUrl).trim();
  }
  if (str(raw.linkPagamentoDescricao).trim()) {
    config.linkPagamentoDescricao = str(raw.linkPagamentoDescricao).trim();
  }
  if (str(raw.condicoesTexto).trim()) {
    config.condicoesTexto = str(raw.condicoesTexto).trim();
  }
  if (str(raw.whatsappComprovante).trim()) {
    config.whatsappComprovante = str(raw.whatsappComprovante).trim();
  }

  return config;
}

/**
 * Normaliza `pontosEmbarquePadrao` lido do Firestore. Retorna `undefined` se
 * o campo não existir ou não for um array. Cada ponto válido mantém `id`,
 * `nome` e os campos opcionais `referencia` e `horarioPadrao`.
 */
function normalizePontosEmbarquePadrao(
  value: unknown,
): PontoEmbarqueSalvo[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const pontos: PontoEmbarqueSalvo[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const raw = item as Record<string, unknown>;
    const nome = str(raw.nome).trim();
    if (!nome) {
      continue;
    }

    const ponto: PontoEmbarqueSalvo = {
      id: str(raw.id) || novoId("ponto-padrao"),
      nome,
    };

    const referencia = str(raw.referencia).trim();
    if (referencia) {
      ponto.referencia = referencia;
    }

    const horarioPadrao = str(raw.horarioPadrao).trim();
    if (horarioPadrao) {
      ponto.horarioPadrao = horarioPadrao;
    }

    pontos.push(ponto);
  }

  return pontos;
}

function toOrganizador(snapshot: {
  id: string;
  data: () => DocumentData;
}): Organizacao {
  const raw = snapshot.data();
  const configPagamento = normalizeConfigPagamento(raw.configPagamento);
  const pontosEmbarquePadrao = normalizePontosEmbarquePadrao(
    raw.pontosEmbarquePadrao,
  );

  return {
    uid: snapshot.id,
    nome: str(raw.nome),
    email: str(raw.email),
    fotoUrl: str(raw.fotoUrl),
    nomeAgencia: str(raw.nomeAgencia) || str(raw.nome) || "Minha Agência",
    slug: str(raw.slug) || snapshot.id,
    ...(configPagamento ? { configPagamento } : {}),
    ...(pontosEmbarquePadrao ? { pontosEmbarquePadrao } : {}),
    criadoEm: (raw.criadoEm as Timestamp | null | undefined) ?? null,
    atualizadoEm: (raw.atualizadoEm as Timestamp | null | undefined) ?? null,
  };
}

/**
 * Garante o perfil do organizador no primeiro login: se `organizadores/{uid}`
 * não existir, cria automaticamente com nome/foto do Google, nomeAgencia
 * inicial e slug público único (nome + sufixo curto do uid).
 */
export async function garantirOrganizador(dados: {
  uid: string;
  nome: string;
  email: string;
  fotoUrl: string;
}): Promise<Organizacao> {
  const db = getDb();
  const reference = doc(db, COLLECTIONS.organizadores, dados.uid);
  const snapshot = await getDoc(reference);

  if (snapshot.exists()) {
    return toOrganizador(snapshot);
  }

  const base =
    slugify(dados.nome || dados.email || "organizador") || "organizador";
  let slug = `${base}-${dados.uid.slice(0, 6).toLowerCase()}`;

  // Garante unicidade do slug público entre todos os organizadores.
  for (let tentativa = 0; tentativa < 5; tentativa += 1) {
    const existente = await getDocs(
      query(
        collection(db, COLLECTIONS.organizadores),
        where("slug", "==", slug),
        limit(1),
      ),
    );
    if (existente.empty) {
      break;
    }
    slug = `${base}-${dados.uid
      .slice(0, 4)
      .toLowerCase()}${Math.random().toString(36).slice(2, 5)}`;
  }

  await setDoc(reference, {
    uid: dados.uid,
    nome: dados.nome,
    email: dados.email,
    fotoUrl: dados.fotoUrl,
    nomeAgencia: dados.nome || "Minha Agência",
    slug,
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  });

  const criado = await getDoc(reference);
  if (!criado.exists()) {
    throw new Error("Não foi possível criar o perfil do organizador.");
  }
  return toOrganizador(criado);
}

export async function getOrganizadorById(
  uid: string,
): Promise<Organizacao | null> {
  const snapshot = await getDoc(
    doc(getDb(), COLLECTIONS.organizadores, uid),
  );
  return snapshot.exists() ? toOrganizador(snapshot) : null;
}

/** Busca pública do organizador pelo slug usado em /pacotes/[slug]. */
export async function getOrganizadorBySlug(
  slug: string,
): Promise<Organizacao | null> {
  const normalizado = slug.trim().toLowerCase();
  if (!normalizado) {
    return null;
  }

  const snapshot = await getDocs(
    query(
      collection(getDb(), COLLECTIONS.organizadores),
      where("slug", "==", normalizado),
      limit(1),
    ),
  );

  return snapshot.empty ? null : toOrganizador(snapshot.docs[0]);
}

/** Lista pública dos organizadores (nome da agência no catálogo geral). */
export async function listOrganizadores(): Promise<Organizacao[]> {
  const snapshot = await getDocs(
    collection(getDb(), COLLECTIONS.organizadores),
  );
  return snapshot.docs.map(toOrganizador);
}

export function subscribeOrganizador(
  uid: string,
  onData: (organizador: Organizacao | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(getDb(), COLLECTIONS.organizadores, uid),
    (snapshot) => onData(snapshot.exists() ? toOrganizador(snapshot) : null),
    (error) => onError?.(error),
  );
}

/**
 * Atualiza o perfil do organizador logado (ex.: nome da agência ou as formas
 * de pagamento). O objeto `configPagamento` é sanitizado antes da escrita para
 * nunca gravar chaves `undefined` (compatível com `ignoreUndefinedProperties`).
 */
/**
 * Sanitiza `pontosEmbarquePadrao` antes da gravação no Firestore. Remove
 * pontos sem nome e nunca grava chaves `undefined`.
 */
function sanitizarPontosEmbarquePadrao(
  pontos: PontoEmbarqueSalvo[] | undefined,
): PontoEmbarqueSalvo[] | undefined {
  if (!pontos || pontos.length === 0) {
    return undefined;
  }

  const limpos: PontoEmbarqueSalvo[] = [];

  for (const ponto of pontos) {
    const nome = ponto.nome?.trim();
    if (!nome) {
      continue;
    }

    const limpo: PontoEmbarqueSalvo = {
      id: ponto.id || novoId("ponto-padrao"),
      nome,
    };

    if (ponto.referencia?.trim()) {
      limpo.referencia = ponto.referencia.trim();
    }

    if (ponto.horarioPadrao?.trim()) {
      limpo.horarioPadrao = ponto.horarioPadrao.trim();
    }

    limpos.push(limpo);
  }

  return limpos.length > 0 ? limpos : undefined;
}

export async function updateOrganizador(
  uid: string,
  changes: Partial<
    Pick<
      Organizacao,
      "nomeAgencia" | "nome" | "fotoUrl" | "configPagamento" | "pontosEmbarquePadrao"
    >
  >,
): Promise<void> {
  const dados: Record<string, unknown> = {
    atualizadoEm: serverTimestamp(),
  };

  if (changes.nomeAgencia !== undefined) dados.nomeAgencia = changes.nomeAgencia;
  if (changes.nome !== undefined) dados.nome = changes.nome;
  if (changes.fotoUrl !== undefined) dados.fotoUrl = changes.fotoUrl;
  if (changes.configPagamento !== undefined) {
    dados.configPagamento = sanitizarConfigPagamento(changes.configPagamento);
  }
  if (changes.pontosEmbarquePadrao !== undefined) {
    dados.pontosEmbarquePadrao = sanitizarPontosEmbarquePadrao(
      changes.pontosEmbarquePadrao,
    );
  }

  await updateDoc(doc(getDb(), COLLECTIONS.organizadores, uid), dados);
}

/* -------------------------------------------------------------------------- */
/*                                 Excursões                                  */
/* -------------------------------------------------------------------------- */

export async function createExcursao(
  input: ExcursaoInput,
  organizadorId: string,
): Promise<string> {
  const db = getDb();
  const reference = doc(collection(db, COLLECTIONS.excursoes));

  const batch = writeBatch(db);
  batch.set(reference, {
    ...input,
    organizadorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return reference.id;
}

/**
 * Leitura de excursão. Quando `organizadorId` é informado (área administrativa),
 * aplica isolamento estrito: devolve `null` se a excursão pertencer a outro
 * organizador ou se o tenant informado for uma string vazia (documento órfão).
 */
export async function getExcursao(
  excursaoId: string,
  organizadorId?: string | null,
): Promise<Excursao | null> {
  const snapshot = await getDoc(
    doc(getDb(), COLLECTIONS.excursoes, excursaoId),
  );

  if (!snapshot.exists()) {
    return null;
  }

  const excursao = toExcursao(snapshot);
  if (tenantInformado(organizadorId)) {
    if (!organizadorId || excursao.organizadorId !== organizadorId) {
      return null;
    }
  }

  return excursao;
}

/**
 * Lista excursões. Quando `organizadorId` é informado, filtra apenas as
 * excursões daquele organizador (isolamento estrito multi-tenant); se for
 * string vazia, retorna lista vazia (documentos órfãos nunca são listados
 * para um tenant). Sem organizadorId, lê todas (uso público interno).
 */
export async function listExcursoes(
  options: { limite?: number; tipoViagem?: TipoViagem } = {},
  organizadorId?: string | null,
): Promise<Excursao[]> {
  if (!tenantValido(organizadorId)) {
    return [];
  }

  const { limite = 50, tipoViagem } = options;
  const collectionRef = collection(getDb(), COLLECTIONS.excursoes);

  const filtros: ReturnType<typeof where>[] = [];
  if (tipoViagem) {
    filtros.push(where("tipoViagem", "==", tipoViagem));
  }
  if (organizadorId) {
    filtros.push(where("organizadorId", "==", organizadorId));
  }

  const listQuery =
    filtros.length > 0 ? query(collectionRef, ...filtros) : collectionRef;

  const snapshot = await getDocs(listQuery);

  return snapshot.docs
    .map(toExcursao)
    // Defesa em profundidade: mesmo sem filtro no servidor, órfãos nunca entram.
    .filter((excursao) => !tenantInformado(organizadorId) || (excursao.organizadorId === organizadorId && excursao.organizadorId.length > 0))
    .sort(
      (a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt),
    )
    .slice(0, limite);
}

/**
 * Busca pública de uma excursão pelo slug usado em /reserva/[slug].
 * Documentos órfãos (sem `organizadorId` válido) não são retornados.
 */
export async function getExcursaoBySlug(
  slug: string,
): Promise<Excursao | null> {
  const normalizado = slug.trim().toLowerCase();
  if (!normalizado) {
    return null;
  }

  const snapshot = await getDocs(
    query(
      collection(getDb(), COLLECTIONS.excursoes),
      where("slug", "==", normalizado),
    ),
  );

  const encontrada = snapshot.empty
    ? null
    : snapshot.docs
        .map(toExcursao)
        .find((excursao) => excursao.organizadorId.length > 0) ?? null;

  if (encontrada) {
    return encontrada;
  }

  // Fallback para documentos antigos que ainda não tinham o campo slug.
  const todas = await listExcursoes({ limite: 100 });
  return (
    todas.find(
      (excursao) =>
        excursao.slug.toLowerCase() === normalizado &&
        excursao.organizadorId.length > 0,
    ) ?? null
  );
}

export async function updateExcursao(
  excursaoId: string,
  changes: Partial<ExcursaoInput>,
): Promise<void> {
  await updateDoc(doc(getDb(), COLLECTIONS.excursoes, excursaoId), {
    ...changes,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Remove a excursão e todos os passageiros/reservas vinculados, em lote
 * (`writeBatch` em chunks de 400 operações).
 *
 * Isolamento estrito: exige `organizadorId` não vazio e só prossegue se a
 * excursão existir e pertencer a esse organizador (`getExcursao` com tenant).
 * As coleções vinculadas são lidas com filtro duplo `excursaoId + organizadorId`,
 * garantindo que nada de outro tenant seja apagado por engano.
 */
export async function deleteExcursaoCompleta(
  excursaoId: string,
  organizadorId: string,
): Promise<void> {
  if (!organizadorId || !organizadorId.trim()) {
    throw new Error("Organizador não identificado para a exclusão.");
  }

  const db = getDb();
  const excursao = await getExcursao(excursaoId, organizadorId);

  if (!excursao) {
    throw new Error(
      "Excursão não encontrada ou não pertence a este organizador.",
    );
  }

  const [passageiros, reservas] = await Promise.all([
    getPassageirosSnapshots(excursaoId, organizadorId),
    getReservasSnapshots(excursaoId, organizadorId),
  ]);

  await deleteDocuments(db, [
    doc(db, COLLECTIONS.excursoes, excursaoId),
    ...passageiros.docs.map((item) => item.ref),
    ...reservas.docs.map((item) => item.ref),
  ]);
}

/* -------------------------------------------------------------------------- */
/*                                Passageiros                                 */
/* -------------------------------------------------------------------------- */

export async function createPassageiro(
  input: PassageiroInput,
  organizadorId: string,
): Promise<string> {
  const db = getDb();
  const reference = doc(collection(db, COLLECTIONS.passageiros));
  const batch = writeBatch(db);

  batch.set(reference, {
    ...input,
    organizadorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return reference.id;
}

export type ReservaSemVinculo = Omit<
  ReservaInput,
  "excursaoId" | "passageiroId"
>;

/** Cria passageiro e reserva padrão de forma atômica, no tenant do organizador. */
export async function createPassageiroComReserva(
  passageiro: PassageiroInput,
  reserva: ReservaSemVinculo,
  organizadorId: string,
): Promise<{ passageiroId: string; reservaId: string }> {
  const db = getDb();
  const passageiroRef = doc(collection(db, COLLECTIONS.passageiros));
  const reservaRef = doc(collection(db, COLLECTIONS.reservas));
  const batch = writeBatch(db);

  batch.set(passageiroRef, {
    ...passageiro,
    organizadorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(reservaRef, {
    ...reserva,
    organizadorId,
    excursaoId: passageiro.excursaoId,
    passageiroId: passageiroRef.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return {
    passageiroId: passageiroRef.id,
    reservaId: reservaRef.id,
  };
}

/**
 * Leitura direta de passageiros. Use `null` para carregar todos (painel) —
 * útil como fallback quando o `onSnapshot` demora a conectar em rede móvel.
 * Quando `organizadorId` é informado, filtra pelo tenant.
 */
export async function listPassageiros(
  excursaoId: string | null,
  organizadorId?: string | null,
): Promise<Passageiro[]> {
  // Tenant estrito: string vazia não retorna nenhum registro.
  if (!tenantValido(organizadorId)) {
    return [];
  }

  const snapshot = await getPassageirosSnapshots(excursaoId, organizadorId);

  return snapshot.docs
    .map(toPassageiro)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Leitura direta de um passageiro pelo ID (usada pela passagem digital). */
export async function getPassageiroById(
  passageiroId: string,
): Promise<Passageiro | null> {
  const snapshot = await getDoc(
    doc(getDb(), COLLECTIONS.passageiros, passageiroId),
  );

  return snapshot.exists() ? toPassageiro(snapshot) : null;
}

/**
 * Conta passageiros pagantes por excursão usando agregação no servidor.
 * Diferente de `listPassageiros`, não baixa nomes, CPF ou contatos — ideal
 * para o catálogo público, que só precisa das vagas restantes.
 */
export async function contarPagantesPorExcursao(
  excursaoIds: string[],
): Promise<Map<string, number>> {
  const ids = Array.from(new Set(excursaoIds.filter(Boolean)));
  const contagens = new Map<string, number>();

  if (ids.length === 0) {
    return contagens;
  }

  const db = getDb();

  await Promise.all(
    ids.map(async (excursaoId) => {
      try {
        const snapshot = await getCountFromServer(
          query(
            collection(db, COLLECTIONS.passageiros),
            where("excursaoId", "==", excursaoId),
            where("tipoPassageiro", "==", "pagante"),
          ),
        );
        contagens.set(excursaoId, snapshot.data().count);
      } catch (error) {
        // Uma falha pontual não deve derrubar o catálogo inteiro; a excursão
        // aparece com as vagas cheias até a próxima atualização.
        console.warn(
          `Falha ao contar pagantes da excursão ${excursaoId}:`,
          error,
        );
      }
    }),
  );

  return contagens;
}

export async function updatePassageiro(
  passageiroId: string,
  changes: Partial<PassageiroInput>,
): Promise<void> {
  await updateDoc(doc(getDb(), COLLECTIONS.passageiros, passageiroId), {
    ...changes,
    updatedAt: serverTimestamp(),
  });
}

/** Remove o passageiro e as reservas vinculadas a ele. */
export async function deletePassageiro(passageiroId: string): Promise<void> {
  const db = getDb();
  const reservas = await getDocs(
    query(
      collection(db, COLLECTIONS.reservas),
      where("passageiroId", "==", passageiroId),
    ),
  );

  await deleteDocuments(db, [
    doc(db, COLLECTIONS.passageiros, passageiroId),
    ...reservas.docs.map((item) => item.ref),
  ]);
}

/* -------------------------------------------------------------------------- */
/*                                  Reservas                                  */
/* -------------------------------------------------------------------------- */

export async function createReserva(
  input: ReservaInput,
  organizadorId: string,
): Promise<string> {
  const db = getDb();
  const reference = doc(collection(db, COLLECTIONS.reservas));
  const batch = writeBatch(db);

  batch.set(reference, {
    ...input,
    organizadorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return reference.id;
}

/**
 * Leitura direta de reservas. Use `null` para carregar todas (painel).
 * Quando `organizadorId` é informado, filtra pelo tenant.
 */
export async function listReservas(
  excursaoId: string | null,
  organizadorId?: string | null,
): Promise<Reserva[]> {
  // Tenant estrito: string vazia não retorna nenhum registro.
  if (!tenantValido(organizadorId)) {
    return [];
  }

  const snapshot = await getReservasSnapshots(excursaoId, organizadorId);

  return snapshot.docs
    .map(toReserva)
    .sort(
      (a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt),
    );
}

export async function updateReserva(
  reservaId: string,
  changes: Partial<ReservaInput>,
): Promise<void> {
  await updateDoc(doc(getDb(), COLLECTIONS.reservas, reservaId), {
    ...changes,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Confirma/desfaz o embarque de uma reserva na ida ou na volta. A gravação
 * usa o cache offline do Firestore, então o check-in continua funcionando na
 * porta do veículo mesmo sem conexão.
 */
export async function definirCheckin(
  reservaId: string,
  periodo: PeriodoCheckin,
  embarcado: boolean,
): Promise<void> {
  const campo = periodo === "ida" ? "checkinIda" : "checkinVolta";

  await updateDoc(doc(getDb(), COLLECTIONS.reservas, reservaId), {
    [campo]: embarcado,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteReserva(reservaId: string): Promise<void> {
  await deleteDoc(doc(getDb(), COLLECTIONS.reservas, reservaId));
}

/** Leitura direta de uma reserva pelo ID (passagem digital / QR Code). */
export async function getReservaById(
  reservaId: string,
): Promise<Reserva | null> {
  const snapshot = await getDoc(
    doc(getDb(), COLLECTIONS.reservas, reservaId),
  );

  return snapshot.exists() ? toReserva(snapshot) : null;
}

/** Assinatura em tempo real de uma reserva (status do embarque ao vivo). */
export function subscribeReservaById(
  reservaId: string,
  onData: (reserva: Reserva | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(getDb(), COLLECTIONS.reservas, reservaId),
    (snapshot) => onData(snapshot.exists() ? toReserva(snapshot) : null),
    (error) => onError?.(error),
  );
}

/**
 * Validação de embarque por QR Code: marca o passageiro como embarcado no
 * período informado e grava o horário em `embarcouEm`. Usa o cache offline
 * do Firestore, então funciona mesmo sem conexão na porta do veículo.
 */
export async function registrarEmbarquePorTicket(
  reservaId: string,
  periodo: PeriodoCheckin,
): Promise<void> {
  const campo = periodo === "ida" ? "checkinIda" : "checkinVolta";

  await updateDoc(doc(getDb(), COLLECTIONS.reservas, reservaId), {
    [campo]: true,
    embarcouEm: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/* -------------------------------------------------------------------------- */
/*                        Pré-cadastro público                                */
/* -------------------------------------------------------------------------- */

export interface PassageiroPreCadastro {
  nome: string;
  cpf: string;
  rg: string;
  dataNascimento: string;
  telefone: string;
  contatoEmergencia: string;
  observacoes: string;
  pontoEmbarqueId: string;
  tipoPassageiro: TipoPassageiro;
}

export interface ResultadoPreCadastro {
  excursaoId: string;
  passageiros: Passageiro[];
  reservas: Reserva[];
  valorTotal: number;
}

function normalizarChave(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function encontrarPassageiroExistente(
  entrada: PassageiroPreCadastro,
  existentes: Passageiro[],
  usados: Set<string>,
): Passageiro | null {
  const documento =
    normalizarChave(entrada.cpf) || normalizarChave(entrada.rg);

  if (documento) {
    const porDocumento = existentes.find(
      (passageiro) =>
        !usados.has(passageiro.id) &&
        (normalizarChave(passageiro.cpf) === documento ||
          normalizarChave(passageiro.rg) === documento),
    );

    if (porDocumento) {
      return porDocumento;
    }
  }

  const nome = normalizarChave(entrada.nome);
  if (!nome) {
    return null;
  }

  return (
    existentes.find(
      (passageiro) =>
        !usados.has(passageiro.id) &&
        normalizarChave(passageiro.nome) === nome &&
        passageiro.dataNascimento === entrada.dataNascimento,
    ) ?? null
  );
}

/**
 * Registra o pré-cadastro público de um grupo (pagante principal + crianças de
 * colo). Reaproveita passageiros existentes pelo documento/nome e cria uma
 * reserva pendente para cada novo passageiro.
 */
export async function registrarPreCadastro(
  excursao: Excursao,
  entradas: PassageiroPreCadastro[],
): Promise<ResultadoPreCadastro> {
  if (entradas.length === 0) {
    throw new Error("Informe ao menos um passageiro para continuar.");
  }

  // O organizadorId vem SEMPRE da excursão carregada e precisa ser uma
  // string não vazia: o pré-cadastro público (anônimo) só pode gravar em
  // passageiros/reservas vinculados a uma excursão de um organizador válido
  // (as regras do Firestore exigem exatamente isso no create/update público).
  const organizadorId = excursao.organizadorId.trim();
  if (!organizadorId) {
    throw new Error(
      "Esta excursão não está vinculada a um organizador válido. Avise a organização.",
    );
  }

  const db = getDb();
  const [existentes, reservasAtuais] = await Promise.all([
    listPassageiros(excursao.id, organizadorId),
    listReservas(excursao.id, organizadorId),
  ]);

  const usados = new Set<string>();
  const correspondencias = entradas.map((entrada) => {
    const existente = encontrarPassageiroExistente(entrada, existentes, usados);
    if (existente) {
      usados.add(existente.id);
    }
    return { entrada, existente };
  });

  const vagasOcupadas = existentes.filter(
    (passageiro) => passageiro.tipoPassageiro === "pagante",
  ).length;
  const vagasRestantes = Math.max(0, excursao.vagasPagantes - vagasOcupadas);

  const deltaPagantes = correspondencias.reduce((total, item) => {
    const antes = item.existente?.tipoPassageiro === "pagante" ? 1 : 0;
    const depois = item.entrada.tipoPassageiro === "pagante" ? 1 : 0;
    return total + (depois - antes);
  }, 0);

  if (deltaPagantes > vagasRestantes) {
    throw new Error(
      vagasRestantes === 0
        ? "Não há mais vagas pagantes disponíveis para esta excursão."
        : `Restam apenas ${vagasRestantes} vaga(s) pagante(s) e esta reserva precisa de ${deltaPagantes}.`,
    );
  }

  const batch = writeBatch(db);
  const passageirosResultado: Passageiro[] = [];
  const reservasResultado: Reserva[] = [];
  let valorTotal = 0;

  for (const { entrada, existente } of correspondencias) {
    const passageiroRef = existente
      ? doc(db, COLLECTIONS.passageiros, existente.id)
      : doc(collection(db, COLLECTIONS.passageiros));

    const ponto =
      excursao.pontosEmbarque.find(
        (item) => item.id === entrada.pontoEmbarqueId,
      ) ?? null;

    const nome = entrada.nome.trim() || existente?.nome || "";
    const cpf = entrada.cpf.trim() || existente?.cpf || "";
    const rg = entrada.rg.trim() || existente?.rg || "";
    const telefone = entrada.telefone.trim() || existente?.telefone || "";
    const contatoEmergencia =
      entrada.contatoEmergencia.trim() ||
      existente?.contatoEmergencia ||
      "";
    const dataNascimento =
      entrada.dataNascimento || existente?.dataNascimento || null;
    const pontoEmbarqueId =
      entrada.pontoEmbarqueId || existente?.pontoEmbarqueId || null;
    // Não apaga observações médicas já cadastradas quando o campo vem vazio.
    const observacoes =
      entrada.observacoes.trim() || existente?.observacoes || "";

    const dadosPassageiro = {
      organizadorId,
      excursaoId: excursao.id,
      nome,
      cpf,
      rg,
      dataNascimento,
      telefone,
      contatoEmergencia,
      tipoPassageiro: entrada.tipoPassageiro,
      pontoEmbarqueId,
      quartoId: existente?.quartoId ?? null,
      poltrona:
        entrada.tipoPassageiro === "colo"
          ? null
          : (existente?.poltrona ?? null),
      observacoes,
      updatedAt: serverTimestamp(),
    };

    if (existente) {
      batch.set(passageiroRef, dadosPassageiro, { merge: true });
    } else {
      batch.set(passageiroRef, {
        ...dadosPassageiro,
        createdAt: serverTimestamp(),
      });
    }

    passageirosResultado.push({
      id: passageiroRef.id,
      organizadorId,
      excursaoId: excursao.id,
      nome,
      cpf,
      rg,
      dataNascimento,
      telefone,
      contatoEmergencia,
      tipoPassageiro: entrada.tipoPassageiro,
      pontoEmbarqueId,
      quartoId: existente?.quartoId ?? null,
      poltrona:
        entrada.tipoPassageiro === "colo"
          ? null
          : (existente?.poltrona ?? null),
      observacoes,
      createdAt: existente?.createdAt ?? null,
      updatedAt: existente?.updatedAt ?? null,
    });

    const valorBruto =
      entrada.tipoPassageiro === "pagante" ? excursao.valorPassagem : 0;

    const snapshot: ReservaSnapshot = {
      passageiroNome: nome,
      passageiroCpf: cpf,
      passageiroRg: rg,
      passageiroDataNascimento: dataNascimento,
      passageiroTelefone: telefone,
      passageiroContatoEmergencia: contatoEmergencia,
      tipoPassageiro: entrada.tipoPassageiro,
      pontoEmbarqueId: ponto?.id ?? pontoEmbarqueId,
      pontoEmbarqueNome: ponto?.nome ?? "",
      pontoEmbarqueHorario: ponto?.horario ?? "",
      excursaoId: excursao.id,
      excursaoTitulo: excursao.titulo,
      excursaoSlug: excursao.slug,
      dataSaida: excursao.dataSaida,
      dataRetorno: excursao.dataRetorno,
    };

    const reservaExistente = reservasAtuais.find(
      (reserva) => reserva.passageiroId === passageiroRef.id,
    );

    if (reservaExistente) {
      const aindaNaoPago = reservaExistente.valorPago <= 0;
      const alteracoes: Record<string, unknown> = {
        snapshot,
        updatedAt: serverTimestamp(),
      };

      if (aindaNaoPago) {
        alteracoes.statusPagamento = "pendente";
        alteracoes.valorBrutoAcordado = valorBruto;
        alteracoes.taxaCartao = 0;
        alteracoes.valorPago = 0;
        alteracoes.formaPagamento = "pix";
      }

      batch.update(
        doc(db, COLLECTIONS.reservas, reservaExistente.id),
        alteracoes,
      );

      reservasResultado.push({
        ...reservaExistente,
        ...(aindaNaoPago
          ? {
              statusPagamento: "pendente" as const,
              valorBrutoAcordado: valorBruto,
              taxaCartao: 0,
              valorPago: 0,
              formaPagamento: "pix" as const,
            }
          : {}),
        snapshot,
      });
    } else {
      const reservaRef = doc(collection(db, COLLECTIONS.reservas));
      const observacoes =
        entrada.tipoPassageiro === "pagante"
          ? "Pré-cadastro público aguardando sinal."
          : "Criança de colo sem cobrança.";

      batch.set(reservaRef, {
        organizadorId,
        excursaoId: excursao.id,
        passageiroId: passageiroRef.id,
        statusPagamento: "pendente",
        valorBrutoAcordado: valorBruto,
        taxaCartao: 0,
        valorPago: 0,
        formaPagamento: "pix",
        parcelas: 1,
        observacoes,
        checkinIda: false,
        checkinVolta: false,
        snapshot,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      reservasResultado.push({
        id: reservaRef.id,
        organizadorId,
        excursaoId: excursao.id,
        passageiroId: passageiroRef.id,
        statusPagamento: "pendente",
        valorBrutoAcordado: valorBruto,
        taxaCartao: 0,
        valorPago: 0,
        formaPagamento: "pix",
        parcelas: 1,
        observacoes,
        checkinIda: false,
        checkinVolta: false,
        snapshot,
        createdAt: null,
        updatedAt: null,
      });
    }

    if (entrada.tipoPassageiro === "pagante") {
      valorTotal += valorBruto;
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    console.error(
      "[registrarPreCadastro] Falha ao gravar no Firestore:",
      {
        code: error instanceof Error ? (error as { code?: string }).code : "unknown",
        message: error instanceof Error ? error.message : String(error),
        operacao: "batch.commit",
        organizadorId,
        excursaoId: excursao.id,
        totalPassageiros: correspondencias.length,
      },
    );
    throw error;
  }

  return {
    excursaoId: excursao.id,
    passageiros: passageirosResultado,
    reservas: reservasResultado,
    valorTotal: roundCurrency(valorTotal),
  };
}

/* -------------------------------------------------------------------------- */
/*                               Tempo real                                    */
/* -------------------------------------------------------------------------- */

export function subscribeExcursoes(
  onData: (excursoes: Excursao[]) => void,
  onError?: (error: Error) => void,
  organizadorId?: string | null,
): Unsubscribe {
  // Tenant estrito: string vazia => nenhum registro é válido; emite lista
  // vazia sem consultar (evita vazar dados de outros organizadores/órfãos).
  if (!tenantValido(organizadorId)) {
    onData([]);
    return () => {};
  }

  const collectionRef = collection(getDb(), COLLECTIONS.excursoes);
  const listQuery = organizadorId
    ? query(collectionRef, where("organizadorId", "==", organizadorId))
    : collectionRef;

  return onSnapshot(
    listQuery,
    (snapshot) => {
      onData(
        snapshot.docs
          .map(toExcursao)
          .sort(
            (a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt),
          ),
      );
    },
    (error) => onError?.(error),
  );
}

export function subscribeExcursao(
  excursaoId: string,
  onData: (excursao: Excursao | null) => void,
  onError?: (error: Error) => void,
  organizadorId?: string | null,
): Unsubscribe {
  // Tenant estrito: string vazia => trata como "não encontrada" sem ler.
  if (tenantInformado(organizadorId) && !organizadorId) {
    onData(null);
    return () => {};
  }

  return onSnapshot(
    doc(getDb(), COLLECTIONS.excursoes, excursaoId),
    (snapshot) => {
      const excursao = snapshot.exists() ? toExcursao(snapshot) : null;
      // Isolamento estrito: na área administrativa, excursão de outro tenant
      // (ou órfã, sem organizadorId) é tratada como "não encontrada".
      if (tenantInformado(organizadorId)) {
        if (!excursao || excursao.organizadorId !== organizadorId) {
          onData(null);
          return;
        }
      }
      onData(excursao);
    },
    (error) => onError?.(error),
  );
}

export function subscribePassageiros(
  excursaoId: string | null,
  onData: (passageiros: Passageiro[]) => void,
  onError?: (error: Error) => void,
  organizadorId?: string | null,
): Unsubscribe {
  // Tenant estrito: string vazia => lista vazia, sem consultar.
  if (!tenantValido(organizadorId)) {
    onData([]);
    return () => {};
  }

  const collectionRef = collection(getDb(), COLLECTIONS.passageiros);
  const filtros: ReturnType<typeof where>[] = [];
  if (excursaoId) {
    filtros.push(where("excursaoId", "==", excursaoId));
  }
  if (organizadorId) {
    filtros.push(where("organizadorId", "==", organizadorId));
  }
  const listQuery =
    filtros.length > 0 ? query(collectionRef, ...filtros) : collectionRef;

  return onSnapshot(
    listQuery,
    (snapshot) => {
      onData(
        snapshot.docs
          .map(toPassageiro)
          .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
      );
    },
    (error) => onError?.(error),
  );
}

export function subscribeReservas(
  excursaoId: string | null,
  onData: (reservas: Reserva[]) => void,
  onError?: (error: Error) => void,
  organizadorId?: string | null,
): Unsubscribe {
  // Tenant estrito: string vazia => lista vazia, sem consultar.
  if (!tenantValido(organizadorId)) {
    onData([]);
    return () => {};
  }

  const collectionRef = collection(getDb(), COLLECTIONS.reservas);
  const filtros: ReturnType<typeof where>[] = [];
  if (excursaoId) {
    filtros.push(where("excursaoId", "==", excursaoId));
  }
  if (organizadorId) {
    filtros.push(where("organizadorId", "==", organizadorId));
  }
  const listQuery =
    filtros.length > 0 ? query(collectionRef, ...filtros) : collectionRef;

  return onSnapshot(
    listQuery,
    (snapshot) => {
      onData(
        snapshot.docs
          .map(toReserva)
          .sort(
            (a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt),
          ),
      );
    },
    (error) => onError?.(error),
  );
}

/* -------------------------------------------------------------------------- */
/*                                 Financeiro                                 */
/* -------------------------------------------------------------------------- */

/**
 * Calcula os totais de uma excursão. Passageiros "colo" entram no total de
 * pessoas a bordo, mas não consomem vagasPagantes.
 */
export function calcularResumoFinanceiro(
  excursao: Pick<Excursao, "vagasPagantes" | "valorPassagem" | "custos">,
  passageiros: Pick<Passageiro, "tipoPassageiro">[],
  reservas: Pick<
    Reserva,
    "valorBrutoAcordado" | "taxaCartao" | "valorPago"
  >[],
): ResumoFinanceiro {
  const totalPassageiros = passageiros.length;
  const totalPagantes = passageiros.filter(
    (passageiro) => passageiro.tipoPassageiro === "pagante",
  ).length;
  const totalColo = totalPassageiros - totalPagantes;

  const valorBrutoAcordado = roundCurrency(
    reservas.reduce(
      (total, reserva) => total + reserva.valorBrutoAcordado,
      0,
    ),
  );
  const totalTaxasCartao = roundCurrency(
    reservas.reduce((total, reserva) => total + reserva.taxaCartao, 0),
  );
  const valorPago = roundCurrency(
    reservas.reduce((total, reserva) => total + reserva.valorPago, 0),
  );

  const custos = excursao.custos;
  const projecao = calcularProjecaoPacotes({
    valorPacote: excursao.valorPassagem,
    vagasPagantes: excursao.vagasPagantes,
    custos,
  });
  const custosFixos = projecao.custosFixos;
  // O campo guarda o orçamento variável total da excursão.
  const custosVariaveisTotais = projecao.custoVariavelTotal;
  const pontoEquilibrio = projecao.minimoPacotes;

  return {
    totalPassageiros,
    totalPagantes,
    totalColo,
    vagasOcupadas: totalPagantes,
    vagasPagantes: excursao.vagasPagantes,
    vagasRestantes: Math.max(0, excursao.vagasPagantes - totalPagantes),
    valorBrutoAcordado,
    totalTaxasCartao,
    valorPago,
    receitaLiquida: roundCurrency(valorPago - totalTaxasCartao),
    saldoDevedor: roundCurrency(Math.max(0, valorBrutoAcordado - valorPago)),
    custosFixos,
    custosVariaveisTotais,
    pontoEquilibrio,
    lucroLiquidoProjetado: roundCurrency(
      valorBrutoAcordado -
        totalTaxasCartao -
        custosFixos -
        custosVariaveisTotais,
    ),
  };
}

export async function getExcursaoCompleta(
  excursaoId: string,
): Promise<ExcursaoCompleta | null> {
  const excursao = await getExcursao(excursaoId);

  if (!excursao) {
    return null;
  }

  const [passageiros, reservas] = await Promise.all([
    listPassageiros(excursaoId),
    listReservas(excursaoId),
  ]);

  return {
    excursao,
    passageiros,
    reservas,
    resumo: calcularResumoFinanceiro(excursao, passageiros, reservas),
  };
}

/* -------------------------------------------------------------------------- */
/*                                    Seed                                    */
/* -------------------------------------------------------------------------- */

const PONTOS_EMBARQUE: PontoEmbarque[] = [
  {
    id: "ponto-centro",
    nome: "Centro — Av. Borges de Medeiros",
    horario: "06:30",
    ordem: 1,
  },
  {
    id: "ponto-rodoviaria",
    nome: "Rodoviária — Plataforma 12",
    horario: "07:00",
    ordem: 2,
  },
  {
    id: "ponto-zona-sul",
    nome: "Zona Sul — Praça Wenceslau Escobar",
    horario: "07:30",
    ordem: 3,
  },
];

const QUARTOS: Quarto[] = [
  { id: "quarto-101", nome: "Quarto 101", capacidade: 4 },
  { id: "quarto-102", nome: "Quarto 102", capacidade: 4 },
  { id: "quarto-103", nome: "Quarto 103", capacidade: 4 },
];

interface PassageiroSeed {
  nome: string;
  cpf: string;
  rg: string;
  dataNascimento: string;
  telefone: string;
  contatoEmergencia: string;
  tipoPassageiro: "pagante" | "colo";
  pontoEmbarqueId: string;
  quartoId: string | null;
  poltrona: number | null;
  observacoes: string;
  financeiro: {
    statusPagamento: StatusPagamento;
    valorBrutoAcordado: number;
    taxaCartao: number;
    valorPago: number;
    formaPagamento: "pix" | "dinheiro" | "cartao";
    parcelas: number;
    observacoes: string;
  };
}

function addDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/**
 * Cria uma excursão completa de teste com pontos de embarque, quartos,
 * passageiros pagantes e de colo, poltronas, além de reservas com formas de
 * pagamento e estágios financeiros variados.
 */
export async function seedExcursaoTeste(
  tipoViagem: TipoViagem = "pernoite",
  organizadorId: string = "",
): Promise<ResultadoSeed> {
  const db = getDb();
  const pernoite = tipoViagem === "pernoite";

  const passageirosSeed: PassageiroSeed[] = [
    {
      nome: "Maria Oliveira",
      cpf: "123.456.789-00",
      rg: "1234567890",
      dataNascimento: "1984-04-12",
      telefone: "(51) 99999-1001",
      contatoEmergencia: "João Oliveira — (51) 99999-1002",
      tipoPassageiro: "pagante",
      pontoEmbarqueId: "ponto-centro",
      quartoId: "quarto-101",
      poltrona: 1,
      observacoes: "Prefere assento na janela.",
      financeiro: {
        statusPagamento: "quitado",
        valorBrutoAcordado: 890,
        taxaCartao: 0,
        valorPago: 890,
        formaPagamento: "pix",
        parcelas: 1,
        observacoes: "Pagamento integral via Pix.",
      },
    },
    {
      nome: "João Oliveira",
      cpf: "234.567.890-11",
      rg: "2345678901",
      dataNascimento: "1981-09-30",
      telefone: "(51) 99999-1002",
      contatoEmergencia: "Maria Oliveira — (51) 99999-1001",
      tipoPassageiro: "pagante",
      pontoEmbarqueId: "ponto-centro",
      quartoId: "quarto-101",
      poltrona: 2,
      observacoes: "",
      financeiro: {
        statusPagamento: "sinal_pago",
        valorBrutoAcordado: 890,
        taxaCartao: 0,
        valorPago: 400,
        formaPagamento: "dinheiro",
        parcelas: 1,
        observacoes: "Entrada de R$ 400,00; restante na saída.",
      },
    },
    {
      nome: "Ana Souza",
      cpf: "345.678.901-22",
      rg: "3456789012",
      dataNascimento: "1992-02-18",
      telefone: "(51) 99999-1003",
      contatoEmergencia: "Pedro Souza — (51) 99999-1003",
      tipoPassageiro: "pagante",
      pontoEmbarqueId: "ponto-centro",
      quartoId: "quarto-101",
      poltrona: 3,
      observacoes: "",
      financeiro: {
        statusPagamento: "quitado",
        valorBrutoAcordado: 890,
        taxaCartao: 31.15,
        valorPago: 890,
        formaPagamento: "cartao",
        parcelas: 3,
        observacoes: "Cartão de crédito em 3x (taxa de 3,5%).",
      },
    },
    {
      nome: "Pedro Souza",
      cpf: "",
      rg: "",
      dataNascimento: "2021-04-10",
      telefone: "(51) 99999-1003",
      contatoEmergencia: "Ana Souza — (51) 99999-1003",
      tipoPassageiro: "colo",
      pontoEmbarqueId: "ponto-centro",
      quartoId: "quarto-101",
      poltrona: null,
      observacoes: "Criança de colo; viaja com Ana Souza.",
      financeiro: {
        statusPagamento: "quitado",
        valorBrutoAcordado: 0,
        taxaCartao: 0,
        valorPago: 0,
        formaPagamento: "pix",
        parcelas: 1,
        observacoes: "Sem cobrança para criança de colo.",
      },
    },
    {
      nome: "Carlos Lima",
      cpf: "456.789.012-33",
      rg: "4567890123",
      dataNascimento: "1975-06-21",
      telefone: "(51) 99999-1004",
      contatoEmergencia: "Fernanda Lima — (51) 99999-1004",
      tipoPassageiro: "pagante",
      pontoEmbarqueId: "ponto-rodoviaria",
      quartoId: "quarto-102",
      poltrona: 4,
      observacoes: "",
      financeiro: {
        statusPagamento: "sinal_pago",
        valorBrutoAcordado: 890,
        taxaCartao: 0,
        valorPago: 300,
        formaPagamento: "pix",
        parcelas: 1,
        observacoes: "Primeira parcela paga; saldo para 30 dias antes da viagem.",
      },
    },
    {
      nome: "Fernanda Lima",
      cpf: "567.890.123-44",
      rg: "5678901234",
      dataNascimento: "1978-11-03",
      telefone: "(51) 99999-1004",
      contatoEmergencia: "Carlos Lima — (51) 99999-1004",
      tipoPassageiro: "pagante",
      pontoEmbarqueId: "ponto-rodoviaria",
      quartoId: "quarto-102",
      poltrona: 5,
      observacoes: "",
      financeiro: {
        statusPagamento: "quitado",
        valorBrutoAcordado: 890,
        taxaCartao: 31.15,
        valorPago: 890,
        formaPagamento: "cartao",
        parcelas: 3,
        observacoes: "Cartão de crédito em 3x (taxa de 3,5%).",
      },
    },
    {
      nome: "Beatriz Lima",
      cpf: "",
      rg: "",
      dataNascimento: "2022-08-15",
      telefone: "(51) 99999-1004",
      contatoEmergencia: "Fernanda Lima — (51) 99999-1004",
      tipoPassageiro: "colo",
      pontoEmbarqueId: "ponto-rodoviaria",
      quartoId: "quarto-102",
      poltrona: null,
      observacoes: "Criança de colo; viaja com Fernanda Lima.",
      financeiro: {
        statusPagamento: "quitado",
        valorBrutoAcordado: 0,
        taxaCartao: 0,
        valorPago: 0,
        formaPagamento: "dinheiro",
        parcelas: 1,
        observacoes: "Sem cobrança para criança de colo.",
      },
    },
    {
      nome: "Rafael Costa",
      cpf: "678.901.234-55",
      rg: "6789012345",
      dataNascimento: "1997-01-27",
      telefone: "(51) 99999-1005",
      contatoEmergencia: "Lucas Costa — (51) 99999-1005",
      tipoPassageiro: "pagante",
      pontoEmbarqueId: "ponto-zona-sul",
      quartoId: "quarto-102",
      poltrona: 6,
      observacoes: "Viajando sozinho; aceita dividir quarto.",
      financeiro: {
        statusPagamento: "quitado",
        valorBrutoAcordado: 890,
        taxaCartao: 0,
        valorPago: 890,
        formaPagamento: "pix",
        parcelas: 1,
        observacoes: "Pagamento integral via Pix.",
      },
    },
    {
      nome: "Lucas Pereira",
      cpf: "789.012.345-66",
      rg: "7890123456",
      dataNascimento: "1988-03-14",
      telefone: "(51) 99999-1006",
      contatoEmergencia: "Juliana Pereira — (51) 99999-1007",
      tipoPassageiro: "pagante",
      pontoEmbarqueId: "ponto-zona-sul",
      quartoId: "quarto-103",
      poltrona: 7,
      observacoes: "",
      financeiro: {
        statusPagamento: "sinal_pago",
        valorBrutoAcordado: 890,
        taxaCartao: 31.15,
        valorPago: 500,
        formaPagamento: "cartao",
        parcelas: 3,
        observacoes: "Sinal no cartão; saldo em aberto.",
      },
    },
    {
      nome: "Juliana Pereira",
      cpf: "890.123.456-77",
      rg: "8901234567",
      dataNascimento: "1990-12-05",
      telefone: "(51) 99999-1007",
      contatoEmergencia: "Lucas Pereira — (51) 99999-1006",
      tipoPassageiro: "pagante",
      pontoEmbarqueId: "ponto-zona-sul",
      quartoId: "quarto-103",
      poltrona: 8,
      observacoes: "",
      financeiro: {
        statusPagamento: "pendente",
        valorBrutoAcordado: 890,
        taxaCartao: 0,
        valorPago: 0,
        formaPagamento: "pix",
        parcelas: 1,
        observacoes: "Aguardando primeiro pagamento.",
      },
    },
  ];

  const titulo = pernoite
    ? "Serra Gaúcha — Natal Luz"
    : "Vale dos Vinhedos — Bate e Volta";

  const custosSeed: CustosExcursao = {
    frete: 3200,
    guia: 500,
    hospedagem: 1800,
    taxasVariaveisPorPassageiro: 480,
    extras: 300,
  };

  const excursaoInput: ExcursaoInput = {
    titulo,
    destino: pernoite ? "Gramado e Canela - RS" : "Bento Gonçalves - RS",
    slug: slugify(titulo),
    tipoViagem,
    dataSaida: addDays(pernoite ? 45 : 20),
    dataRetorno: pernoite ? addDays(48) : null,
    horarioSaida: pernoite ? "22:00" : "07:00",
    horarioRetorno: pernoite ? "18:00" : "21:00",
    vagasPagantes: 16,
    valorPassagem: 890,
    idadeLimiteColo: 6,
    status: "aberta",
    custos: custosSeed,
    minimoPacotes: calcularProjecaoPacotes({
      valorPacote: 890,
      vagasPagantes: 16,
      custos: custosSeed,
    }).minimoPacotes,
    pontosEmbarque: PONTOS_EMBARQUE,
    quartos: pernoite ? QUARTOS : [],
    midias: [],
    observacoes: pernoite
      ? "Excursão de teste com 3 diárias, quartos compartilhados, pontos de embarque e pagamentos variados."
      : "Excursão de teste de bate e volta, com pontos de embarque e pagamentos variados.",
  };

  const excursaoRef = doc(collection(db, COLLECTIONS.excursoes));
  const batch = writeBatch(db);

  batch.set(excursaoRef, {
    ...excursaoInput,
    organizadorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const passageirosParaResumo: Pick<Passageiro, "tipoPassageiro">[] = [];
  const reservasParaResumo: Pick<
    Reserva,
    "valorBrutoAcordado" | "taxaCartao" | "valorPago"
  >[] = [];

  passageirosSeed.forEach((passageiro) => {
    const passageiroRef = doc(collection(db, COLLECTIONS.passageiros));
    const quartoId = pernoite ? passageiro.quartoId : null;
    const poltrona =
      passageiro.tipoPassageiro === "pagante" ? passageiro.poltrona : null;

    batch.set(passageiroRef, {
      organizadorId,
      excursaoId: excursaoRef.id,
      nome: passageiro.nome,
      cpf: passageiro.cpf,
      rg: passageiro.rg,
      dataNascimento: passageiro.dataNascimento,
      telefone: passageiro.telefone,
      contatoEmergencia: passageiro.contatoEmergencia,
      tipoPassageiro: passageiro.tipoPassageiro,
      pontoEmbarqueId: passageiro.pontoEmbarqueId,
      quartoId,
      poltrona,
      observacoes: passageiro.observacoes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const reservaRef = doc(collection(db, COLLECTIONS.reservas));
    batch.set(reservaRef, {
      organizadorId,
      excursaoId: excursaoRef.id,
      passageiroId: passageiroRef.id,
      statusPagamento: passageiro.financeiro.statusPagamento,
      valorBrutoAcordado: passageiro.financeiro.valorBrutoAcordado,
      taxaCartao: passageiro.financeiro.taxaCartao,
      valorPago: passageiro.financeiro.valorPago,
      formaPagamento: passageiro.financeiro.formaPagamento,
      parcelas: passageiro.financeiro.parcelas,
      observacoes: passageiro.financeiro.observacoes,
      checkinIda: false,
      checkinVolta: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    passageirosParaResumo.push({
      tipoPassageiro: passageiro.tipoPassageiro,
    });
    reservasParaResumo.push({
      valorBrutoAcordado: passageiro.financeiro.valorBrutoAcordado,
      taxaCartao: passageiro.financeiro.taxaCartao,
      valorPago: passageiro.financeiro.valorPago,
    });
  });

  await batch.commit();

  return {
    excursaoId: excursaoRef.id,
    titulo: excursaoInput.titulo,
    tipoViagem,
    passageiros: passageirosParaResumo.length,
    reservas: reservasParaResumo.length,
    resumo: calcularResumoFinanceiro(
      excursaoInput,
      passageirosParaResumo,
      reservasParaResumo,
    ),
  };
}
