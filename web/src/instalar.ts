// Instalar Puntual como app en el celular (PWA) sin pasar por la Play Store. Responsable: Jhonstyn Vega (interfaz).
// - Registra el service worker (solo en HTTPS o en localhost: el navegador no lo permite en http://IP).
// - Los botones con [data-instalar] aparecen cuando el navegador ofrece instalar (Android, Chrome, Edge).
// - En iPhone no existe ese aviso: se muestra cómo hacerlo desde «Compartir → Agregar a inicio».

type AvisoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const instalada = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const prepararInstalacion = (): void => {
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => void navigator.serviceWorker.register("/sw.js").catch(() => undefined));
  }
  const botones = [...document.querySelectorAll<HTMLElement>("[data-instalar]")];
  if (instalada() || botones.length === 0) return;

  let aviso: AvisoInstalar | null = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    aviso = e as AvisoInstalar;
    for (const b of botones) b.hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    for (const b of botones) b.hidden = true;
  });

  const esIphone = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (esIphone) for (const b of botones) b.hidden = false;

  for (const b of botones) {
    b.addEventListener("click", async () => {
      if (aviso) {
        await aviso.prompt();
        await aviso.userChoice;
        aviso = null;
        b.hidden = true;
      } else if (esIphone) {
        alert("Para instalar Puntual: toca Compartir (el cuadro con la flecha) y luego «Agregar a inicio».");
      }
    });
  }
};
