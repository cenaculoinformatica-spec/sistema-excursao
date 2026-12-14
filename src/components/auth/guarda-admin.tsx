"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";

/**
 * Protege rotas administrativas: sem usuário Google autenticado, redireciona
 * para /login preservando o caminho atual em ?redirect= (inclui query string,
 * ex.: ?ticket= do QR Code no check-in).
 */
export function GuardaAdmin({ children }: { children: ReactNode }) {
  const { user, carregando } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (carregando || user) {
      return;
    }

    const atual = `${window.location.pathname}${window.location.search}`;
    router.replace(`/login?redirect=${encodeURIComponent(atual)}`);
  }, [carregando, user, router]);

  if (carregando || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        <LoaderCircle className="size-8 animate-spin text-orange-600" />
        {carregando ? "Verificando login…" : "Redirecionando para o login…"}
      </div>
    );
  }

  return <>{children}</>;
}
