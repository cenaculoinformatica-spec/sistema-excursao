import { formatCurrency, formatDate } from "@/lib/format";
import { apenasDigitos } from "@/lib/reserva";
import {
  TIPOS_CHAVE_PIX,
  TIPO_CHAVE_PIX_LABEL,
  type ConfigPagamento,
  type TipoChavePix,
} from "@/types";

/**
 * Helpers de pagamento por organizador (multi-tenant): normalização da
 * configuração salva em `organizadores/{uid}.configPagamento`, montagem dos
 * links de WhatsApp/comprovante e rótulos exibidos nas páginas públicas.
 */

/** Configuração vazia usada ao abrir o modal pela primeira vez. */
export function configPagamentoVazio(): ConfigPagamento {
  return {
    pixAtivo: false,
    linkPagamentoAtivo: false,
    dinheiroEmbarqueAtivo: false,
  };
}

/**
 * Remove campos opcionais vazios para nunca gravar chaves `undefined`/vazias
 * no Firestore (compatível com `ignoreUndefinedProperties: true`).
 */
export function sanitizarConfigPagamento(config: ConfigPagamento): ConfigPagamento {
  const limpo: ConfigPagamento = {
    pixAtivo: config.pixAtivo === true,
    linkPagamentoAtivo: config.linkPagamentoAtivo === true,
    dinheiroEmbarqueAtivo: config.dinheiroEmbarqueAtivo === true,
  };

  if (config.pixTipoChave && TIPOS_CHAVE_PIX.includes(config.pixTipoChave)) {
    limpo.pixTipoChave = config.pixTipoChave;
  }

  const pixChave = config.pixChave?.trim();
  if (pixChave) limpo.pixChave = pixChave;

  const pixTitular = config.pixTitular?.trim();
  if (pixTitular) limpo.pixTitular = pixTitular;

  const pixBanco = config.pixBanco?.trim();
  if (pixBanco) limpo.pixBanco = pixBanco;

  const linkPagamentoUrl = normalizarUrlPagamento(config.linkPagamentoUrl);
  if (linkPagamentoUrl) limpo.linkPagamentoUrl = linkPagamentoUrl;

  const linkPagamentoDescricao = config.linkPagamentoDescricao?.trim();
  if (linkPagamentoDescricao) limpo.linkPagamentoDescricao = linkPagamentoDescricao;

  const condicoesTexto = config.condicoesTexto?.trim();
  if (condicoesTexto) limpo.condicoesTexto = condicoesTexto;

  const whatsappComprovante = config.whatsappComprovante?.trim();
  if (whatsappComprovante) limpo.whatsappComprovante = whatsappComprovante;

  return limpo;
}

/** Esquemas de URL considerados seguros para abertura pelo usuário. */
const ESQUEMAS_SEGUROS = ["http:", "https:"];

/**
 * Normaliza uma URL de pagamento: adiciona `https://` se faltar protocolo,
 * trim espaços e bloqueia esquemas inseguros (ex.: `javascript:`, `data:`).
 * Retorna `null` se a URL for vazia ou insegura.
 */
export function normalizarUrlPagamento(url: string | null | undefined): string | null {
  const limpo = (url ?? "").trim();
  if (!limpo) {
    return null;
  }
  // Bloqueia esquemas inseguros antes de qualquer outra coisa.
  const esquema = limpo.match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase();
  if (esquema && !ESQUEMAS_SEGUROS.includes(esquema)) {
    return null;
  }
  if (!/^https?:\/\//i.test(limpo)) {
    return `https://${limpo}`;
  }
  return limpo;
}

/** True quando o organizador aceita Pix com chave ou link de pagamento com URL. */
export function temPagamentoOnline(
  config: ConfigPagamento | null | undefined,
): boolean {
  if (!config) {
    return false;
  }
  return (
    (config.pixAtivo && Boolean(config.pixChave?.trim())) ||
    (config.linkPagamentoAtivo && Boolean(config.linkPagamentoUrl?.trim()))
  );
}

/** True quando há qualquer forma de pagamento ou condição para exibir. */
export function temInformacaoPagamento(
  config: ConfigPagamento | null | undefined,
): boolean {
  if (!config) {
    return false;
  }
  return (
    config.pixAtivo ||
    config.linkPagamentoAtivo ||
    config.dinheiroEmbarqueAtivo ||
    Boolean(config.condicoesTexto?.trim())
  );
}

