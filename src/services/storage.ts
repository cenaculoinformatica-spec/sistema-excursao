import type { MidiaExcursao, TipoMidia } from "@/types";

/** Limite de tamanho por foto (10 MB). */
export const LIMITE_FOTO_BYTES = 10 * 1024 * 1024;
/** Limite de tamanho por vídeo (100 MB). */
export const LIMITE_VIDEO_BYTES = 100 * 1024 * 1024;

export const MIME_FOTO = [
  "image/jpeg",
  "image/jfif",
  "image/png",
  "image/webp",
] as const;
export const MIME_VIDEO = ["video/mp4", "video/webm"] as const;

/** Extensões aceitas quando o navegador não informa o MIME do arquivo. */
const EXTENSOES_FOTO = ["jpg", "jpeg", "jfif", "png", "webp"] as const;
const EXTENSOES_VIDEO = ["mp4", "webm"] as const;

/** Valor do atributo `accept` do input de arquivos. */
export const ACCEPT_MIDIA = [...MIME_FOTO, ...MIME_VIDEO, ".jfif"].join(",");

/** Nome do cloud e preset unsigned do Cloudinary (com defaults do projeto). */
export const CLOUDINARY_CLOUD_NAME = (
  process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "ljczapc9"
).trim();

export const CLOUDINARY_UPLOAD_PRESET = (
  process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || "excursoes_preset"
).trim();

/**
 * Uploads unsigned vão direto do navegador para a API do Cloudinary, então
 * basta haver cloud name + preset. Sempre configurado com os defaults.
 */
export const isCloudinaryConfigured = Boolean(
  CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET,
);

function extensao(nome: string): string {
  const partes = nome.toLowerCase().split(".");
  return partes.length > 1 ? partes[partes.length - 1] : "";
}

/** Classifica o arquivo pelo MIME (ou extensão). `null` quando não suportado. */
export function classificarArquivo(arquivo: File): TipoMidia | null {
  if ((MIME_FOTO as readonly string[]).includes(arquivo.type)) {
    return "imagem";
  }
  if ((MIME_VIDEO as readonly string[]).includes(arquivo.type)) {
    return "video";
  }

  // Alguns navegadores/dispositivos enviam `type` vazio para arquivos válidos.
  const ext = extensao(arquivo.name);
  if ((EXTENSOES_FOTO as readonly string[]).includes(ext)) {
    return "imagem";
  }
  if ((EXTENSOES_VIDEO as readonly string[]).includes(ext)) {
    return "video";
  }

  return null;
}

