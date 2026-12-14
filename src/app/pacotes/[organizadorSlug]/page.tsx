import type { Metadata } from "next";

import { CatalogoPacotes } from "@/components/pacotes/catalogo-pacotes";

// Catálogo público exclusivo de um organizador: /pacotes/[organizadorSlug].
// Sem `instant = false` para compatibilidade com Netlify (requer cacheComponents experimental).
export const metadata: Metadata = {
  title: "Pacotes da agência — Rota Certa",
  description:
    "Confira as excursões publicadas por esta agência, com datas, valores e vagas atualizadas.",
};

export default async function PacotesOrganizadorPage({
  params,
}: {
  params: Promise<{ organizadorSlug: string }>;
}) {
  const { organizadorSlug } = await params;

  return <CatalogoPacotes organizadorSlug={organizadorSlug} />;
}
