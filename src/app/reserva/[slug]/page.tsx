import type { Metadata } from "next";

import { ReservaPublica } from "@/components/reserva/reserva-publica";
import { getExcursaoBySlug, getOrganizadorById } from "@/services/firestore";
import { formatDate } from "@/lib/format";

// A excursão é identificada pelo slug e carregada do Firestore no cliente.
// Sem `instant = false` para compatibilidade com Netlify (requer cacheComponents experimental).
export default async function ReservaPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return <ReservaPublica slug={slug} />;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const excursao = await getExcursaoBySlug(slug).catch(() => null);

  let organizadorNome = "VamoJunto";
  if (excursao?.organizadorId) {
    const organizador = await getOrganizadorById(
      excursao.organizadorId,
    ).catch(() => null);
    if (organizador?.nomeAgencia) {
      organizadorNome = organizador.nomeAgencia;
    }
  }

  const titulo = excursao?.titulo ?? "Pré-cadastro de excursão";
  const descricao = excursao
    ? `Pré-cadastro para "${excursao.titulo}" — ${formatDate(excursao.dataSaida)} — ${excursao.destino}`
    : "Faça o pré-cadastro online para a excursão";

  const imagemCapa =
    excursao?.midias?.find((midia) => midia.tipo === "imagem")?.url ?? null;

  return {
    title: `${titulo} | ${organizadorNome}`,
    description: descricao,
    openGraph: {
      title: `${titulo} | ${organizadorNome}`,
      description: descricao,
      type: "website",
      images: imagemCapa ? [{ url: imagemCapa }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${titulo} | ${organizadorNome}`,
      description: descricao,
      images: imagemCapa ? [imagemCapa] : undefined,
    },
  };
}
