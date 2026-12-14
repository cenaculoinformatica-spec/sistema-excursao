import { formatDate } from "@/lib/format";

/**
 * Código curto do bilhete, derivado do ID da reserva (ex.: "IAF-OQY").
 * Determinístico: o mesmo ID sempre gera o mesmo código.
 */
export function codigoBilhete(reservaId: string): string {
  const limpo = reservaId.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const base = `${limpo}RC00000`.slice(0, 6);
  return `${base.slice(0, 3)}-${base.slice(3)}`;
}

/** URL absoluta da página pública da passagem digital. */
export function linkPassagem(reservaId: string): string {
  return `${window.location.origin}/passagem/${reservaId}`;
}

/** URL para a qual o QR Code da passagem aponta (validação no check-in). */
export function linkCheckinTicket(
  excursaoId: string,
  reservaId: string,
): string {
  return `${window.location.origin}/checkin/${excursaoId}?ticket=${encodeURIComponent(
    reservaId,
  )}`;
}

export interface TicketLido {
  /** ID da excursão extraído da URL lida, quando houver. */
  excursaoId: string | null;
  /** ID da reserva (ticket). */
  ticket: string | null;
}

/**
 * Interpreta o texto lido pelo scanner de QR Code: aceita a URL completa
 * `/checkin/[excursaoId]?ticket=[reservaId]` ou apenas o ID da reserva puro.
 */
export function extrairTicketDoTexto(texto: string): TicketLido {
  const bruto = texto.trim();

  if (!bruto) {
    return { excursaoId: null, ticket: null };
  }

  try {
    const url = new URL(bruto);
    const ticket = url.searchParams.get("ticket");

    if (ticket) {
      const partes = url.pathname.split("/").filter(Boolean);
      const excursaoId =
        partes[0] === "checkin" ? (partes[1] ?? null) : null;
      return { excursaoId, ticket };
    }
  } catch {
    // Não é uma URL: cai no caso de texto puro abaixo.
  }

  return { excursaoId: null, ticket: bruto };
}

function telefoneComPais(telefone: string): string {
  const digitos = telefone.replace(/\D/g, "");
  if (digitos.startsWith("55") && digitos.length >= 12) {
    return digitos;
  }
  return `55${digitos}`;
}

interface WhatsAppPassagemParams {
  telefone: string;
  nomePassageiro: string;
  excursaoTitulo: string;
  dataSaida: string;
  linkPassagem: string;
}

/**
 * Monta o link `wa.me/<telefone do passageiro>` com a mensagem contendo o
 * link da passagem digital. Retorna `null` se o telefone for inválido.
 */
export function buildWhatsAppPassagemUrl({
  telefone,
  nomePassageiro,
  excursaoTitulo,
  dataSaida,
  linkPassagem: link,
}: WhatsAppPassagemParams): string | null {
  const digitos = telefone.replace(/\D/g, "");

  if (digitos.length < 10) {
    return null;
  }

  const mensagem = [
    `Olá, ${nomePassageiro}! 👋`,
    `Aqui está a sua Passagem Digital (cartão de embarque) da excursão "${excursaoTitulo}" — ${formatDate(
      dataSaida,
    )}:`,
    "",
    link,
    "",
    "Apresente o QR Code no momento do embarque. Boa viagem! 🚌",
  ].join("\n");

  return `https://wa.me/${telefoneComPais(
    digitos,
  )}?text=${encodeURIComponent(mensagem)}`;
}
