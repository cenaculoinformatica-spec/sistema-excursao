import type { Metadata } from "next";

import { GuardaAdmin } from "@/components/auth/guarda-admin";
import { CheckinPanel } from "@/components/checkin/checkin-panel";

// A lista de embarque é carregada do Firestore no cliente e atualizada em
// tempo real; não há uma versão estática para pré-renderizar.
// Sem `instant = false` para compatibilidade com Netlify (requer cacheComponents experimental).
export const metadata: Metadata = {
  title: "Check-in de embarque — Rota Certa",
  description:
    "Confirme o embarque dos passageiros na ida e na volta, com filtros por ponto, tipo, busca rápida e validação por QR Code.",
};

export default async function CheckinPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ticket?: string | string[] | undefined }>;
}) {
  const { id } = await params;
  const { ticket } = await searchParams;
  // Quando a câmera nativa lê o QR da passagem, abre /checkin/[id]?ticket=[reservaId].
  const ticketInicial = Array.isArray(ticket) ? ticket[0] : ticket;

  // O check-in exige login com Google: o painel valida que a excursão
  // pertence ao organizador autenticado.
  return (
    <GuardaAdmin>
      <CheckinPanel excursaoId={id} ticketInicial={ticketInicial ?? null} />
    </GuardaAdmin>
  );
}
