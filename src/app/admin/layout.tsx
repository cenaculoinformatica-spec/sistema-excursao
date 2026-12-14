import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AdminHeader } from "@/components/admin/admin-header";
import { GuardaAdmin } from "@/components/auth/guarda-admin";

export const metadata: Metadata = {
  title: "Painel administrativo — Rota Certa",
  description:
    "Gerencie excursões, passageiros, pagamentos, poltronas e listas oficiais do seu organizador.",
};

// Toda a área /admin exige login com Google (GuardaAdmin redireciona para
// /login?redirect=... quando não há sessão).
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <GuardaAdmin>
      <div className="flex min-h-screen flex-col bg-slate-50/80 dark:bg-slate-950">
        <AdminHeader />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:px-0 print:py-0">
          {children}
        </main>
      </div>
    </GuardaAdmin>
  );
}
