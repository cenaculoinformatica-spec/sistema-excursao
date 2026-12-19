"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";

/**
 * Lightbox de ampliação de imagens via createPortal(..., document.body).
 *
 * - z-[9999]: fica acima de qualquer container pai (sticky header, backdrop-blur, etc.)
 * - Trava scroll do body enquanto aberto.
 * - Fecha com clique fora, tecla Escape ou botão X.
 * - Navegação com ArrowLeft / ArrowRight quando há mais de uma imagem.
 * - Botão de zoom alternável (clique na imagem alterna entre ajuste e tamanho real).
 */

interface LightboxProps {
  /** Lista de URLs de imagem. */
  imagens: string[];
  /** Índice da imagem inicialmente exibida. */
  indiceInicial?: number;
  /** Callback quando o lightbox é fechado. */
  onClose: () => void;
}

export function Lightbox({
  imagens,
  indiceInicial = 0,
  onClose,
}: LightboxProps) {
  const [mounted, setMounted] = useState(false);
  const [indice, setIndice] = useState(Math.max(0, Math.min(indiceInicial, imagens.length - 1)));
  const [zoomado, setZoomado] = useState(false);
  const imagemRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      setMounted(false);
    };
  }, []);

  // Fecha com ESC, navega com setas e trava scroll do body.
  useEffect(() => {
    if (!mounted) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (imagens.length > 1) {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          setIndice((atual) => (atual === 0 ? imagens.length - 1 : atual - 1));
          setZoomado(false);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          setIndice((atual) => (atual === imagens.length - 1 ? 0 : atual + 1));
          setZoomado(false);
        }
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mounted, imagens.length, onClose]);

  // Reinicia zoom e índice quando o índice muda.
  useEffect(() => {
    setZoomado(false);
  }, [indice]);

  if (!mounted) {
    return null;
  }

  const imagemAtiva = imagens[indice];
  const temVarias = imagens.length > 1;
  const podeVoltar = temVarias && indice > 0;
  const podeAvancar = temVarias && indice < imagens.length - 1;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-black/90 p-4 sm:p-6"
      onMouseDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="relative flex flex-col items-center justify-center w-full max-w-full max-h-[90vh]"
        onClick={(event) => {
          event.stopPropagation();
          // Clique na imagem alterna zoom (exceto nos controles).
          if (
            event.target instanceof Element &&
            (event.target.closest("button") || event.target.closest("svg"))
          ) {
            return;
          }
          setZoomado((atual) => !atual);
        }}
      >
        {/* Botão fechar (topo direito) */}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          className="absolute top-4 right-4 z-10 rounded-lg p-2 text-white hover:bg-white/20 transition"
          aria-label="Fechar"
        >
          <X className="size-5" />
        </button>

        {/* Container da imagem */}
        <div
          className={`relative flex items-center justify-center max-w-full max-h-full ${
            zoomado ? "cursor-zoom-out" : "cursor-zoom-in"
          }`}
        >
          <img
            ref={imagemRef}
            src={imagemAtiva}
            alt="Ampliação da imagem"
            loading="lazy"
            decoding="async"
            className={`max-w-full max-h-[75vh] object-contain ${
              zoomado ? "max-w-none max-h-none w-auto h-auto" : ""
            }`}
            onError={(event) => {
              const alvo = event.target as HTMLImageElement;
              alvo.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%2364748b'%3E%3Cpath d='M20 6H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zM6 13.5c0-.83-.67-1.5-1.5-1.5S3 12.67 3 13.5S3.67 15 4.5 15S6 14.33 6 13.5zM19 13.5c0-.83-.67-1.5-1.5-1.5S17 12.67 17 13.5S17.67 15 18.5 15S19 14.33 19 13.5zM12 3c-.55 0-1 .45-1 1v3c0 .55.45 1 1 1s1-.45 1-1V4c0-.55-.45-1-1-1zm7 15c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-3c0-.55.45-1 1-1s1 .45 1 1V18zM7 3c-.55 0-1 .45-1 1v3c0 .55.45 1 1 1s1-.45 1-1V4c0-.55-.45-1-1-1zm7 18c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-3c0-.55.45-1 1-1s1 .45 1 1V21z'/%3E%3C/svg%3E";
            }}
            style={
              zoomado
                ? { cursor: "zoom-out", touchAction: "none" }
                : { cursor: "zoom-in", touchAction: "pan-x pan-y" }
            }
          />
        </div>

        {/* Contador */}
        {temVarias ? (
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 text-white text-sm font-medium bg-black/40 px-2 py-1 rounded-full">
            {indice + 1} de {imagens.length}
          </p>
        ) : null}

        {/* Navegação anterior */}
        {podeVoltar ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setIndice((atual) => (atual === 0 ? imagens.length - 1 : atual - 1));
              setZoomado(false);
            }}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-10 rounded-full p-2 text-white bg-black/40 hover:bg-black/60 transition"
            aria-label="Imagem anterior"
          >
            <ArrowLeft className="size-5" />
          </button>
        ) : null}

        {/* Navegação próxima */}
        {podeAvancar ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setIndice((atual) => (atual === imagens.length - 1 ? 0 : atual + 1));
              setZoomado(false);
            }}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-10 rounded-full p-2 text-white bg-black/40 hover:bg-black/60 transition"
            aria-label="Próxima imagem"
          >
            <ArrowRight className="size-5" />
          </button>
        ) : null}

        {/* Indicador de zoom */}
        {!zoomado && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setZoomado(true);
            }}
            className="absolute bottom-4 left-4 z-10 rounded-lg p-2 text-white bg-black/40 hover:bg-black/60 transition"
            aria-label="Alternar zoom"
          >
            <ZoomIn className="size-4" />
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
