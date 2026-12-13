import type { CustosExcursao } from "@/types";

/** Resultado do cálculo de ponto de equilíbrio em pacotes vendidos. */
export interface ProjecaoPacotes {
  /** Soma de frete, guia, hospedagem e extras. */
  custosFixos: number;
  /** Orçamento variável total da excursão. */
  custoVariavelTotal: number;
  /** Custo variável por passageiro (total ÷ vagas). */
  custoVariavelPorPacote: number;
  /** valorPacote - custoVariavelPorPacote. */
  margemPorPacote: number;
  /**
   * Quantidade mínima de passageiros pagantes para cobrir os custos fixos,
   * arredondada para cima. `null` quando o valor do pacote não cobre o custo
   * variável unitário.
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
 * Calcula a quantidade mínima de passageiros pagantes/pacotes vendidos para
 * cobrir os custos da excursão.
 *
 * O campo `taxasVariaveisPorPassageiro` guarda o **orçamento variável total**
 * da excursão (nome mantido por compatibilidade). O custo unitário é obtido
 * dividindo esse total pela quantidade de vagas pagantes:
 *
 *   custoUnitário = custoVariavelTotal / vagas
 *   mínimo = ceil(custosFixos / (valorPacote - custoUnitário))
 *
 * Casos tratados:
 * - sem custos fixos → 0 pacotes;
 * - valor do pacote menor/igual ao custo unitário → `null` (não fecha a conta);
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
  const custoVariavelTotal = arredondarMoeda(
    Math.max(0, valorSeguro(custos.taxasVariaveisPorPassageiro)),
  );
  const preco = Math.max(0, valorSeguro(valorPacote));
  const capacidade = Math.max(0, Math.floor(valorSeguro(vagasPagantes)));

  // Sem vagas ainda não há como ratear; usamos 0 para não disparar um falso
  // aviso de margem negativa enquanto o formulário está sendo preenchido.
  const custoVariavelPorPacote =
    capacidade > 0 ? arredondarMoeda(custoVariavelTotal / capacidade) : 0;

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
    custoVariavelTotal,
    custoVariavelPorPacote,
    margemPorPacote,
    minimoPacotes,
    vagasPagantes: capacidade,
    lucroProjetadoNaLotacao: arredondarMoeda(
      preco * capacidade - custoVariavelTotal - custosFixos,
    ),
    valorCobreCustoVariavel,
    excedeVagas: minimoPacotes !== null && minimoPacotes > capacidade,
  };
}
