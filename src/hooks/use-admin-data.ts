"use client";

import { useEffect, useMemo, useState } from "react";

import { isFirebaseConfigured } from "@/lib/firebase";
import {
  calcularResumoFinanceiro,
  getExcursao,
  listExcursoes,
  listPassageiros,
  listReservas,
  mensagemErroConsulta,
  mensagemTimeoutConsulta,
  subscribeExcursao,
  subscribeExcursoes,
  subscribePassageiros,
  subscribeReservas,
  TIMEOUT_CONSULTA_MS,
} from "@/services/firestore";
import type {
  Excursao,
  Passageiro,
  Reserva,
  ResumoFinanceiro,
} from "@/types";

export interface AdminDashboardData {
  excursoes: Excursao[];
  passageiros: Passageiro[];
  reservas: Reserva[];
  carregando: boolean;
  erro: string | null;
}

export function useAdminDashboardData(): AdminDashboardData {
  const [excursoes, setExcursoes] = useState<Excursao[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setCarregando(false);
      return;
    }

    let ativo = true;
    let recebidos = 0;
    let recebeuAlgo = false;
    let ultimoErro: unknown = null;

    const concluir = () => {
      if (!ativo) return;
      recebeuAlgo = true;
      recebidos += 1;
      setErro(null);
      if (recebidos >= 3) {
        setCarregando(false);
      }
    };
    const falhar = (error: unknown) => {
      if (!ativo) return;
      ultimoErro = error;
      // Só troca a tela de carregamento por erro se nada chegou ainda. Se a
      // lista já apareceu, uma falha de stream não deve esconder os dados.
      if (!recebeuAlgo) {
        setErro(mensagemErroConsulta(error));
        setCarregando(false);
      }
    };

    const timeoutId = window.setTimeout(() => {
      if (!ativo || recebeuAlgo) return;
      setErro(
        ultimoErro ? mensagemErroConsulta(ultimoErro) : mensagemTimeoutConsulta(),
      );
      setCarregando(false);
    }, TIMEOUT_CONSULTA_MS);

    let unsubscribeExcursoes = () => {};
    let unsubscribePassageiros = () => {};
    let unsubscribeReservas = () => {};

    try {
      unsubscribeExcursoes = subscribeExcursoes((dados) => {
        if (!ativo) return;
        setExcursoes(dados);
        concluir();
      }, falhar);
      unsubscribePassageiros = subscribePassageiros(
        null,
        (dados) => {
          if (!ativo) return;
          setPassageiros(dados);
          concluir();
        },
        falhar,
      );
      unsubscribeReservas = subscribeReservas(
        null,
        (dados) => {
          if (!ativo) return;
          setReservas(dados);
          concluir();
        },
        falhar,
      );
    } catch (error) {
      falhar(error);
    }

    // Fallback de leitura direta: não depende do stream do WebChannel.
    void Promise.allSettled([
      listExcursoes({ limite: 100 }),
      listPassageiros(null),
      listReservas(null),
    ]).then(([excursoesResult, passageirosResult, reservasResult]) => {
      if (!ativo) return;

      if (excursoesResult.status === "fulfilled") {
        setExcursoes(excursoesResult.value);
        concluir();
      } else {
        falhar(excursoesResult.reason);
      }

      if (passageirosResult.status === "fulfilled") {
        setPassageiros(passageirosResult.value);
        concluir();
      } else {
        falhar(passageirosResult.reason);
      }

      if (reservasResult.status === "fulfilled") {
        setReservas(reservasResult.value);
        concluir();
      } else {
        falhar(reservasResult.reason);
      }
    });

    return () => {
      ativo = false;
      window.clearTimeout(timeoutId);
      unsubscribeExcursoes();
      unsubscribePassageiros();
      unsubscribeReservas();
    };
  }, []);

  return { excursoes, passageiros, reservas, carregando, erro };
}

export interface ExcursaoAdminData {
  excursao: Excursao | null;
  passageiros: Passageiro[];
  reservas: Reserva[];
  resumo: ResumoFinanceiro | null;
  carregando: boolean;
  naoEncontrada: boolean;
  erro: string | null;
}