/** Classifica um link externo pela extensão do caminho (sem query string). */
export function classificarLinkExterno(url: string): TipoMidia {
  const caminho = url.split(/[?#]/)[0] ?? "";
  return (EXTENSOES_VIDEO as readonly string[]).includes(extensao(caminho))
    ? "video"
    : "imagem";
}

export function formatarBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 MB";
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

/**
 * Valida tipo e tamanho antes do upload. Retorna a mensagem de erro ou `null`
 * quando o arquivo está apto.
 */
export function validarArquivoMidia(arquivo: File): string | null {
  const tipo = classificarArquivo(arquivo);

  if (!tipo) {
    return `${arquivo.name}: formato não aceito. Envie JPG, JPEG, JFIF, PNG, WEBP, MP4 ou WEBM.`;
  }

  const limite = tipo === "imagem" ? LIMITE_FOTO_BYTES : LIMITE_VIDEO_BYTES;

  if (arquivo.size > limite) {
    return `${arquivo.name}: ${formatarBytes(arquivo.size)} excede o limite de ${formatarBytes(limite)} para ${tipo === "imagem" ? "fotos" : "vídeos"}.`;
  }

  return null;
}

/** Converte erros do Cloudinary/rede em mensagens legíveis em português. */
export function mensagemErroUpload(error: unknown): string {
  const mensagem =
    error instanceof Error ? error.message.trim() : String(error ?? "").trim();

  if (/upload preset/i.test(mensagem)) {
    return "Upload preset não encontrado. Confira NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET e se o preset está configurado como unsigned no Cloudinary.";
  }

  if (/cloud.?name|cloudinary config/i.test(mensagem)) {
    return "Cloud name do Cloudinary inválido. Confira NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME.";
  }

  if (/file size|too large|maximum/i.test(mensagem)) {
    return "O Cloudinary recusou o arquivo por tamanho. Reduza o vídeo/foto e tente novamente.";
  }

  if (/permission|not allowed|unsigned/i.test(mensagem)) {
    return "O Cloudinary recusou o envio. Verifique as permissões do upload preset (unsigned).";
  }

  return mensagem || "Não foi possível enviar o arquivo. Tente novamente.";
}

interface RespostaCloudinary {
  secure_url?: string;
  resource_type?: string;
  public_id?: string;
  original_filename?: string;
  format?: string;
  bytes?: number;
  width?: number;
  height?: number;
  duration?: number;
  error?: { message?: string };
}

function enviarParaCloudinary(
  arquivo: File,
  onProgress?: (percentual: number) => void,
): Promise<RespostaCloudinary> {
  return new Promise((resolve, reject) => {
    const formulario = new FormData();
    formulario.append("file", arquivo);
    formulario.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`,
    );
    xhr.timeout = 10 * 60 * 1000;

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) {
        return;
      }
      onProgress?.(
        Math.min(99, Math.round((event.loaded / event.total) * 100)),
      );
    };

    xhr.onload = () => {
      let dados: RespostaCloudinary | null = null;

      try {
        dados = JSON.parse(xhr.responseText) as RespostaCloudinary;
      } catch {
        dados = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && dados?.secure_url) {
        resolve(dados);
        return;
      }

      reject(
        new Error(
          dados?.error?.message ||
            `Falha no upload para o Cloudinary (HTTP ${xhr.status}).`,
        ),
      );
    };

    xhr.onerror = () =>
      reject(
        new Error(
          "Falha de conexão durante o envio. Verifique sua internet e tente novamente.",
        ),
      );
    xhr.ontimeout = () =>
      reject(new Error("O envio demorou demais e foi interrompido."));
    xhr.onabort = () => reject(new Error("O envio foi cancelado."));

    xhr.send(formulario);
  });
}

/**
 * Envia uma foto ou vídeo para o Cloudinary (upload unsigned) e devolve os
 * metadados salvos no documento da excursão.
 *
 * @param onProgress recebe o percentual (0-100) conforme o upload avança.
 */
export async function uploadMidiaExcursao({
  arquivo,
  onProgress,
}: {
  arquivo: File;
  onProgress?: (percentual: number) => void;
}): Promise<MidiaExcursao> {
  const tipo = classificarArquivo(arquivo);

  if (!tipo) {
    throw new Error(
      `${arquivo.name}: formato não aceito. Envie JPG, JPEG, JFIF, PNG, WEBP, MP4 ou WEBM.`,
    );
  }

  const validacao = validarArquivoMidia(arquivo);
  if (validacao) {
    throw new Error(validacao);
  }

  if (!isCloudinaryConfigured) {
    throw new Error(
      "Cloudinary não configurado. Defina NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME e NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET em .env.local.",
    );
  }

  const resposta = await enviarParaCloudinary(arquivo, onProgress);
  onProgress?.(100);

  // Monta o objeto sem chaves `undefined`: o Firestore rejeita valores
  // undefined no documento ("Unsupported field value: undefined"), o que
  // fazia o salvamento da excursão falhar e a mídia não persistir.
  const midia: MidiaExcursao = {
    url: resposta.secure_url as string,
    tipo: resposta.resource_type === "video" ? "video" : tipo,
    nome: arquivo.name || resposta.original_filename || "Mídia da excursão",
    publicId: resposta.public_id ?? "",
  };

  if (typeof resposta.width === "number") {
    midia.largura = resposta.width;
  }
  if (typeof resposta.height === "number") {
    midia.altura = resposta.height;
  }
  if (typeof resposta.duration === "number") {
    midia.duracao = resposta.duration;
  }
  midia.bytes =
    typeof resposta.bytes === "number" ? resposta.bytes : arquivo.size;

  return midia;
}

/**
 * Devolve uma cópia da mídia sem nenhuma chave `undefined`, garantindo que o
 * array `midias` possa ser gravado no Firestore sem erro.
 */
export function limparMidiaExcursao(midia: MidiaExcursao): MidiaExcursao {
  const limpa: Record<string, unknown> = {};

  for (const [chave, valor] of Object.entries(midia)) {
    if (valor !== undefined) {
      limpa[chave] = valor;
    }
  }

  return limpa as unknown as MidiaExcursao;
}
