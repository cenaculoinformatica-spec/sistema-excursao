"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BusFront, LoaderCircle } from "lucide-react";

import { isFirebaseConfigured } from "@/lib/firebase";
import { mensagemErroAuth, useAuth } from "@/components/auth/auth-provider";

/** Só aceita redirects internos (evita open redirect). */
function redirectSeguro(valor: string | null): string {
  if (valor && valor.startsWith("/") && !valor.startsWith("//")) {
    return valor;
  }
  return "/admin";
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

export function LoginPanel({ redirect }: { redirect?: string | null }) {
  const { user, organizador, carregando, entrarComGoogle } = useAuth();
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);

  const destino = redirectSeguro(redirect ?? null);

  // Já autenticado: vai direto para o destino pedido.
  useEffect(() => {
    if (!carregando && user) {
      router.replace(destino);
    }
  }, [carregando, user, destino, router]);

  async function handleLogin() {
    setErro(null);
    setEntrando(true);
    try {
      await entrarComGoogle();
      router.replace(destino);
    } catch (error) {
      setErro(mensagemErroAuth(error));
    } finally {
      setEntrando(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-1 flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-48 left-1/2 h-[30rem] w-[52rem] -translate-x-1/2 rounded-full bg-orange-200/50 blur-3xl dark:bg-orange-500/10" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,184,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.08)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/80 p-8 shadow-xl backdrop-blur dark:border-white/10 dark:bg-slate-900/80">
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-orange-600 text-white shadow-lg shadow-orange-600/25">
              <BusFront className="size-6" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-orange-600 dark:text-orange-400">
                Excursões
              </p>
              <p className="text-lg font-semibold text-slate-950 dark:text-white">
                Rota Certa
              </p>
            </div>
          </div>

          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Acessar painel do organizador
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
            Entre com a sua conta Google para gerenciar suas excursões. Cada
            conta vê apenas o próprio catálogo, passageiros e reservas.
          </p>

          {!isFirebaseConfigured ? (
            <div className="mt-6 rounded-2xl border border-amber-300/80 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
              Firebase não configurado. Preencha as variáveis{" "}
              <code>NEXT_PUBLIC_FIREBASE_*</code> em <code>.env.local</code> e
              habilite o login Google no console do Firebase.
            </div>
          ) : null}

          {erro ? (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200"
            >
              {erro}
            </div>
          ) : null}

          {carregando ? (
            <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm font-semibold text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
              <LoaderCircle className="size-4 animate-spin" />
              Verificando sessão…
            </div>
          ) : user ? (
            <div className="mt-6 space-y-3">
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200">
                Logado como <strong>{organizador?.nomeAgencia ?? user.displayName}</strong>. Redirecionando…
              </p>
              <button
                type="button"
                onClick={() => router.replace(destino)}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 px-4 text-sm font-semibold text-white shadow-lg shadow-orange-600/25 transition hover:bg-orange-700"
              >
                Ir para o painel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleLogin()}
              disabled={entrando || !isFirebaseConfigured}
              className="mt-6 flex min-h-12 w-full items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
            >
              {entrando ? (
                <LoaderCircle className="size-5 animate-spin text-slate-500" />
              ) : (
                <GoogleIcon className="size-5" />
              )}
              {entrando ? "Abrindo o Google…" : "Continuar com Google"}
            </button>
          )}

          <p className="mt-4 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
            Ao continuar, você concorda em usar seus dados apenas para gerenciar
            suas excursões neste sistema.
          </p>
        </div>
      </div>
    </div>
  );
}
