// Hora en baldosas, como el reloj de las láminas: "06:40" → [6] : [4][0].
// La usan la app y la portada. Responsable: Jhonstyn Vega (interfaz).

export const baldosas = (hhmm: string, etiqueta = `Hora ${hhmm}`): HTMLElement => {
  const caja = document.createElement("span");
  caja.className = "baldosas";
  caja.setAttribute("role", "img");
  caja.setAttribute("aria-label", etiqueta);
  for (const c of hhmm.replace(/^0(?=\d:)/, "")) {
    const d = document.createElement("span");
    if (c === ":") d.className = "dos-puntos";
    d.textContent = c;
    caja.append(d);
  }
  return caja;
};
