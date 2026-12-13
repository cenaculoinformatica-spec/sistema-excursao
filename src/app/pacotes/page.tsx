import type { Metadata } from "next";

import { CatalogoPacotes } from "@/components/pacotes/catalogo-pacotes";

// As excursões são carregadas do Firestore no cliente.
export const instant = false;

export const metadata: Metadata = {
  title: "Catálogo de pacotes — Rota Certa",
  description:
    "Confira as excursões disponíveis, com destinos, datas, valores e vagas atualizadas. Faça o pré-cadastro online.",
};

export default function PacotesPage() {
  return <CatalogoPacotes />;
}
