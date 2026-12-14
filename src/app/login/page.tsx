import type { Metadata } from "next";

import { LoginPanel } from "@/components/auth/login-panel";

export const metadata: Metadata = {
  title: "Login — Rota Certa",
  description:
    "Acesse o painel do organizador com a sua conta Google. Cada conta gerencia apenas suas próprias excursões.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[] | undefined }>;
}) {
  const { redirect } = await searchParams;
  const destino = Array.isArray(redirect) ? redirect[0] : redirect;

  return <LoginPanel redirect={destino ?? null} />;
}
