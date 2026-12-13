"use client";

import { useEffect, useMemo, useState } from "react";

import { isFirebaseConfigured } from "@/lib/firebase";
import {
  getExcursaoBySlug,
  listPassageiros,
  mensagemErroConsulta,
  mensagemTimeoutConsulta,
  subscribeExcursoes,
  subscribePassageiros,
  TIMEOUT_CONSULTA_MS,
} from "@/services/firestore";
import type { Excursao, Passageiro } from "@/types";

export interface ReservaPublicaData {
  excursao: Excursao | null;
  passageiros: Passageiro[];
  totalPagantes: number;
  vagasRestantes: number;
  carregando: boolean;
  naoEncontrada: boolean;
  erro: string | null;
}

/**
 * Carrega a excursão pública pelo slug e mantém a ocupação de vagas em tempo
 * real (a página fica aberta enquanto o passageiro preenche o formulário).
 *
 * Além do `onSnapshot`, faz uma leitura direta com `getDocs` para não ficar
 * presa esperando o stream em redes móveis/túneis. Um timeout de 6 segundos
 * garante que a tela saia do "carregando" e mostre o erro real.
 */
export function useReservaPublica(slug: string): ReservaPublicaData {
  const [excursao, setExcursao] = useState<Excursao | null>(null);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [naoEncontrada, setNaoEncontrada] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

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
    setPassageiros([]);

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
          const encontrada =
            lista.find((item) => item.slug === slug) ?? null;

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

  useEffect(() => {
    if (!excursao?.id) {
      setPassageiros([]);
      return;
    }

    const excursaoId = excursao.id;
    let ativo = true;

    const aplicar = (lista: Passageiro[]) => {
      if (!ativo) return;
      setPassageiros(lista);
    };

    let unsubscribe = () => {};
    try {
      unsubscribe = subscribePassageiros(excursaoId, aplicar, (error) => {
        // A excursão já está visível; mantemos a última ocupação conhecida.
        console.warn("Falha ao acompanhar passageiros em tempo real:", error);
      });
    } catch (error) {
      console.warn("Falha ao assinar passageiros:", error);
    }

    // Fallback direto para a contagem de vagas não ficar zerada enquanto o
    // stream tenta conectar em rede móvel.
    void listPassageiros(excursaoId)
      .then(aplicar)
      .catch((error) => {
        console.warn("Falha na leitura direta de passageiros:", error);
      });

    return () => {
      ativo = false;
      unsubscribe();
    };
  }, [excursao?.id]);

  const totalPagantes = useMemo(
    () =>
      passageiros.filter(
        (passageiro) => passageiro.tipoPassageiro === "pagante",
      ).length,
    [passageiros],
  );

  const vagasRestantes = excursao
    ? Math.max(0, excursao.vagasPagantes - totalPagantes)
    : 0;

  return {
    excursao,
    passageiros,
    totalPagantes,
    vagasRestantes,
    carregando,
    naoEncontrada,
    erro,
  };
}
