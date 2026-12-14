"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { isFirebaseConfigured } from "@/lib/firebase";
import {
  contarPagantesPorExcursao,
  getOrganizadorBySlug,
  listExcursoes,
  mensagemErroConsulta,
  mensagemTimeoutConsulta,
  subscribeExcursoes,
  TIMEOUT_CONSULTA_MS,
} from "@/services/firestore";
import type { Excursao, MidiaExcursao, Organizacao, TipoViagem } from "@/types";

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
  /** Nome da agência do organizador dono do pacote. */
  organizadorNome: string;
  /** Primeira foto; se não houver, o primeiro vídeo; senão `null`. */
  capa: MidiaExcursao | null;
}

export interface CatalogoPacotesData {
  pacotes: PacotePublico[];
  /** Organizador dono do catálogo quando a rota é /pacotes/[slug]. */
  organizador: Organizacao | null;
  /** `false` enquanto a contagem agregada de vagas não chegou. */
  vagasProntas: boolean;
  carregando: boolean;
  erro: string | null;
}

function toPacotePublico(
  excursao: Excursao,
  pagantes: number,
  organizadorNome: string,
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
    organizadorNome,
    capa,
  };
}

/**
 * Lista as excursões publicadas (abertas ou lotadas) para o catálogo público.
 *
 * - `/pacotes` (sem slug): **não lista nada** — o catálogo geral não existe
 *   mais; a tela orienta o visitante a usar o link enviado pelo organizador.
 * - `/pacotes/[organizadorSlug]`: apenas as excursões daquele organizador
 *   (`organizadorId == organizador.uid`, nunca órfãs).
 *
 * Usa snapshot + leitura direta com timeout, como as demais telas, para não
 * ficar presa em redes móveis. As vagas usam contagem agregada: nenhum dado
 * pessoal de passageiro sai do Firestore.
 */
export function useCatalogoPacotes(
  organizadorSlug?: string | null,
): CatalogoPacotesData {
  const [excursoes, setExcursoes] = useState<Excursao[]>([]);
  const [organizador, setOrganizador] = useState<Organizacao | null>(null);
  const [pagantes, setPagantes] = useState<Map<string, number>>(new Map());
  const [vagasIds, setVagasIds] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setCarregando(false);
      return;
    }

    // Sem slug (/pacotes geral): isolamento estrito — não carregamos excursões
    // de nenhum organizador; a listagem pública vive só em /pacotes/[slug].
    if (!organizadorSlug) {
      setOrganizador(null);
      setExcursoes([]);
      setErro(null);
      setCarregando(false);
      return;
    }

    let ativo = true;
    let recebeuExcursoes = false;
    let ultimoErro: unknown = null;
    let unsubscribeExcursoes = () => {};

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

    // Catálogo exclusivo de um organizador: /pacotes/[organizadorSlug].
    // Se o slug não existir, não lista nada (evita vazar outros tenants).
    void getOrganizadorBySlug(organizadorSlug)
      .then((dados) => {
        if (!ativo) return;
        setOrganizador(dados);
        if (!dados) {
          window.clearTimeout(timeoutId);
          setExcursoes([]);
          setCarregando(false);
          return;
        }

        // Isolamento estrito também no cliente: só excursões com
        // organizadorId válido e igual ao uid do dono do slug.
        const uid = dados.uid;
        const soDoDono = (lista: Excursao[]) =>
          lista.filter(
            (excursao) =>
              excursao.organizadorId.length > 0 &&
              excursao.organizadorId === uid,
          );

        try {
          unsubscribeExcursoes = subscribeExcursoes(
            (lista) => {
              if (!ativo) return;
              setExcursoes(soDoDono(lista));
              concluir();
            },
            falhar,
            uid,
          );
        } catch (error) {
          falhar(error);
        }

        void listExcursoes({ limite: 100 }, uid)
          .then((lista) => {
            if (!ativo) return;
            setExcursoes(soDoDono(lista));
            concluir();
          })
          .catch(falhar);
      })
      .catch(falhar);

    return () => {
      ativo = false;
      window.clearTimeout(timeoutId);
      unsubscribeExcursoes();
    };
  }, [organizadorSlug]);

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
          toPacotePublico(
            excursao,
            pagantes.get(excursao.id) ?? 0,
            organizador?.nomeAgencia ?? "",
          ),
        ),
    [excursoes, pagantes, organizador],
  );

  const vagasProntas = vagasIds === idsPublicos;

  return { pacotes, organizador, vagasProntas, carregando, erro };
}
