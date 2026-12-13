import { ExcursaoDetalhe } from "@/components/admin/excursao-detalhe";

// A rota é totalmente dinâmica (ID no caminho) e carrega dados do Firestore no
// cliente; por isso não há uma versão estática para pré-renderizar.
// Sem `instant = false` para compatibilidade com Netlify (requer cacheComponents experimental).
export default async function AdminExcursaoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <ExcursaoDetalhe excursaoId={id} />;
}
