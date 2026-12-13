const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0);
}

/** Formata uma data YYYY-MM-DD sem sofrer deslocamento de fuso horário. */
export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return "—";
  }

  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) {
    return isoDate;
  }

  const [year, month, day] = parts;
  const date = new Date(year, month - 1, day);

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Formata data e horário opcional no padrão pt-BR. */
export function formatDateTime(
  isoDate: string | null | undefined,
  horario?: string | null,
): string {
  const data = formatDate(isoDate);
  return horario ? `${data} · ${horario}` : data;
}

/**
 * Formata o período da viagem. Quando ida e volta acontecem no mesmo dia,
 * mostra uma única data com os dois horários (ex.: "12 de dez. · 08:00 → 22:00").
 */
export function formatDateRange(
  dataIda: string,
  dataVolta: string | null,
  horarioIda?: string | null,
  horarioVolta?: string | null,
): string {
  const mesmaData = !dataVolta || dataVolta === dataIda;

  if (mesmaData) {
    const horarios = [horarioIda, horarioVolta].filter(
      (horario): horario is string => Boolean(horario),
    );

    return `${formatDate(dataIda)}${
      horarios.length > 0 ? ` · ${horarios.join(" → ")}` : ""
    }`;
  }

  return `${formatDateTime(dataIda, horarioIda)} → ${formatDateTime(
    dataVolta,
    horarioVolta,
  )}`;
}
