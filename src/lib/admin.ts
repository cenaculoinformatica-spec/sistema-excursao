import { formatCurrency, formatDate } from "@/lib/format";
import type { Excursao, Passageiro } from "@/types";

const ORGANIZADOR_WHATSAPP = (
  process.env.NEXT_PUBLIC_WHATSAPP_ORGANIZADOR ?? ""
).replace(/\D/g, "");

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function novoId(prefixo: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefixo}-${crypto.randomUUID()}`;
  }

  return `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Calcula a idade em anos completos a partir de YYYY-MM-DD. */
export function calcularIdade(
  dataNascimento: string | null | undefined,
  referencia: Date = new Date(),
): number | null {
  if (!dataNascimento) {
    return null;
  }

  const partes = dataNascimento.split("-").map(Number);
  if (partes.length !== 3 || partes.some((parte) => Number.isNaN(parte))) {
    return null;
  }

  const [ano, mes, dia] = partes;
  const nascimento = new Date(ano, mes - 1, dia);

  let idade = referencia.getFullYear() - nascimento.getFullYear();
  const aniversarioAindaNaoChegou =
    referencia.getMonth() < nascimento.getMonth() ||
    (referencia.getMonth() === nascimento.getMonth() &&
      referencia.getDate() < nascimento.getDate());

  if (aniversarioAindaNaoChegou) {
    idade -= 1;
  }

  return idade >= 0 ? idade : null;
}

export function nomeQuarto(
  excursao: Pick<Excursao, "quartos">,
  quartoId: string | null,
): string {
  if (!quartoId) {
    return "—";
  }
  return (
    excursao.quartos.find((quarto) => quarto.id === quartoId)?.nome ?? "—"
  );
}

export function nomePonto(
  excursao: Pick<Excursao, "pontosEmbarque">,
  pontoId: string | null,
): string {
  if (!pontoId) {
    return "—";
  }
  return (
    excursao.pontosEmbarque.find((ponto) => ponto.id === pontoId)?.nome ?? "—"
  );
}

function telefoneComPais(telefone: string): string {
  const digitos = telefone.replace(/\D/g, "");
  if (digitos.startsWith("55") && digitos.length >= 12) {
    return digitos;
  }
  return `55${digitos}`;
}

interface WhatsAppParams {
  passageiro: Pick<Passageiro, "nome" | "telefone">;
  excursao: Pick<Excursao, "titulo" | "dataSaida">;
  saldo: number;
}

/**
 * Monta o link do WhatsApp para o telefone do passageiro. O número do
 * organizador (NEXT_PUBLIC_WHATSAPP_ORGANIZADOR) entra como contato de
 * fallback e também na assinatura da mensagem.
 */
export function buildWhatsAppUrl({
  passageiro,
  excursao,
  saldo,
}: WhatsAppParams): string | null {
  const telefonePassageiro = passageiro.telefone.replace(/\D/g, "");
  const destinatario =
    telefonePassageiro.length >= 10
      ? telefonePassageiro
      : ORGANIZADOR_WHATSAPP;

  if (!destinatario) {
    return null;
  }

  const organizador = ORGANIZADOR_WHATSAPP
    ? `\n\nOrganização: https://wa.me/${telefoneComPais(
        ORGANIZADOR_WHATSAPP,
      )}`
    : "";

  const mensagem =
    saldo > 0
      ? `Olá, ${passageiro.nome}! Tudo bem? Aqui é da organização da excursão "${
          excursao.titulo
        }" (${formatDate(excursao.dataSaida)}). Consta um saldo de ${formatCurrency(
          saldo,
        )} na sua reserva. Podemos combinar o pagamento?${organizador}`
      : `Olá, ${passageiro.nome}! Sua reserva para a excursão "${
          excursao.titulo
        }" (${formatDate(
          excursao.dataSaida,
        )}) está confirmada. Qualquer dúvida, estamos à disposição.${organizador}`;

  return `https://wa.me/${telefoneComPais(destinatario)}?text=${encodeURIComponent(
    mensagem,
  )}`;
}

export function iniciais(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toUpperCase())
    .join("");
}
