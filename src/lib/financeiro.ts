import type { CustosExcursao } from "@/types";

/** Resultado do cálculo de ponto de equilíbrio em pacotes vendidos. */
export interface ProjecaoPacotes {
  /** Soma de frete, guia, hospedagem e extras. */
  custosFixos: number;
  /** Custo variável por passageiro/pacote. */
  custoVariavelPorPacote: number;
  /** valorPacote - custoVariavelPorPacote. */
  margemPorPacote: number;
  /**
   * Quantidade mínima de pacotes para cobrir os custos fixos, arredondada
   * para cima. `null` quando o valor do pacote não cobre o custo variável.
   */
  minimoPacotes: number | null;
  vagasPagantes: number;
  /** Lucro se todas as vagas pagantes forem vendidas. */
  lucroProjetadoNaLotacao: number;
  /** Indica se a margem de cada pacote é positiva. */
  valorCobreCustoVariavel: boolean;
  /** Indica que o mínimo necessário ultrapassa as vagas disponíveis. */
  excedeVagas: boolean;
}

function valorSeguro(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function arredondarMoeda(value: number): number {
  return Math.round((valorSeguro(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Calcula a quantidade mínima de pacotes vendidos para cobrir os custos da
 * excursão:
 *
 *   mínimo = ceil(custosFixos / (valorPacote - custoVariavelPorPacote))
 *
 * Casos tratados:
 * - sem custos fixos → 0 pacotes;
 * - valor do pacote menor/igual ao custo variável → `null` (não fecha a conta);
 * - mínimo acima das vagas → `excedeVagas = true`.
 */
export function calcularProjecaoPacotes({
  valorPacote,
  vagasPagantes,
  custos,
}: {
  valorPacote: number;
  vagasPagantes: number;
  custos: CustosExcursao;
}): ProjecaoPacotes {
  const custosFixos = arredondarMoeda(
    valorSeguro(custos.frete) +
      valorSeguro(custos.guia) +
      valorSeguro(custos.hospedagem) +
      valorSeguro(custos.extras),
  );
  const custoVariavelPorPacote = arredondarMoeda(
    Math.max(0, valorSeguro(custos.taxasVariaveisPorPassageiro)),
  );
  const preco = Math.max(0, valorSeguro(valorPacote));
  const capacidade = Math.max(0, Math.floor(valorSeguro(vagasPagantes)));

  const margemPorPacote = arredondarMoeda(preco - custoVariavelPorPacote);
  const valorCobreCustoVariavel = margemPorPacote > 0;

  let minimoPacotes: number | null;
  if (custosFixos <= 0) {
    minimoPacotes = 0;
  } else if (!valorCobreCustoVariavel) {
    minimoPacotes = null;
  } else {
    minimoPacotes = Math.ceil(custosFixos / margemPorPacote);
  }

  return {
    custosFixos,
    custoVariavelPorPacote,
    margemPorPacote,
    minimoPacotes,
    vagasPagantes: capacidade,
    lucroProjetadoNaLotacao: arredondarMoeda(
      margemPorPacote * capacidade - custosFixos,
    ),
    valorCobreCustoVariavel,
    excedeVagas: minimoPacotes !== null && minimoPacotes > capacidade,
  };
}
