import { formatCurrency, formatDate } from "@/lib/format";
import {
  TIPO_PASSAGEIRO_LABEL,
  type Excursao,
  type PontoEmbarque,
  type TipoPassageiro,
} from "@/types";

export function apenasDigitos(value: string): string {
  return value.replace(/\D/g, "");
}

/** Valida o CPF brasileiro (11 dígitos + dígitos verificadores). */
export function validarCpf(value: string): boolean {
  const digitos = apenasDigitos(value);

  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) {
    return false;
  }

  const calcularDigito = (tamanho: number): number => {
    let soma = 0;
    for (let indice = 0; indice < tamanho; indice += 1) {
      soma += Number(digitos[indice]) * (tamanho + 1 - indice);
    }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };

  return (
    calcularDigito(9) === Number(digitos[9]) &&
    calcularDigito(10) === Number(digitos[10])
  );
}

export function normalizarDocumento(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function telefoneComPais(telefone: string): string {
  const digitos = apenasDigitos(telefone);
  if (digitos.startsWith("55") && digitos.length >= 12) {
    return digitos;
  }
  return `55${digitos}`;
}

export interface PassageiroWhatsApp {
  nome: string;
  tipoPassageiro: TipoPassageiro;
}

interface WhatsAppOrganizadorParams {
  excursao: Pick<Excursao, "titulo" | "destino" | "dataSaida" | "valorPassagem">;
  passageiros: PassageiroWhatsApp[];
  ponto: Pick<PontoEmbarque, "nome" | "horario">;
}

/**
 * Monta um link para o WhatsApp do organizador com uma mensagem livre.
 * `telefoneOverride` (ex.: `configPagamento.whatsappComprovante`) tem
 * precedência sobre a variável global `NEXT_PUBLIC_WHATSAPP_ORGANIZADOR`.
 */
export function buildWhatsAppOrganizadorComMensagem(
  mensagem: string,
  telefoneOverride?: string | null,
): string | null {
  const organizador = apenasDigitos(
    telefoneOverride ?? process.env.NEXT_PUBLIC_WHATSAPP_ORGANIZADOR ?? "",
  );

  if (!organizador) {
    return null;
  }

  return `https://wa.me/${telefoneComPais(organizador)}?text=${encodeURIComponent(
    mensagem,
  )}`;
}

/**
 * Abre uma conversa com o organizador já com a mensagem do pré-cadastro.
 * O passageiro usa esse link para anexar o comprovante do sinal.
 */
export function buildWhatsAppOrganizadorUrl(
  {
    excursao,
    passageiros,
    ponto,
  }: WhatsAppOrganizadorParams,
  telefoneOverride?: string | null,
): string | null {
  const nomes = passageiros
    .map((passageiro) => {
      const tipo = TIPO_PASSAGEIRO_LABEL[passageiro.tipoPassageiro];
      return `${passageiro.nome} (${tipo})`;
    })
    .join(", ");

  const tipos = Array.from(
    new Set(
      passageiros.map(
        (passageiro) => TIPO_PASSAGEIRO_LABEL[passageiro.tipoPassageiro],
      ),
    ),
  ).join(" + ");

  const mensagem = [
    `Olá! Acabei de fazer o pré-cadastro na excursão "${excursao.titulo}".`,
    `Destino: ${excursao.destino} — saída em ${formatDate(excursao.dataSaida)}.`,
    `Passageiro(s): ${nomes}.`,
    `Ponto de embarque: ${ponto.nome} — ${ponto.horario}.`,
    `Tipo de vaga: ${tipos}.`,
    `Valor da passagem por pagante: ${formatCurrency(excursao.valorPassagem)}.`,
    "Vou enviar o comprovante do sinal por aqui. Obrigado!",
  ].join("\n");

  return buildWhatsAppOrganizadorComMensagem(mensagem, telefoneOverride);
}
