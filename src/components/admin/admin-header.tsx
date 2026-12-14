"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  MapPin,
  Pencil,
  Wallet,
  X,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { ConfigPagamentoModal } from "@/components/admin/config-pagamento-modal";
import { PontosEmbarquePadraoModal } from "@/components/admin/pontos-embarque-padrao-modal";
import { inputClass } from "@/components/admin/ui";
import { LogoVamojunto } from "@/components/brand/logo-vamojunto";
import { copiarTexto } from "@/lib/share";
import { updateOrganizador } from "@/services/firestore";
import type { ConfigPagamento, PontoEmbarqueSalvo } from "@/types";

/**
 * Cabeçalho da área administrativa: mostra a conta Google logada, permite
 * editar rápido o nome da agência, copiar/abrir o catálogo exclusivo
 * (/pacotes/[slug]) e sair.
 */
export function AdminHeader() {
  const { user, organizador, carregando, sair } = useAuth();
  const router = useRouter();

  const [editandoAgencia, setEditandoAgencia] = useState(false);
  const [nomeAgencia, setNomeAgencia] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroEdicao, setErroEdicao] = useState<string | null>(null);
  const [linkCopiado, setLinkCopiado] = useState(false);
  const [modalPagamentoAberto, setModalPagamentoAberto] = useState(false);
  // Config de pagamento salva nesta sessão (o contexto de auth só recarrega
  // no próximo login, então mantemos a versão atualizada localmente).
  const [configPagamentoSalva, setConfigPagamentoSalva] =
    useState<ConfigPagamento | null>(null);
  const [modalPontosAberto, setModalPontosAberto] = useState(false);
  // Pontos de embarque padrão salvos nesta sessão.
  const [pontosEmbarquePadraoSalvos, setPontosEmbarquePadraoSalvos] =
    useState<PontoEmbarqueSalvo[]>([]);

  useEffect(() => {
    if (organizador) {
      setNomeAgencia(organizador.nomeAgencia);
    }
  }, [organizador]);

  useEffect(() => {
    if (!linkCopiado) {
      return;
    }
    const timer = window.setTimeout(() => setLinkCopiado(false), 3000);
    return () => window.clearTimeout(timer);
  }, [linkCopiado]);

  if (carregando || !user || !organizador) {
    return (
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl print:hidden dark:border-white/10 dark:bg-slate-950/80">
        <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <LogoVamojunto altura={40} />
          <LoaderCircle className="size-4 animate-spin text-slate-400" />
        </div>
      </header>
    );
  }

  const slug = organizador.slug;
  const linkCatalogo = `/pacotes/${slug}`;
  const uid = user.uid;

  async function handleSalvarAgencia() {
    const valor = nomeAgencia.trim();
    if (!valor) {
      setErroEdicao("Informe um nome para a agência.");
      return;
    }

    setSalvando(true);
    setErroEdicao(null);
    try {
      await updateOrganizador(uid, { nomeAgencia: valor });
      setEditandoAgencia(false);
    } catch (error) {
      setErroEdicao(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o nome da agência.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function handleCopiarCatalogo() {
    try {
      await copiarTexto(`${window.location.origin}${linkCatalogo}`);
      setLinkCopiado(true);
    } catch {
      setLinkCopiado(false);
    }
  }

  async function handleSair() {
    await sair();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl print:hidden dark:border-white/10 dark:bg-slate-950/80">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <LogoVamojunto altura={40} />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600 dark:text-orange-400">
              VamoJunto
            </p>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-950 dark:text-white">
              <LayoutDashboard className="size-3.5 text-slate-400" />
              {organizador.nomeAgencia} · Painel administrativo
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Conta Google logada */}
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-sm dark:border-white/10 dark:bg-white/5">
            {organizador.fotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={organizador.fotoUrl}
                alt=""
                className="size-7 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="grid size-7 place-items-center rounded-full bg-orange-100 text-[11px] font-bold text-orange-700 dark:bg-orange-400/15 dark:text-orange-300">
                {(organizador.nome || "?").slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="leading-tight">
              <p className="max-w-40 truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                {organizador.nome || user.email}
              </p>
              {/* Edição rápida do nome da agência */}
              {editandoAgencia ? (
                <div className="mt-1 flex items-center gap-1">
                  <input
                    className={`${inputClass} h-7 w-36 px-2 py-1 text-[11px]`}
                    value={nomeAgencia}
                    onChange={(event) => setNomeAgencia(event.target.value)}
                    aria-label="Nome da agência"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => void handleSalvarAgencia()}
                    disabled={salvando}
                    className="rounded-md p-1 text-emerald-600 transition hover:bg-emerald-50 disabled:opacity-50 dark:hover:bg-emerald-400/10"
                    aria-label="Salvar nome da agência"
                  >
                    {salvando ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <Check className="size-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditandoAgencia(false);
                      setErroEdicao(null);
                      setNomeAgencia(organizador.nomeAgencia);
                    }}
                    className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-white/10"
                    aria-label="Cancelar edição"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditandoAgencia(true)}
                  className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 transition hover:text-orange-600 dark:text-slate-400 dark:hover:text-orange-400"
                  title="Editar nome da agência"
                >
                  <Pencil className="size-3" />
                  editar agência
                </button>
              )}
            </div>
          </div>

          {erroEdicao ? (
            <p role="alert" className="w-full text-xs text-rose-600 dark:text-rose-400">
              {erroEdicao}
            </p>
          ) : null}

          {/* Formas de pagamento do organizador (aparecem na reserva pública) */}
          <button
            type="button"
            onClick={() => setModalPagamentoAberto(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            title="Configurar Pix, link de pagamento, dinheiro no embarque e condições exibidos aos passageiros"
          >
            <Wallet className="size-3.5" />
            Formas de Pagamento
          </button>

          {/* Catálogo exclusivo deste organizador */}
          <button
            type="button"
            onClick={() => void handleCopiarCatalogo()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            title={`Copiar link do seu catálogo: ${linkCatalogo}`}
          >
            {linkCopiado ? (
              <Check className="size-3.5 text-emerald-600" />
            ) : (
              <Copy className="size-3.5" />
            )}
            {linkCopiado ? "Copiado!" : "Meu catálogo"}
          </button>

          {/* Pontos de embarque padrão do organizador (reutilizáveis em excursões) */}
          <button
            type="button"
            onClick={() => setModalPontosAberto(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            title="Cadastrar, editar e remover pontos de embarque padrão para agilizar novas excursões"
          >
            <MapPin className="size-3.5" />
            Pontos de embarque
          </button>

          <Link
            href={linkCatalogo}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            title="Abrir /pacotes/[seu-slug] em nova aba"
          >
            <ArrowUpRight className="size-3.5" />
            /pacotes/{slug}
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <ArrowLeft className="size-3.5" />
            Site
          </Link>

          <button
            type="button"
            onClick={() => void handleSair()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <LogOut className="size-3.5" />
            Sair
          </button>
        </div>
      </div>

      {modalPagamentoAberto ? (
        <ConfigPagamentoModal
          organizador={{
            ...organizador,
            configPagamento: configPagamentoSalva ?? organizador.configPagamento,
          }}
          onClose={() => setModalPagamentoAberto(false)}
          onSalvo={(config) => setConfigPagamentoSalva(config)}
        />
      ) : null}

      {modalPontosAberto ? (
        <PontosEmbarquePadraoModal
          organizador={{
            uid: user.uid,
            pontosEmbarquePadrao:
              pontosEmbarquePadraoSalvos ??
              organizador.pontosEmbarquePadrao ??
              [],
          }}
          onClose={() => setModalPontosAberto(false)}
          onSalvo={(pontos) => setPontosEmbarquePadraoSalvos(pontos)}
        />
      ) : null}
    </header>
  );
}
