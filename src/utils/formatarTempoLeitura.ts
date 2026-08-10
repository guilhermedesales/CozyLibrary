export function formatarDuracao(segundosTotais: number): string {
  if (segundosTotais < 60) return '<1min';
  const horas = Math.floor(segundosTotais / 3600);
  const minutos = Math.round((segundosTotais % 3600) / 60);
  if (horas === 0) return `${minutos}min`;
  if (minutos === 0) return `${horas}h`;
  return `${horas}h ${minutos}min`;
}

export function formatarTempoRestante(horasRestantes: number): string {
  if (!isFinite(horasRestantes) || horasRestantes <= 0) return '—';
  if (horasRestantes < 1) {
    return `~${Math.max(1, Math.round(horasRestantes * 60))}min restantes`;
  }
  if (horasRestantes < 24) {
    const horas = Math.floor(horasRestantes);
    const minutos = Math.round((horasRestantes - horas) * 60);
    return minutos > 0 ? `~${horas}h ${minutos}min restantes` : `~${horas}h restantes`;
  }
  const dias = horasRestantes / 24;
  const diasArredondados = Math.max(1, Math.round(dias));
  return `~${diasArredondados} dia${diasArredondados > 1 ? 's' : ''} restantes`;
}