export function useExcursaoAdminData(
  excursaoId: string,
): ExcursaoAdminData {
  const [excursao, setExcursao] = useState<Excursao | null>(null);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [naoEncontrada, setNaoEncontrada] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setCarregando(false);
      return;
    }

    let ativo = true;
    let recebidos = 0;
    let recebeuAlgo = false;
    let excursaoRecebida = false;
    let ultimoErro: unknown = null;

    const concluir = () => {
      if (!ativo) return;
      recebeuAlgo = true;
      recebidos += 1;
      setErro(null);
      if (recebidos >= 3) {
        setCarregando(false);
      }
    };
    const falharPrincipal = (error: unknown) => {
      if (!ativo) return;
      ultimoErro = error;
      // A excursão é o dado essencial da tela. Falhas nela bloqueiam; falhas
      // em passageiros/reservas mantêm a página com a última lista conhecida.
      if (!excursaoRecebida) {
        setErro(mensagemErroConsulta(error));
        setCarregando(false);
      }
    };
    const falharSecundario = (error: unknown) => {
      if (!ativo) return;
      ultimoErro = error;
      if (!recebeuAlgo) {
        setErro(mensagemErroConsulta(error));
        setCarregando(false);
      }
    };

    const timeoutId = window.setTimeout(() => {
      if (!ativo || excursaoRecebida) return;
      setErro(
        ultimoErro ? mensagemErroConsulta(ultimoErro) : mensagemTimeoutConsulta(),
      );
      setCarregando(false);
    }, TIMEOUT_CONSULTA_MS);

    let unsubscribeExcursao = () => {};
    let unsubscribePassageiros = () => {};
    let unsubscribeReservas = () => {};

    try {
      unsubscribeExcursao = subscribeExcursao(
        excursaoId,
        (dados) => {
          if (!ativo) return;
          excursaoRecebida = true;
          setExcursao(dados);
          setNaoEncontrada(!dados);
          concluir();
        },
        falharPrincipal,
      );
      unsubscribePassageiros = subscribePassageiros(
        excursaoId,
        (dados) => {
          if (!ativo) return;
          setPassageiros(dados);
          concluir();
        },
        falharSecundario,
      );
      unsubscribeReservas = subscribeReservas(
        excursaoId,
        (dados) => {
          if (!ativo) return;
          setReservas(dados);
          concluir();
        },
        falharSecundario,
      );
    } catch (error) {
      falharPrincipal(error);
    }

    // Fallback de leitura direta para o painel e o check-in não ficarem presos
    // quando o onSnapshot demora a conectar em 4G/túnel.
    void Promise.allSettled([
      getExcursao(excursaoId),
      listPassageiros(excursaoId),
      listReservas(excursaoId),
    ]).then(([excursaoResult, passageirosResult, reservasResult]) => {
      if (!ativo) return;

      if (excursaoResult.status === "fulfilled") {
        excursaoRecebida = true;
        setExcursao(excursaoResult.value);
        setNaoEncontrada(!excursaoResult.value);
        concluir();
      } else {
        falharPrincipal(excursaoResult.reason);
      }

      if (passageirosResult.status === "fulfilled") {
        setPassageiros(passageirosResult.value);
        concluir();
      } else {
        falharSecundario(passageirosResult.reason);
      }

      if (reservasResult.status === "fulfilled") {
        setReservas(reservasResult.value);
        concluir();
      } else {
        falharSecundario(reservasResult.reason);
      }
    });

    return () => {
      ativo = false;
      window.clearTimeout(timeoutId);
      unsubscribeExcursao();
      unsubscribePassageiros();
      unsubscribeReservas();
    };
  }, [excursaoId]);

  const resumo = useMemo(
    () =>
      excursao
        ? calcularResumoFinanceiro(excursao, passageiros, reservas)
        : null,
    [excursao, passageiros, reservas],
  );

  return {
    excursao,
    passageiros,
    reservas,
    resumo,
    carregando,
    naoEncontrada,
    erro,
  };
}
