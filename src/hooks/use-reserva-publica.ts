"use client";

import { useCallback, useEffect, useState } from "react";

import { isFirebaseConfigured } from "@/lib/firebase";
import {
  contarPagantesPorExcursao,
  getExcursaoBySlug,
  getOrganizadorById,
  mensagemErroConsulta,
  mensagemTimeoutConsulta,
  subscribeExcursoes,
  TIMEOUT_CONSULTA_MS,
} from "@/services/firestore";
import type { Excursao, Organizacao } from "@/types";

/** Intervalo de atualização das vagas enquanto a página fica aberta. */
const INTERVALO_VAGAS_MS = 20000;

export interface ReservaPublicaData {
  excursao: Excursao | null;
  /** Perfil público do organizador dono da excursão (nome da agência). */
  organizador: Organizacao | null;
  totalPagantes: number;
  vagasRestantes: number;
  carregando: boolean;
  naoEncontrada: boolean;
  erro: string | null;
  /** Força a recontagem de vagas (ex.: após concluir o pré-cadastro). */
  atualizarVagas: () => void;
}

/**
 * Carrega a excursão pública pelo slug e mantém a ocupação de vagas atualizada
 * (a página fica aberta enquanto o passageiro preenche o formulário).
 *
 * As vagas vêm de uma contagem agregada no Firestore, sem baixar dados
 * pessoais de passageiros para o navegador do visitante.
 *
 * Além do `onSnapshot`, faz uma leitura direta com `getDocs` para não ficar
 * presa esperando o stream em redes móveis/túneis. Um timeout de 6 segundos
 * garante que a tela saia do "carregando" e mostre o erro real.
 */
export function useReservaPublica(slug: string): ReservaPublicaData {
  const [excursao, setExcursao] = useState<Excursao | null>(null);
  const [organizador, setOrganizador] = useState<Organizacao | null>(null);
  const [totalPagantes, setTotalPagantes] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [naoEncontrada, setNaoEncontrada] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Carrega o perfil público do organizador dono da excursão (nome da agência).
  useEffect(() => {
    if (!isFirebaseConfigured || !excursao?.organizadorId) {
      setOrganizador(null);
      return;
    }

    let ativo = true;
    void getOrganizadorById(excursao.organizadorId)
      .then((dados) => {
        if (ativo) setOrganizador(dados);
      })
      .catch(() => {
        // Nome da agência é complementar; a página funciona sem ele.
      });

    return () => {
      ativo = false;
    };
  }, [excursao?.organizadorId]);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setCarregando(false);
      return;
    }

    let ativo = true;
    let recebeuDados = false;
    let ultimoErro: unknown = null;

    setCarregando(true);
    setErro(null);
    setNaoEncontrada(false);
    setExcursao(null);
    setTotalPagantes(0);

    const concluir = () => {
      if (!ativo) return;
      recebeuDados = true;
      setErro(null);
      setCarregando(false);
    };

    const falhar = (error: unknown) => {
      if (!ativo) return;
      ultimoErro = error;
      // Só bloqueia a tela se nenhum dado chegou; erros posteriores do
      // stream não devem derrubar uma excursão já carregada.
      if (!recebeuDados) {
        setErro(mensagemErroConsulta(error));
        setCarregando(false);
      }
    };

    const timeoutId = window.setTimeout(() => {
      if (!ativo || recebeuDados) return;
      setErro(
        ultimoErro ? mensagemErroConsulta(ultimoErro) : mensagemTimeoutConsulta(),
      );
      setCarregando(false);
    }, TIMEOUT_CONSULTA_MS);

    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeExcursoes(
        (lista) => {
          if (!ativo) return;
          // Só excursões com organizadorId válido (não órfãs) são reserváveis.
          const encontrada =
            lista.find(
              (item) => item.slug === slug && item.organizadorId.length > 0,
            ) ?? null;

          setExcursao(encontrada);
          setNaoEncontrada(!encontrada);
          concluir();
        },
        falhar,
      );
    } catch (error) {
      falhar(error);
    }

    // Leitura inicial direta: responde mesmo quando o WebChannel está preso.
    void getExcursaoBySlug(slug)
      .then((encontrada) => {
        if (!ativo) return;
        setExcursao(encontrada);
        setNaoEncontrada(!encontrada);
        concluir();
      })
      .catch(falhar);

    return () => {
      ativo = false;
      window.clearTimeout(timeoutId);
      unsubscribe();
    };
  }, [slug]);

  const atualizarVagas = useCallback(() => {
    if (!isFirebaseConfigured || !excursao?.id) {
      return;
    }

    void contarPagantesPorExcursao([excursao.id])
      .then((contagens) => {
        const total = contagens.get(excursao.id);
        if (typeof total === "number") {
          setTotalPagantes(total);
        }
      })
      .catch((error) => {
        console.warn("Falha ao contar as vagas ocupadas:", error);
      });
  }, [excursao?.id]);

  useEffect(() => {
    atualizarVagas();

    const intervaloId = window.setInterval(atualizarVagas, INTERVALO_VAGAS_MS);
    const aoFocar = () => atualizarVagas();
    const aoVoltar = () => {
      if (document.visibilityState === "visible") {
        atualizarVagas();
      }
    };

    window.addEventListener("focus", aoFocar);
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      window.clearInterval(intervaloId);
      window.removeEventListener("focus", aoFocar);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [atualizarVagas]);

  const vagasRestantes = excursao
    ? Math.max(0, excursao.vagasPagantes - totalPagantes)
    : 0;

  return {
    excursao,
    organizador,
    totalPagantes,
    vagasRestantes,
    carregando,
    naoEncontrada,
    erro,
    atualizarVagas,
  };
}
