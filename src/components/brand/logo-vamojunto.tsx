"use client";

import { useId, useState } from "react";

/**
 * Marca VamoJunto.
 *
 * Usa a imagem pública da logo (`/logo.*`): tenta as extensões na ordem
 * (.jpg, .png, .svg, .jpeg). Se nenhuma carregar (ou o arquivo for
 * substituído por outro formato), cai para um fallback SVG inline elegante
 * com o "V" da marca. A altura é fixa e a largura é automática (`width:
 * auto`), preservando as proporções originais da imagem.
 */

const LOGO_CANDIDATOS = ["/logo.jpg", "/logo.png", "/logo.svg", "/logo.jpeg"];

function LogoFallbackSvg({ altura }: { altura: number }) {
  const gradienteId = useId();

  return (
    <svg
      width={altura}
      height={altura}
      viewBox="0 0 64 64"
      role="img"
      aria-label="VamoJunto"
      className="shrink-0 rounded-xl"
      style={{ height: altura, width: altura }}
    >
      <defs>
        <linearGradient
          id={gradienteId}
          x1="0"
          y1="0"
          x2="1"
          y2="1"
        >
          <stop offset="0%" stopColor="#ea580c" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gradienteId})`} />
      <path
        d="M18 18 L32 46 L46 18"
        fill="none"
        stroke="#ffffff"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LogoVamojunto({
  altura = 40,
  className = "",
  comTexto = false,
  textoClassName = "text-base font-semibold text-slate-950 dark:text-white",
}: {
  /** Altura (px) do símbolo; a largura acompanha a proporção da imagem. */
  altura?: number;
  className?: string;
  /** Quando true, exibe o texto "VamoJunto" ao lado do símbolo. */
  comTexto?: boolean;
  textoClassName?: string;
}) {
  const [indice, setIndice] = useState(0);
  const usouFallback = indice >= LOGO_CANDIDATOS.length;

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {usouFallback ? (
        <LogoFallbackSvg altura={altura} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={LOGO_CANDIDATOS[indice]}
          alt="Plataforma VamoJunto"
          title="Plataforma VamoJunto"
          onError={() => setIndice((atual) => atual + 1)}
          style={{ height: altura, width: "auto" }}
          className="shrink-0 rounded-lg object-contain"
        />
      )}
      {comTexto ? <span className={textoClassName}>VamoJunto</span> : null}
    </span>
  );
}
