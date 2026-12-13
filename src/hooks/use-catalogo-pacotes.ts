"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { isFirebaseConfigured } from "@/lib/firebase";
import {
  contarPagantesPorExcursao,
  listExcursoes,
  mensagemErroConsulta,
  mensagemTimeoutConsulta,
  subscribeExcursoes,
  TIMEOUT_CONSULTA_MS,
} from "@/services/firestore";
import type { Excursao, MidiaExcursao, TipoViagem } from "@/types";

/**
 * Somente os campos que podem aparecer publicamente. Custos, observações,
 * mínimo de pacotes e demais dados internos ficam de fora do catálogo.
 */
export interface PacotePublico {
  id: string;
  titulo: string;
  destino: string;
  slug: string;
  tipoViagem: TipoViagem;
  dataSaida: string;
  dataRetorno: string | null;
  horarioSaida?: string;
  horarioRetorno?: string;
  valorPassagem: number;
  vagasPagantes: number;
  vagasRestantes: number;
  /** Primeira foto; se não houver, o primeiro vídeo; senão `null`. */
  capa: MidiaExcursao | null;
}

export interface CatalogoPacotesData {
  pacotes: PacotePublico[];
  /** `false` enquanto a contagem agregada de vagas não chegou. */
  vagasProntas: boolean;
  carregando: boolean;
  erro: string | null;
}

function toPacotePublico(
  excursao: Excursao,
  pagantes: number,
): PacotePublico {
  const capa =
    excursao.midias.find((midia) => midia.tipo === "imagem") ??
    excursao.midias[0] ??
    null;

  return {
    id: excursao.id,
    titulo: excursao.titulo,
    destino: excursao.destino,
    slug: excursao.slug,
    tipoViagem: excursao.tipoViagem,
    dataSaida: excursao.dataSaida,
    dataRetorno: excursao.dataRetorno,
    horarioSaida: excursao.horarioSaida,
    horarioRetorno: excursao.horarioRetorno,
    valorPassagem: excursao.valorPassagem,
    vagasPagantes: excursao.vagasPagantes,
    vagasRestantes: Math.max(0, excursao.vagasPagantes - pagantes),
    capa,
  };
}

/**
 * Lista as excursões publicadas (abertas ou lotadas) para o catálogo público.
 * Usa snapshot + leitura direta com timeout, como as demais telas, para não
 * ficar presa em redes móveis. As vagas usam contagem agregada: nenhum dado
 * pessoal de passageiro sai do Firestore.
 */
export function useCatalogoPacotes(): CatalogoPacotesData {
  const [excursoes, setExcursoes] = useState<Excursao[]>([]);
  const [pagantes, setPagantes] = useState<Map<string, number>>(new Map());
  const [vagasIds, setVagasIds] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setCarregando(false);
      return;
    }

    let ativo = true;
    let recebeuExcursoes = false;
    let ultimoErro: unknown = null;

    setCarregando(true);
    setErro(null);

    const concluir = () => {
      if (!ativo) return;
      recebeuExcursoes = true;
      setErro(null);
      setCarregando(false);
    };

    const falhar = (error: unknown) => {
      if (!ativo) return;
      ultimoErro = error;
      if (!recebeuExcursoes) {
        setErro(mensagemErroConsulta(error));
        setCarregando(false);
      }
    };

    const timeoutId = window.setTimeout(() => {
      if (!ativo || recebeuExcursoes) return;
      setErro(
        ultimoErro ? mensagemErroConsulta(ultimoErro) : mensagemTimeoutConsulta(),
      );
      setCarregando(false);
    }, TIMEOUT_CONSULTA_MS);

    let unsubscribeExcursoes = () => {};

    try {
      unsubscribeExcursoes = subscribeExcursoes((lista) => {
        if (!ativo) return;
        setExcursoes(lista);
        concluir();
      }, falhar);
    } catch (error) {
      falhar(error);
    }

    void listExcursoes({ limite: 100 })
      .then((lista) => {
        if (!ativo) return;
        setExcursoes(lista);
        concluir();
      })
      .catch(falhar);

    return () => {
      ativo = false;
      window.clearTimeout(timeoutId);
      unsubscribeExcursoes();
    };
  }, []);

  const idsPublicos = useMemo(
    () =>
      excursoes
        .filter((excursao) => excursao.status !== "concluida")
        .map((excursao) => excursao.id)
        .sort()
        .join(","),
    [excursoes],
  );

  const atualizarVagas = useCallback(() => {
    if (!isFirebaseConfigured || !idsPublicos) {
      setVagasIds(idsPublicos);
      return;
    }

    void contarPagantesPorExcursao(idsPublicos.split(","))
      .then((contagens) => {
        setPagantes(contagens);
        setVagasIds(idsPublicos);
      })
      .catch((error) => {
        console.warn("Falha ao atualizar vagas do catálogo:", error);
      });
  }, [idsPublicos]);

  useEffect(() => {
    atualizarVagas();

    const aoFocar = () => atualizarVagas();
    const aoVoltar = () => {
      if (document.visibilityState === "visible") {
        atualizarVagas();
      }
    };

    window.addEventListener("focus", aoFocar);
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      window.removeEventListener("focus", aoFocar);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [atualizarVagas]);

  const pacotes = useMemo(
    () =>
      excursoes
        .filter((excursao) => excursao.status !== "concluida")
        .sort((a, b) => (a.dataSaida || "").localeCompare(b.dataSaida || ""))
        .map((excursao) =>
          toPacotePublico(excursao, pagantes.get(excursao.id) ?? 0),
        ),
    [excursoes, pagantes],
  );

  const vagasProntas = vagasIds === idsPublicos;

  return { pacotes, vagasProntas, carregando, erro };
}
