import type { Metadata } from "next";

import { ReservaPublica } from "@/components/reserva/reserva-publica";

// A excursão é identificada pelo slug e carregada do Firestore no cliente.
// Sem `instant = false` para compatibilidade com Netlify (requer cacheComponents experimental).
export const metadata: Metadata = {
  title: "Pré-cadastro de excursão — Rota Certa",
  description:
    "Faça o pré-cadastro online para a excursão, informe os passageiros e envie o comprovante do sinal pelo WhatsApp.",
};

export default async function ReservaPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return <ReservaPublica slug={slug} />;
}