export interface FormaPagamentoExibicao {
  id: "pix" | "link" | "dinheiro";
  titulo: string;
  detalhe: string;
  /** URL normalizada e válida apenas para o tipo "link". */
  url?: string;
}

/** Lista as formas aceitas pelo organizador, na ordem de exibição. */
export function formasPagamentoExibicao(
  config: ConfigPagamento | null | undefined,
): FormaPagamentoExibicao[] {
  if (!config) {
    return [];
  }

  const formas: FormaPagamentoExibicao[] = [];

  if (config.pixAtivo) {
    const tipo = config.pixTipoChave
      ? ` (${TIPO_CHAVE_PIX_LABEL[config.pixTipoChave]})`
      : "";
    formas.push({
      id: "pix",
      titulo: `Pix${tipo}`,
      detalhe: config.pixChave?.trim()
        ? `Chave: ${config.pixChave.trim()}`
        : "Chave será informada pela organização",
    });
  }

  if (config.linkPagamentoAtivo) {
    const url = normalizarUrlPagamento(config.linkPagamentoUrl);
    formas.push({
      id: "link",
      titulo: config.linkPagamentoDescricao?.trim() || "Link de pagamento",
      detalhe: config.linkPagamentoUrl?.trim() || "",
      url: url ?? undefined,
    });
  }

  if (config.dinheiroEmbarqueAtivo) {
    formas.push({
      id: "dinheiro",
      titulo: "Dinheiro no embarque",
      detalhe: "Pagamento em espécie no dia da viagem",
    });
  }

  return formas;
}

function telefoneComPais(telefone: string): string {
  const digitos = apenasDigitos(telefone);
  if (digitos.startsWith("55") && digitos.length >= 12) {
    return digitos;
  }
  return `55${digitos}`;
}

/** Monta `https://wa.me/<numero>?text=...`; retorna null se o número for inválido. */
export function montarLinkWhatsApp(
  telefone: string | null | undefined,
  mensagem: string,
): string | null {
  const digitos = apenasDigitos(telefone ?? "");
  if (digitos.length < 10) {
    return null;
  }
  return `https://wa.me/${telefoneComPais(digitos)}?text=${encodeURIComponent(
    mensagem,
  )}`;
}

/**
 * WhatsApp que recebe os comprovantes: prefere o número configurado pelo
 * organizador (`configPagamento.whatsappComprovante`) e cai no fallback
 * global `NEXT_PUBLIC_WHATSAPP_ORGANIZADOR`.
 */
export function whatsappComprovanteDoOrganizador(
  config: ConfigPagamento | null | undefined,
): string {
  return (
    config?.whatsappComprovante?.trim() ||
    (process.env.NEXT_PUBLIC_WHATSAPP_ORGANIZADOR ?? "").trim()
  );
}

/** Link wa.me para enviar o comprovante, já com a mensagem preenchida. */
export function montarLinkWhatsAppComprovante(
  config: ConfigPagamento | null | undefined,
  mensagem: string,
): string | null {
  return montarLinkWhatsApp(whatsappComprovanteDoOrganizador(config), mensagem);
}

/** Mensagem padrão do comprovante: nome do passageiro, excursão e valor. */
export function mensagemComprovante({
  nomePassageiro,
  excursaoTitulo,
  dataSaida,
  valor,
}: {
  nomePassageiro: string;
  excursaoTitulo: string;
  dataSaida: string;
  valor: number;
}): string {
  return [
    "Olá! Vou enviar o comprovante de pagamento da minha reserva.",
    `Passageiro: ${nomePassageiro}.`,
    `Excursão: "${excursaoTitulo}" — saída em ${formatDate(dataSaida)}.`,
    `Valor: ${formatCurrency(valor)}.`,
    "Comprovante em anexo. Obrigado!",
  ].join("\n");
}

/** Normaliza um tipo de chave Pix lido de dados antigos/inválidos. */
export function normalizarTipoChavePix(value: unknown): TipoChavePix | undefined {
  return TIPOS_CHAVE_PIX.includes(value as TipoChavePix)
    ? (value as TipoChavePix)
    : undefined;
}
