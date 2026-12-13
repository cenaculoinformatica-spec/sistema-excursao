/** Utilitários de cópia e compartilhamento de links públicos. */

function copiarComFallback(texto: string): void {
  const area = document.createElement("textarea");
  area.value = texto;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "0";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const copiou = document.execCommand("copy");
  document.body.removeChild(area);

  if (!copiou) {
    throw new Error("Não foi possível copiar o link.");
  }
}

/**
 * Copia o texto com a Clipboard API e usa `execCommand` como fallback para
 * navegadores antigos ou contextos sem permissão de clipboard.
 */
export async function copiarTexto(texto: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(texto);
      return;
    } catch {
      // Sem permissão: tenta o fallback abaixo.
    }
  }

  copiarComFallback(texto);
}

/** URL pública absoluta da reserva de uma excursão. */
export function linkReserva(slug: string): string {
  return `${window.location.origin}/reserva/${slug}`;
}

/** Abre o compartilhamento do WhatsApp em nova aba. */
export function abrirWhatsApp(mensagem: string): void {
  window.open(
    `https://wa.me/?text=${encodeURIComponent(mensagem)}`,
    "_blank",
    "noopener,noreferrer",
  );
}

function foiCanceladoPeloUsuario(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

/**
 * Compartilha via `navigator.share` quando disponível. Se a API não existir
 * (ou falhar), abre o WhatsApp Web/app com a mensagem completa.
 * Retorna o canal usado para permitir feedback na interface.
 */
export async function compartilharLink({
  titulo,
  texto,
  url,
}: {
  titulo: string;
  texto?: string;
  url: string;
}): Promise<"nativo" | "whatsapp" | "cancelado"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: titulo, text: texto, url });
      return "nativo";
    } catch (error) {
      if (foiCanceladoPeloUsuario(error)) {
        return "cancelado";
      }
      // API presente mas bloqueada/indisponível: cai no WhatsApp.
    }
  }

  abrirWhatsApp([titulo, texto, url].filter(Boolean).join("\n"));
  return "whatsapp";
}
