"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BusFront,
  CalendarDays,
  Images,
  Info,
  Link2,
  LoaderCircle,
  MapPin,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";

import { btnPrimary, btnSecondary } from "@/components/admin/ui";
import { LogoVamojunto } from "@/components/brand/logo-vamojunto";
import { useCatalogoPacotes } from "@/hooks/use-catalogo-pacotes";
import { isFirebaseConfigured } from "@/lib/firebase";
import { formatCurrency, formatDateRange } from "@/lib/format";
import { TIPO_VIAGEM_LABEL, type TipoViagem } from "@/types";

export function CatalogoPacotes({
  organizadorSlug,
}: {
  /** Quando definido, mostra só as excursões de /pacotes/[organizadorSlug]. */
  organizadorSlug?: string | null;
}) {
  const { pacotes, organizador, vagasProntas, carregando, erro } =
    useCatalogoPacotes(organizadorSlug ?? null);

  const nomeAgencia = organizador?.nomeAgencia ?? "VamoJunto";
  const catalogoExclusivo = Boolean(organizadorSlug);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-50/80 dark:bg-slate-950">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/2 h-[26rem] w-[46rem] -translate-x-1/2 rounded-full bg-orange-200/50 blur-3xl dark:bg-orange-500/10" />
        <div className="absolute -bottom-40 -right-32 size-[24rem] rounded-full bg-sky-200/40 blur-3xl dark:bg-sky-500/10" />
      </div>

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-orange-600 text-white shadow-lg shadow-orange-600/25">
            <BusFront className="size-5" />
          </span>
          <span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
              {catalogoExclusivo ? "Catálogo da agência" : "Excursões"}
            </span>
            <span className="block text-sm font-semibold text-slate-950 dark:text-white">
              {nomeAgencia}
            </span>
          </span>
        </Link>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm backdrop-blur transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
        >
          <ArrowLeft className="size-3.5" />
          Voltar ao site
        </Link>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-14 pt-2 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            Catálogo
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            {catalogoExclusivo ? `Pacotes da ${nomeAgencia}` : "Pacotes de excursão"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
            {catalogoExclusivo
              ? `Confira as viagens publicadas por ${nomeAgencia}, com vagas abertas, datas, valores e detalhes. Escolha um pacote para fazer o pré-cadastro online.`
              : "Cada agência publica seus pacotes em um catálogo exclusivo. Acesse pelo link enviado pelo organizador."}
          </p>
        </div>

        {!isFirebaseConfigured ? (
          <EstadoCatalogo
            icon={<Info className="size-8 text-amber-500" />}
            titulo="Catálogo indisponível"
            descricao="As excursões serão exibidas após configurar as variáveis NEXT_PUBLIC_FIREBASE_* em .env.local."
          />
        ) : !catalogoExclusivo ? (
          // /pacotes (sem slug): isolamento estrito — não há catálogo global.
          // Orientamos o visitante a usar o link exclusivo do organizador.
          <EstadoCatalogo
            icon={<Link2 className="size-8 text-orange-500" />}
            titulo="Acesse pelo link enviado pelo organizador"
            descricao="Por segurança, não existe uma listagem geral de excursões. Cada organizador publica seu próprio catálogo em um endereço exclusivo, no formato /pacotes/nome-da-agencia. Use o link que a organização enviou para você (WhatsApp, Instagram, e-mail ou site)."
            acao={
              <Link href="/" className={btnSecondary}>
                <ArrowLeft className="size-4" />
                Voltar ao site
              </Link>
            }
          />
        ) : carregando ? (
          <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <LoaderCircle className="size-7 animate-spin text-orange-600" />
            Carregando pacotes…
          </div>
        ) : erro ? (
          <EstadoCatalogo
            icon={<Info className="size-8 text-rose-500" />}
            titulo="Não foi possível carregar"
            descricao={erro}
          />
        ) : pacotes.length === 0 ? (
          !organizador ? (
            <EstadoCatalogo
              icon={<BusFront className="size-8 text-slate-400" />}
              titulo="Agência não encontrada"
              descricao="O endereço do catálogo pode estar incorreto ou a agência ainda não foi cadastrada. Confira o link recebido."
              acao={
                <Link href="/" className={btnSecondary}>
                  <ArrowLeft className="size-4" />
                  Voltar ao site
                </Link>
              }
            />
          ) : (
            <EstadoCatalogo
              icon={<BusFront className="size-8 text-slate-400" />}
              titulo="Nenhum pacote disponível"
              descricao="Ainda não há excursões publicadas com vagas abertas. Volte em breve ou fale com a organização."
              acao={
                <Link href="/" className={btnSecondary}>
                  <ArrowLeft className="size-4" />
                  Voltar ao site
                </Link>
              }
            />
          )
        ) : (
          <>
            <p className="mt-8 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {pacotes.length} pacote(s) encontrado(s)
            </p>

            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pacotes.map((pacote) => {
                const esgotado = vagasProntas && pacote.vagasRestantes <= 0;
                const tipoViagem: TipoViagem = pacote.tipoViagem;

                return (
                  <article
                    key={pacote.id}
                    className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-lg dark:border-white/10 dark:bg-slate-900 dark:hover:border-orange-400/30"
                  >
                    <Link
                      href={`/reserva/${pacote.slug}`}
                      className="relative block aspect-[16/10] overflow-hidden bg-slate-900"
                      aria-label={`Abrir pacote ${pacote.titulo}`}
                    >
                      {pacote.capa ? (
                        pacote.capa.tipo === "imagem" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={pacote.capa.url}
                            alt={pacote.capa.nome}
                            loading="lazy"
                            className="size-full object-cover transition duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <video
                            src={pacote.capa.url}
                            muted
                            playsInline
                            preload="metadata"
                            className="size-full object-cover"
                          />
                        )
                      ) : (
                        <div className="flex size-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-800 to-slate-950 text-slate-400">
                          <Images className="size-10" />
                          <span className="text-xs">Sem foto de capa</span>
                        </div>
                      )}

                      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
                        <span className="rounded-full bg-slate-950/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                          {TIPO_VIAGEM_LABEL[tipoViagem]}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur ${
                            !vagasProntas
                              ? "bg-slate-700/80 text-white"
                              : esgotado
                                ? "bg-rose-600/90 text-white"
                                : "bg-emerald-600/90 text-white"
                          }`}
                        >
                          {!vagasProntas
                            ? "Vagas…"
                            : esgotado
                              ? "Esgotado"
                              : `${pacote.vagasRestantes} vaga(s)`}
                        </span>
                      </div>

                      {pacote.capa?.tipo === "video" ? (
                        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-slate-950/70 px-2 py-1 text-[10px] font-medium text-white backdrop-blur">
                          Vídeo de capa
                        </span>
                      ) : null}
                    </Link>

                    <div className="flex flex-1 flex-col gap-4 p-5">
                      <div>
                        <h2 className="text-lg font-semibold leading-snug text-slate-950 dark:text-white">
                          {pacote.titulo}
                        </h2>
                        <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                          <MapPin className="mt-0.5 size-4 shrink-0 text-orange-500" />
                          {pacote.destino}
                        </p>
                        {pacote.organizadorNome ? (
                          <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-orange-600 dark:text-orange-400">
                            <BusFront className="size-3.5 shrink-0" />
                            {pacote.organizadorNome}
                          </p>
                        ) : null}
                      </div>

                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl border border-slate-100 p-2.5 dark:border-white/10">
                          <dt className="flex items-center gap-1 font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            <CalendarDays className="size-3.5" />
                            Datas
                          </dt>
                          <dd className="mt-1 font-medium leading-5 text-slate-900 dark:text-white">
                            {formatDateRange(
                              pacote.dataSaida,
                              pacote.dataRetorno,
                              pacote.horarioSaida,
                              pacote.horarioRetorno,
                            )}
                          </dd>
                        </div>
                        <div className="rounded-xl border border-slate-100 p-2.5 dark:border-white/10">
                          <dt className="flex items-center gap-1 font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            <Ticket className="size-3.5" />
                            Vagas
                          </dt>
                          <dd
                            className={`mt-1 font-medium leading-5 ${
                              esgotado
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {!vagasProntas
                              ? "Consultando…"
                              : esgotado
                                ? "Esgotado"
                                : `${pacote.vagasRestantes} de ${pacote.vagasPagantes}`}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-auto flex items-end justify-between gap-3 border-t border-slate-100 pt-3 dark:border-white/10">
                        <div>
                          <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            <Wallet className="size-3.5" />
                            Por pessoa
                          </p>
                          <p className="mt-0.5 text-xl font-semibold text-slate-950 dark:text-white">
                            {formatCurrency(pacote.valorPassagem)}
                          </p>
                        </div>
                        <Link
                          href={`/reserva/${pacote.slug}`}
                          className={btnPrimary}
                        >
                          {esgotado ? (
                            <Users className="size-4" />
                          ) : (
                            <ArrowRight className="size-4" />
                          )}
                          {esgotado ? "Ver detalhes" : "Ver pacote"}
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 pb-6 text-xs text-slate-400 sm:px-6 dark:text-slate-500">
        <p>{nomeAgencia} · Catálogo público de pacotes</p>
        <p className="flex items-center gap-1.5">
          <LogoVamojunto altura={16} />
          <span>
            Desenvolvido com <strong className="font-semibold">VamoJunto</strong>{" "}
            • Gestão de Excursões
          </span>
        </p>
      </footer>
    </div>
  );
}

function EstadoCatalogo({
  icon,
  titulo,
  descricao,
  acao,
}: {
  icon: ReactNode;
  titulo: string;
  descricao: string;
  acao?: ReactNode;
}) {
  return (
    <div className="mx-auto mt-10 flex max-w-xl flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center dark:border-white/15 dark:bg-white/[0.03]">
      {icon}
      <h2 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
        {titulo}
      </h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
        {descricao}
      </p>
      {acao ? <div className="mt-5">{acao}</div> : null}
    </div>
  );
}
