import type { Metadata } from "next";

import { CatalogoPacotes } from "@/components/pacotes/catalogo-pacotes";

// As excursões são carregadas do Firestore no cliente.
// Sem `instant = false` para compatibilidade com Netlify (requer cacheComponents experimental).
export const metadata: Metadata = {
  title: "Catálogo de pacotes — Rota Certa",
  description:
    "Cada organizador publica um catálogo exclusivo no formato /pacotes/nome-da-agencia. Acesse pelo link enviado pelo organizador.",
};

export default function PacotesPage() {
  return <CatalogoPacotes />;
}
