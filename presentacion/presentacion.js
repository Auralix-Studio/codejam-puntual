// Motor de la presentación de Puntual: escala, navegación, transición, reloj, mapas y notas del expositor.
// Los mapas se dibujan con window.PUNTUAL (datos.js), que genera preparar_datos.ts con la red real.
(function () {
  const D = window.PUNTUAL;
  const NS = 'http://www.w3.org/2000/svg';
  const escenario = document.getElementById('escenario');
  const laminas = [...document.querySelectorAll('.lamina')];
  const barrido = document.getElementById('barrido');
  const total = laminas.length;
  let actual = -1;
  let ocupado = false;
  const inicio = Date.now();

  // ------------------------------------------------------------------ escala
  function ajustar() {
    const k = Math.min(innerWidth / 1920, innerHeight / 1080);
    escenario.style.transform = `scale(${k}) translate(-50%, -50%)`;
  }
  addEventListener('resize', ajustar);
  ajustar();

  // ------------------------------------------------------------------ utilidades
  const svgEl = (etiqueta, atributos = {}) => {
    const e = document.createElementNS(NS, etiqueta);
    for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
    return e;
  };
  const dos = (n) => String(n).padStart(2, '0');
  const formato = (x, decimales = 0) => x.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales, useGrouping: x >= 10000 });
  const horaDeLamina = (i) => { const m = 380 + Math.round((i * 40) / (total - 1)); return `${Math.floor(m / 60)}:${dos(m % 60)}`; };

  /** Caja de un trazo "M x y L x y ...". */
  function cajaDe(trazos) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const d of trazos) {
      const n = d.match(/-?\d+(\.\d+)?/g) || [];
      for (let i = 0; i + 1 < n.length; i += 2) {
        const x = +n[i], y = +n[i + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  const conMargen = (c, m) => ({ x: c.x - c.w * m, y: c.y - c.h * m, w: c.w * (1 + 2 * m), h: c.h * (1 + 2 * m) });
  const conPunto = (c, p) => { const x0 = Math.min(c.x, p.x), y0 = Math.min(c.y, p.y); return { x: x0, y: y0, w: Math.max(c.x + c.w, p.x) - x0, h: Math.max(c.y + c.h, p.y) - y0 }; };

  // ------------------------------------------------------------------ fondo: la ciudad real
  (function fondo() {
    const svg = document.getElementById('ciudad');
    svg.setAttribute('viewBox', `0 0 ${D.ancho} ${D.alto}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.append(svgEl('path', { class: 'local', d: D.red.local }), svgEl('path', { class: 'principal', d: D.red.principal }));
  })();

  // ------------------------------------------------------------------ cabecera, cajetín, reloj y línea de viaje
  laminas.forEach((l, i) => {
    const cab = document.createElement('div');
    cab.className = 'cab';
    cab.innerHTML = `<b>${dos(i + 1)} / ${dos(total)}</b>${l.dataset.nombre || ''}`;
    l.appendChild(cab);
    const expone = l.dataset.expone ? `<span class="expone">Expone · ${l.dataset.expone}</span>` : '';
    l.insertAdjacentHTML('beforeend', `<div class="cajetin"><span>Puntual</span><span>CodeJAM · Track 1</span>${expone}<span>Lámina ${dos(i + 1)}</span></div>`);
  });
  const viaje = document.getElementById('viaje');
  viaje.innerHTML = '<div class="via"></div><div class="hecha"></div><div class="meta">7:00</div>';
  const paradas = laminas.map((_, i) => {
    const p = document.createElement('div');
    p.className = 'parada';
    p.style.left = `${(i / (total - 1)) * 100}%`;
    viaje.appendChild(p);
    return p;
  });
  const reloj = document.querySelector('#reloj .hora');

  // ------------------------------------------------------------------ palabras que suben
  document.querySelectorAll('[data-palabras]').forEach((el) => {
    const base = Number(el.dataset.palabras || 0);
    let i = 0;
    const frag = document.createDocumentFragment();
    for (const hijo of [...el.childNodes]) {
      if (hijo.nodeType === 3) {
        hijo.textContent.split(/(\s+)/).forEach((p) => {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
          const s = document.createElement('span');
          s.className = 'pal';
          const dentro = document.createElement('i');
          dentro.style.setProperty('--d', base + i++ * 60);
          dentro.textContent = p;
          s.appendChild(dentro);
          frag.appendChild(s);
        });
      } else if (hijo.nodeName === 'BR') frag.appendChild(hijo.cloneNode());
      else {
        const s = document.createElement('span');
        s.className = 'pal';
        const dentro = document.createElement('i');
        dentro.style.setProperty('--d', base + i++ * 60);
        dentro.appendChild(hijo.cloneNode(true));
        s.appendChild(dentro);
        frag.appendChild(s);
      }
    }
    el.innerHTML = '';
    el.appendChild(frag);
  });

  // ------------------------------------------------------------------ cifras que cuentan
  function contar(l) {
    l.querySelectorAll('[data-cuenta]').forEach((el) => {
      const fin = Number(el.dataset.cuenta);
      const decimales = Number(el.dataset.decimales || 0);
      const retraso = Number(el.dataset.d || 0);
      const t0 = performance.now() + retraso;
      el.textContent = formato(0, decimales);
      const paso = (ms) => {
        if (!l.classList.contains('activa')) return;
        const t = Math.max(0, Math.min(1, (ms - t0) / 1600));
        el.textContent = formato(fin * (1 - Math.pow(1 - t, 4)), decimales);
        if (t < 1) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    });
  }

  // ------------------------------------------------------------------ mapas
  const vistas = {
    todo: () => ({ x: 0, y: 0, w: D.ancho, h: D.alto }),
    ruta: () => conMargen(cajaDe([D.viaje.vehiculo, D.viaje.pie, `M${D.viaje.origen.x} ${D.viaje.origen.y}L${D.viaje.destino.x} ${D.viaje.destino.y}`]), 0.18),
    campus: () => conMargen(conPunto(cajaDe([D.campus.unico.mapa.critica, D.campus.unico.mapa.alta]), D.upla), 0.12),
    criticos: () => conMargen(conPunto(cajaDe(D.campus.criticos.map((c) => c.trazo)), D.upla), 0.12),
  };

  function marca(g, p, k, color, texto, radio = 9) {
    g.append(svgEl('circle', { cx: p.x, cy: p.y, r: radio * k, fill: color, stroke: '#FBFAF6', 'stroke-width': 3 }));
    if (texto) {
      const t = svgEl('text', { x: p.x + radio * k * 1.7, y: p.y + 6 * k, 'font-size': 19 * k, 'font-family': 'IBM Plex Mono', 'font-weight': 700, fill: 'currentColor', stroke: 'var(--fondo-texto, #F1EFE7)', 'stroke-width': 5 * k, 'paint-order': 'stroke' });
      t.textContent = texto;
      g.append(t);
    }
  }

  function dibujarMapa(svg) {
    const v = (vistas[svg.dataset.vista] || vistas.todo)();
    const r = svg.getBoundingClientRect();
    const anchoPx = Number(svg.getAttribute('width')) || 800;
    const altoPx = Number(svg.getAttribute('height')) || 600;
    // Ajusta la vista a la proporción de la caja, para que nada se deforme.
    const prop = altoPx / anchoPx;
    let { x, y, w, h } = v;
    if (h / w > prop) { const nw = h / prop; x -= (nw - w) / 2; w = nw; } else { const nh = w * prop; y -= (nh - h) / 2; h = nh; }
    svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    const k = w / anchoPx; // metros por píxel
    const capas = (svg.dataset.capas || 'red').split(',');
    const g = svgEl('g');
    if (capas.includes('red')) {
      g.append(svgEl('path', { class: 'local', d: D.red.local }), svgEl('path', { class: 'principal', d: D.red.principal }));
      if (capas.includes('peatonal')) g.append(svgEl('path', { class: 'peatonal', d: D.red.peatonal }));
    }
    const sat = (m, base) => {
      g.append(
        svgEl('path', { class: 'media aparece', d: m.media, style: `--d:${base}` }),
        svgEl('path', { class: 'alta aparece', d: m.alta, style: `--d:${base + 500}` }),
        svgEl('path', { class: 'critica aparece', d: m.critica, style: `--d:${base + 1000}` }),
      );
    };
    if (capas.includes('unico')) sat(D.campus.unico.mapa, 600);
    if (capas.includes('escalonado')) sat(D.campus.escalonado.mapa, 600);
    if (capas.includes('ruta')) {
      g.append(
        svgEl('path', { class: 'vehiculo dibuja', d: D.viaje.vehiculo, pathLength: 1, style: `--d:500;stroke-width:${7 * k}px` }),
        svgEl('path', { class: 'pie', d: D.viaje.pie }),
      );
    }
    if (capas.includes('criticos')) {
      D.campus.criticos.forEach((c, i) => {
        g.append(svgEl('path', { class: 'critico aparece', d: c.trazo, style: `--d:${700 + i * 450}` }));
        const n = svgEl('g', { class: 'aparece', style: `--d:${900 + i * 450}` });
        n.append(svgEl('circle', { cx: c.centro.x, cy: c.centro.y, r: 17 * k, fill: '#B3261E', stroke: '#FBFAF6', 'stroke-width': 3 }));
        const t = svgEl('text', { x: c.centro.x, y: c.centro.y + 7 * k, 'font-size': 19 * k, 'text-anchor': 'middle', 'font-family': 'IBM Plex Mono', 'font-weight': 700, fill: '#fff' });
        t.textContent = String(i + 1);
        n.append(t);
        g.append(n);
      });
    }
    const etiquetas = svg.dataset.etiquetas !== 'no';
    if (capas.includes('ruta')) {
      marca(g, D.viaje.origen, k, '#0F1A16', etiquetas ? 'Centro de Huancayo' : '');
    }
    if (capas.includes('upla') || capas.includes('ruta')) marca(g, D.upla, k, '#7A2FB5', etiquetas ? 'UPLA' : '', 12);
    svg.append(g);
  }
  document.querySelectorAll('svg.mapa').forEach(dibujarMapa);

  // ------------------------------------------------------------------ demostración en vivo
  // En la laptop (archivo local) la demo es el servidor local; publicada en laminas.<dominio>,
  // es la app que expone el túnel de Cloudflare en puntual.<dominio>.
  const publicada = location.protocol === 'https:' && location.hostname.startsWith('laminas.');
  const DEMO = publicada ? `https://puntual.${location.hostname.slice('laminas.'.length)}/app/` : 'http://localhost:3000/app/';
  document.querySelectorAll('[data-demo-url]').forEach((e) => { e.textContent = DEMO.replace(/^https?:\/\/|\/$/g, ''); });
  async function prepararDemo(l) {
    const marco = l.querySelector('iframe[data-demo]');
    if (!marco) return;
    const aviso = l.querySelector('.sin-demo');
    try {
      await fetch(DEMO + '../api/mapa', { mode: 'no-cors', cache: 'no-store' });
      aviso.hidden = true;
      if (!marco.src) marco.src = DEMO;
    } catch {
      aviso.hidden = false;
    }
  }

  // ------------------------------------------------------------------ notas del expositor (tecla N)
  let notas = null;
  function abrirNotas() {
    notas = window.open('', 'puntual-notas', 'width=980,height=640');
    if (!notas) return;
    notas.document.title = 'Puntual · notas del expositor';
    notas.document.body.innerHTML = `
      <style>
        body { margin: 0; background: #0B1310; color: #EAF2EE; font: 22px/1.45 'Segoe UI', system-ui, sans-serif; }
        header { display: flex; justify-content: space-between; align-items: baseline; padding: 18px 28px; border-bottom: 1px solid #24332D; font-family: Consolas, monospace; }
        #n { color: #3FBF8A; font-size: 28px; font-weight: 700; }
        #t { font-size: 34px; color: #EAF2EE; }
        main { padding: 22px 28px; }
        #quien { display: inline-block; background: #0B6E4F; color: #fff; padding: 6px 14px; font-weight: 700; margin-bottom: 16px; }
        #texto { font-size: 30px; line-height: 1.45; }
        #sig { margin-top: 26px; color: #8FA39A; font-size: 20px; }
      </style>
      <header><span id="n"></span><span id="t"></span></header>
      <main><div id="quien"></div><div id="nombre" style="font-size:20px;color:#8FA39A;margin-bottom:8px"></div><div id="texto"></div><div id="sig"></div></main>`;
    actualizarNotas();
    notas.document.addEventListener('keydown', teclas);
  }
  function actualizarNotas() {
    if (!notas || notas.closed) return;
    const l = laminas[actual];
    const sig = laminas[actual + 1];
    const d = notas.document;
    d.getElementById('n').textContent = `${dos(actual + 1)} / ${dos(total)}`;
    d.getElementById('quien').textContent = `Expone: ${l.dataset.expone || '—'}`;
    d.getElementById('nombre').textContent = l.dataset.nombre || '';
    d.getElementById('texto').textContent = l.dataset.notas || '';
    d.getElementById('sig').textContent = sig ? `Sigue: ${sig.dataset.nombre} (${sig.dataset.expone || ''})` : 'Última lámina';
  }
  setInterval(() => {
    if (!notas || notas.closed) return;
    const s = Math.floor((Date.now() - inicio) / 1000);
    notas.document.getElementById('t').textContent = `${Math.floor(s / 60)}:${dos(s % 60)}`;
  }, 1000);

  // ------------------------------------------------------------------ navegación
  function salir(l) { l.classList.remove('activa', 'on'); }
  function entrar(l, i) {
    l.classList.add('activa');
    void l.offsetWidth; // reinicia las animaciones de entrada
    l.classList.add('on');
    escenario.classList.toggle('de-noche', l.classList.contains('oscura'));
    escenario.classList.toggle('con-mapa', l.querySelector('svg.mapa, .navegador') !== null);
    document.getElementById('ciudad').style.transform = `translate(${(i % 5) * -14}px, ${(i % 3) * -18}px)`;
    reloj.innerHTML = horaDeLamina(i).replace(':', '<i>:</i>');
    document.querySelector('#viaje .hecha').style.width = `${(i / (total - 1)) * 100}%`;
    paradas.forEach((p, j) => { p.classList.toggle('pasada', j < i); p.classList.toggle('aqui', j === i); });
    contar(l);
    prepararDemo(l);
    history.replaceState(null, '', `#${i + 1}`);
    actualizarNotas();
  }
  function ir(n, sinBarrido) {
    n = Math.max(0, Math.min(total - 1, n));
    if (n === actual || ocupado) return;
    const antes = laminas[actual];
    const cambiar = () => { if (antes) salir(antes); actual = n; entrar(laminas[n], n); };
    if (sinBarrido || !antes) { cambiar(); return; }
    ocupado = true;
    barrido.classList.remove('va');
    void barrido.getBoundingClientRect();
    barrido.classList.add('va');
    setTimeout(cambiar, 600);
    setTimeout(() => { barrido.classList.remove('va'); ocupado = false; }, 1320);
  }

  function teclas(e) {
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); ir(actual + 1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); ir(actual - 1); }
    else if (k === 'Home') ir(0);
    else if (k === 'End') ir(total - 1);
    else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
    else if (k === 'n' || k === 'N') abrirNotas();
    else if (/^[0-9]$/.test(k)) {
      clearTimeout(ir._t); ir._b = (ir._b || '') + k;
      ir._t = setTimeout(() => { ir(Number(ir._b) - 1, true); ir._b = ''; }, 600);
    }
  }
  addEventListener('keydown', teclas);
  escenario.addEventListener('click', (e) => {
    if (e.target.closest('a, button, iframe, .navegador')) return;
    // En la demostración, un clic fuera solo devuelve el teclado a las láminas.
    if (laminas[actual].querySelector('iframe[data-demo]')) { window.focus(); return; }
    ir(actual + (e.clientX > innerWidth * 0.25 ? 1 : -1));
  });
  let quieto;
  addEventListener('mousemove', () => { document.body.classList.remove('sin-cursor'); clearTimeout(quieto); quieto = setTimeout(() => document.body.classList.add('sin-cursor'), 2000); });

  ir(Math.max(0, (Number(location.hash.slice(1)) || 1) - 1), true);
  addEventListener('hashchange', () => { const n = (Number(location.hash.slice(1)) || 1) - 1; if (n !== actual) ir(n, true); });
})();
