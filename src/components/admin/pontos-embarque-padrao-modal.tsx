"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  CircleCheck,
  LoaderCircle,
  MapPin,
  Plus,
  Pencil,
  Save,
  Trash2,
  X,
} from "lucide-react";

import {
  btnPrimary,
  btnSecondary,
  Field,
  inputClass,
} from "@/components/admin/ui";
import { updateOrganizador } from "@/services/firestore";
import { novoId } from "@/lib/admin";
import { type PontoEmbarqueSalvo } from "@/types";

/**
 * Modal do painel (/admin) para o organizador cadastrar, editar e remover
 * pontos de embarque padrão (reutilizáveis ao criar/editar excursões).
 * Gravado em `organizadores/{uid}.pontosEmbarquePadrao`, com isolamento estrito
 * por `organizadorId`.
 *
 * Renderiza fora da hierarquia do painel (`createPortal(..., document.body)`)
 * para evitar conflitos de `overflow`, `transform`, `z-index` ou containers
 * pais (como o cabeçalho sticky do /admin). Estrutura: overlay travado
 * centralizado, cartão com altura limitada (88vh), cabeçalho visível, corpo
 * rolável e rodapé fixo com Cancelar/Salvar sempre acessíveis.
 */
export function PontosEmbarquePadraoModal({
  organizador,
  onClose,
  onSalvo,
}: {
  organizador: { uid: string; pontosEmbarquePadrao?: PontoEmbarqueSalvo[] };
  onClose: () => void;
  onSalvo?: (pontos: PontoEmbarqueSalvo[]) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [pontos, setPontos] = useState<PontoEmbarqueSalvo[]>(
    organizador.pontosEmbarquePadrao ?? [],
  );
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Formulário de criação/edição inline: id do ponto sendo editado ou null.
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [novoNome, setNovoNome] = useState("");
  const [novoHorario, setNovoHorario] = useState("");
  const [novaReferencia, setNovaReferencia] = useState("");
  /** Referência ao corpo rolável do modal para fazer scroll ao topo ao exibir erros. */
  const corpoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      setMounted(false);
    };
  }, []);

  useEffect(() => {
    if (!salvo) {
      return;
    }
    const timer = window.setTimeout(() => onClose(), 1200);
    return () => window.clearTimeout(timer);
  }, [salvo, onClose]);

  // Fecha com ESC e trava o scroll do body enquanto o modal está aberto.
  useEffect(() => {
    if (!mounted) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mounted, onClose]);

  // Preenche o formulário com os dados de um ponto existente para edição.
  useEffect(() => {
    if (editandoId) {
      const ponto = pontos.find((p) => p.id === editandoId);
      if (ponto) {
        setNovoNome(ponto.nome);
        setNovoHorario(ponto.horarioPadrao ?? "");
        setNovaReferencia(ponto.referencia ?? "");
      } else {
        setEditandoId(null);
      }
    } else {
      setNovoNome("");
      setNovoHorario("");
      setNovaReferencia("");
    }
  }, [editandoId, pontos]);

  /** Rola o corpo do modal para o topo para garantir que o erro fique visível. */
  const rolarParaTopo = useCallback(() => {
    if (corpoRef.current) {
      corpoRef.current.scrollTop = 0;
    }
  }, []);

  function adicionarPonto() {
    if (!novoNome.trim()) {
      setErro("Informe o nome do ponto de embarque.");
      rolarParaTopo();
      return;
    }

    const existente = pontos.find(
      (p) => p.nome.toLowerCase() === novoNome.trim().toLowerCase(),
    );
    if (existente) {
      setErro("Já existe um ponto com este nome.");
      rolarParaTopo();
      return;
    }

    setPontos((atual) => [
      ...atual,
      {
        id: novoId("ponto-padrao"),
        nome: novoNome.trim(),
        referencia: novaReferencia.trim() || undefined,
        horarioPadrao: novoHorario.trim() || undefined,
      },
    ]);
    setNovoNome("");
    setNovoHorario("");
    setNovaReferencia("");
    setEditandoId(null);
    setErro(null);
  }

  function atualizarPontoEditado() {
    if (!editandoId) {
      return;
    }
    if (!novoNome.trim()) {
      setErro("Informe o nome do ponto de embarque.");
      rolarParaTopo();
      return;
    }

    const duplicado = pontos.find(
      (p) =>
        p.id !== editandoId &&
        p.nome.toLowerCase() === novoNome.trim().toLowerCase(),
    );
    if (duplicado) {
      setErro("Já existe um ponto com este nome.");
      rolarParaTopo();
      return;
    }

    setPontos((atual) =>
      atual.map((p) => {
        if (p.id !== editandoId) {
          return p;
        }
        return {
          ...p,
          nome: novoNome.trim(),
          referencia: novaReferencia.trim() || undefined,
          horarioPadrao: novoHorario.trim() || undefined,
        };
      }),
    );
    setEditandoId(null);
    setNovoNome("");
    setNovoHorario("");
    setNovaReferencia("");
    setErro(null);
  }

  function editarPonto(id: string) {
    setEditandoId(id);
    setErro(null);
  }

  function cancelarEdicao() {
    setEditandoId(null);
    setNovoNome("");
    setNovoHorario("");
    setNovaReferencia("");
    setErro(null);
  }

  function removerPonto(id: string) {
    if (!window.confirm("Remover este ponto de embarque padrão?")) {
      return;
    }
    setPontos((atual) => atual.filter((p) => p.id !== id));
    if (editandoId === id) {
      setEditandoId(null);
    }
  }

  async function handleSalvar(event?: React.SyntheticEvent) {
    if (event) {
      event.preventDefault();
    }
    setErro(null);

    setSalvando(true);
    try {
      await updateOrganizador(organizador.uid, {
        pontosEmbarquePadrao: pontos,
      });
      onSalvo?.(pontos);
      setSalvo(true);
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar os pontos de embarque.",
      );
      rolarParaTopo();
    } finally {
      setSalvando(false);
    }
  }

  if (!mounted) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-black/65 p-4 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pontos de embarque padrão"
        className="w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900"
      >
        {/* Cabeçalho (sempre visível) */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5 shrink-0 dark:border-white/10">
          <div>
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
              Pontos de embarque padrão
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Cadastre pontos que podem ser reaplicados rapidamente ao criar
              ou editar uma excursão.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Fechar"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div ref={corpoRef} className="overflow-y-auto flex-1 min-h-0 px-6 py-5">
          <form id="form-pontos-embarque-padrao" onSubmit={handleSalvar} className="space-y-5">
            {erro ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200"
              >
                {erro}
              </div>
            ) : null}

            {salvo ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300"
              >
                <CircleCheck className="size-4 shrink-0" />
                Pontos salvos! Eles estarão disponíveis ao criar ou editar excursões.
              </div>
            ) : null}

            {/* Formulário de cadastro/edição de ponto */}
            <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-white/10 dark:bg-white/[0.02]">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                {editandoId ? (
                  <>
                    <Plus className="size-4" />
                    Editando ponto
                  </>
                ) : (
                  <>
                    <Plus className="size-4" />
                    Novo ponto de embarque
                  </>
                )}
              </h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Field label="Nome">
                  <input
                    className={inputClass}
                    value={novoNome}
                    onChange={(event) => setNovoNome(event.target.value)}
                    placeholder="Centro — Av. Borges de Medeiros"
                    required
                  />
                </Field>
                <Field label="Horário padrão (HH:mm)">
                  <input
                    type="time"
                    className={inputClass}
                    value={novoHorario}
                    onChange={(event) => setNovoHorario(event.target.value)}
                    placeholder="06:30"
                  />
                </Field>
                <Field label="Referência (opcional)">
                  <input
                    className={inputClass}
                    value={novaReferencia}
                    onChange={(event) => setNovaReferencia(event.target.value)}
                    placeholder="Em frente à rodoviária"
                  />
                </Field>
              </div>
              <div className="mt-3 flex items-center gap-2">
                {editandoId ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void atualizarPontoEditado()}
                      disabled={salvando}
                      className={btnPrimary}
                    >
                      {salvando ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <Save className="size-3.5" />
                      )}
                      Salvar alterações
                    </button>
                    <button
                      type="button"
                      onClick={cancelarEdicao}
                      className={btnSecondary}
                    >
                      Cancelar edição
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={adicionarPonto}
                      disabled={salvando}
                      className={btnPrimary}
                    >
                      {salvando ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <Plus className="size-3.5" />
                      )}
                      Adicionar ponto
                    </button>
                  </>
                )}
              </div>
            </section>

            {/* Lista de pontos salvos */}
            <section className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <MapPin className="size-4" />
                  Pontos cadastrados ({pontos.length})
                </h3>
                {pontos.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSalvar}
                    disabled={salvando || salvo}
                    className={btnSecondary}
                  >
                    {salvando ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : salvo ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Save className="size-3.5" />
                    )}
                    {salvo ? "Salvo!" : "Salvar lista"}
                  </button>
                )}
              </div>

              {pontos.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500 dark:border-white/15 dark:text-slate-400">
                  Nenhum ponto de embarque padrão cadastrado ainda.
                </p>
              ) : (
                <div className="space-y-2">
                  {pontos.map((ponto) => {
                    const editando = editandoId === ponto.id;
                    return (
                      <div
                        key={ponto.id}
                        className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 dark:border-white/10 ${
                          editando
                            ? "bg-slate-50/60 border-orange-300 dark:bg-white/[0.03] dark:border-orange-400/30"
                            : ""
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                              editando
                                ? "bg-orange-100 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300"
                                : "bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300"
                            }`}
                          >
                            {ponto.nome}
                          </span>
                          {ponto.referencia ? (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {ponto.referencia}
                            </span>
                          ) : null}
                          {ponto.horarioPadrao ? (
                            <span
                              className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
                            >
                              {ponto.horarioPadrao}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void editarPonto(ponto.id)}
                            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                            aria-label={`Editar ${ponto.nome}`}
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void removerPonto(ponto.id)}
                            className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-400/10"
                            aria-label={`Remover ${ponto.nome}`}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                        {editando ? (
                          <div className="mt-2 sm:mt-0 grid gap-2 sm:grid-cols-3 w-full sm:w-auto">
                            <input
                              className={inputClass}
                              value={novoNome}
                              onChange={(event) =>
                                setNovoNome(event.target.value)
                              }
                              placeholder="Nome do ponto"
                              required
                              autoFocus
                            />
                            <input
                              type="time"
                              className={inputClass}
                              value={novoHorario}
                              onChange={(event) =>
                                setNovoHorario(event.target.value)
                              }
                              placeholder="HH:mm"
                            />
                            <input
                              className={inputClass}
                              value={novaReferencia}
                              onChange={(event) =>
                                setNovaReferencia(event.target.value)
                              }
                              placeholder="Referência"
                            />
                            <div className="flex items-center gap-2 col-span-3 sm:col-span-3">
                              <button
                                type="button"
                                onClick={() => void atualizarPontoEditado()}
                                disabled={salvando}
                                className={btnPrimary}
                              >
                                {salvando ? (
                                  <LoaderCircle className="size-3.5 animate-spin" />
                                ) : (
                                  <Save className="size-3.5" />
                                )}
                                Salvar edição
                              </button>
                              <button
                                type="button"
                                onClick={cancelarEdicao}
                                className={btnSecondary}
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </form>
        </div>

        {/* Rodapé fixo com Cancelar e Salvar (sempre acessíveis) */}
        <div
          className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:flex-col-reverse sm:items-end sm:justify-end shrink-0 px-6 py-4 dark:border-white/10 dark:bg-slate-900/80"
        >
          {erro ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200 w-full sm:w-auto"
            >
              {erro}
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={salvando}
              className={btnSecondary}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-pontos-embarque-padrao"
              disabled={salvando || salvo}
              className={btnPrimary}
            >
              {salvando ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : salvo ? (
                <Check className="size-4" />
              ) : (
                <Save className="size-4" />
              )}
              {salvo ? "Salvo!" : "Salvar formas de pagamento"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
