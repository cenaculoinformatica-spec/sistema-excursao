import type { Metadata } from "next";

import { CheckinPanel } from "@/components/checkin/checkin-panel";

// A lista de embarque é carregada do Firestore no cliente e atualizada em
// tempo real; não há uma versão estática para pré-renderizar.
// Sem `instant = false` para compatibilidade com Netlify (requer cacheComponents experimental).
export const metadata: Metadata = {
  title: "Check-in de embarque — Rota Certa",
  description:
    "Confirme o embarque dos passageiros na ida e na volta, com filtros por ponto, tipo e busca rápida.",
};

export default async function CheckinPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <CheckinPanel excursaoId={id} />;
}
