// Conversión entre "hh:mm" y minutos desde la medianoche.

export const aMinutos = (hora: string): number => {
  const coincidencia = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora);
  if (!coincidencia) throw new Error(`Hora inválida: "${hora}" (se espera hh:mm)`);
  return Number(coincidencia[1]) * 60 + Number(coincidencia[2]);
};

export const aHora = (minutos: number): string => {
  const total = ((Math.floor(minutos) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
};
