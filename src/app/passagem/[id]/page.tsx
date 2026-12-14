import type { Metadata } from "next";

import { PassagemDigital } from "@/components/passagem/passagem-digital";

// A passagem é carregada do Firestore no cliente e atualizada em tempo real
// (status do embarque); não há versão estática para pré-renderizar.
export const metadata: Metadata = {
  title: "Passagem digital — VamoJunto",
  description:
    "Seu cartão de embarque digital do VamoJunto: apresente o QR Code no embarque.",
};

export default async function PassagemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <PassagemDigital reservaId={id} />;
}
