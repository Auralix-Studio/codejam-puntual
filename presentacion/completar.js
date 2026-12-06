// Completa las láminas con los datos de window.PUNTUAL (datos.js) antes de que arranque el motor.
// data-dato        escribe un valor           <b data-dato="viaje.salida"></b>
// data-cuenta-de   número que cuenta al entrar <span data-cuenta-de="cuentas.nodos">
// data-tablero     hora con dígitos que giran  <div data-tablero="viaje.salida">
// data-criticos    tabla de puntos críticos
// data-encuesta    totales de la encuesta (o «en curso» si aún no hay CSV)
(function () {
  const D = window.PUNTUAL;
  const leer = (ruta) => ruta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), D);
  const sinCero = (hora) => String(hora).replace(/^0/, '');
  const numero = (x, decimales) => x.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales, useGrouping: x >= 10000 });
  const pedir = (ruta) => {
    const v = leer(ruta);
    if (v === undefined) console.error(`datos.js no tiene «${ruta}»: ejecutar npm run presentacion`);
    return v;
  };

  document.querySelectorAll('[data-dato]').forEach((el) => {
    const v = pedir(el.dataset.dato);
    if (Array.isArray(v)) el.textContent = v.slice(0, Number(el.dataset.max || v.length)).join(el.dataset.unir || ', ') + (v.length > Number(el.dataset.max || v.length) ? ' → …' : '');
    else if (typeof v === 'number') el.textContent = numero(v, Number(el.dataset.decimales || 0));
    else el.textContent = /^\d\d:\d\d$/.test(v) ? sinCero(v) : v ?? '';
  });

  document.querySelectorAll('[data-cuenta-de]').forEach((el) => {
    el.dataset.cuenta = pedir(el.dataset.cuentaDe);
  });

  document.querySelectorAll('[data-tablero]').forEach((el) => {
    [...sinCero(pedir(el.dataset.tablero))].forEach((c, i) => {
      const b = document.createElement('b');
      b.textContent = c;
      if (c === ':') b.className = 'dos';
      b.style.setProperty('--d', 600 + i * 160);
      el.appendChild(b);
    });
  });

  document.querySelectorAll('[data-criticos]').forEach((tabla) => {
    tabla.innerHTML = '<thead><tr><th>N.º</th><th>Calle</th><th class="num">Estudiantes</th><th class="num">Minutos que suma</th></tr></thead>' +
      '<tbody>' + D.campus.criticos.map((c, i) =>
        `<tr class="ent${i ? '' : ' destaca'}" style="--d:${700 + i * 450}"><td class="mono">${i + 1}</td><td>${c.nombre}</td><td class="num">${c.usuarios}</td><td class="num">${numero(c.minutosTotales, 1)}</td></tr>`).join('') + '</tbody>';
  });

  document.querySelectorAll('[data-encuesta]').forEach((caja) => {
    const E = D.encuesta || { hay: false };
    if (!E.suficiente) {
      const cuantas = E.hay ? `${E.validas} respuestas válidas por ahora: con menos de 5 no se muestran porcentajes.` : 'Los resultados se muestran aquí al cerrar la encuesta.';
      caja.innerHTML = `<div class="tarjeta ent" style="--d:500;grid-column:1/-1"><span class="ficha">EN CURSO</span><h3>Encuesta anónima en Google Forms</h3>
        <p>Cómo llegan los estudiantes, a qué hora entran y salen, si llegan tarde y si aceptarían un horario escalonado. ${cuantas}</p></div>`;
      return;
    }
    const max = Math.max(...E.modos.map((m) => m.pct), 1);
    const barras = E.modos.filter((m) => m.n > 0).map((m, i) =>
      `<li class="ent" style="--d:${700 + i * 120}"><span>${m.modo}</span><i style="--w:${(m.pct / max) * 100}%"></i><b>${m.pct} %</b></li>`).join('');
    const tarjeta = (d, valor, texto) => valor == null ? '' :
      `<div class="ent" style="--d:${d}"><div class="cifra" style="font-size:92px;color:var(--verde)">${valor}<small>%</small></div><div class="cifra-et">${texto}</div></div>`;
    const comun = E.entradas[0];
    caja.innerHTML = `
      <div>
        <div class="ent" style="--d:400;display:flex;align-items:baseline;gap:18px"><div class="cifra">${numero(E.validas, 0)}</div><div class="cifra-et" style="margin:0">respuestas válidas<br>con consentimiento</div></div>
        <ul class="barras-modo">${barras}</ul>
      </div>
      <div>
        <div class="rejilla r2" style="gap:38px 46px">
          ${tarjeta(900, E.tardePct, 'llegó tarde al menos<br>una vez en 2 semanas')}
          ${tarjeta(1050, E.bajanAntesPct, 'baja del vehículo<br>antes de la puerta')}
          ${tarjeta(1200, E.usariaPct, 'usaría una hora<br>de salida recomendada')}
          ${E.version === 2
            ? tarjeta(1350, E.riesgoCrucePct, 'siente riesgo de atropello<br>al cruzar (4 o 5 de 5)')
            : tarjeta(1350, E.escalonado && E.escalonado.si, 'cambiaría 15 min su<br>entrada (y ' + (E.escalonado ? E.escalonado.depende : 0) + ' % «depende»)')}
        </div>
        <p class="nota ent" style="--d:1500;margin-top:34px">Entrada más común ${comun ? sinCero(comun.hora) + ' (' + comun.pct + ' %)' : '—'} · salida mediana ${E.salidaMediana ? sinCero(E.salidaMediana) : '—'} · viaje mediano ${E.minutosMediana == null ? '—' : numero(E.minutosMediana, 0) + ' min'}</p>
        <div class="ent" style="--d:1600;margin-top:20px"><span class="sello real">Datos reales · encuesta anónima · solo totales</span></div>
      </div>`;
  });
})();
