// Sistema visual compartido por los prototipos de diseno/.
// Cargar DESPUÉS de https://cdn.tailwindcss.com.
// Marca elegida (5 dic): N1 Defensor · E1 Estudio sobrio · T2 IBM Plex (Serif, Sans, Mono) · P1 Tinta y verde.
// Las otras opciones quedan para comparar con ?probar=1 (o ?estilo=E2&nombre=N3).
// Camilo: copiar `theme.extend` a tailwind.config y las variables CSS del estilo elegido a globals.css.

const MARCAS = {
  N1: ['Defensor', 'La ley, de tu lado'],
  N2: ['Defensor de Deudas', 'Defensa de deudores con IA'],
  N3: ['Contraparte', 'La IA que negocia por el deudor'],
  N4: ['Tope', 'Ningún cobro sobre el límite legal'],
  N5: ['Mandato', 'El agente de tu estudio jurídico'],
  N6: ['Alegato', 'Cada cobro, revisado contra la ley'],
  N7: ['Saldo Justo', 'Ni un peso más de lo que corresponde'],
  N8: ['Prescrito', 'Lo que ya no debes, no lo pagues'],
  N9: ['Lex', 'Agente legal para cobranza'],
  N10: ['Tregua', 'Negociamos tu deuda, con la ley en la mano'],
};

// Cada estilo: variables de color y fuentes. Mismas claves en todos.
const ESTILOS = {
  E1: { fondo:'#F7F6F2', panel:'#FFFFFF', texto:'#0F1B3D', suave:'#5E6A8C', linea:'#E3E6EE', cabeza:'#FFFFFF', cabezatexto:'#0F1B3D',
        acento:'#0F1B3D', acentotexto:'#FFFFFF', defendida:'#0B8A5F', defendidabg:'#E3F5EC', ilegal:'#C62828', ilegalbg:'#FDE6E6',
        prescrita:'#6D28D9', prescritabg:'#EFE7FE', alerta:'#B45309', alertabg:'#FDECC8', neutro:'#3A4A78', neutrobg:'#E6E9F2',
        titulo:"'IBM Plex Serif'", cuerpo:"'IBM Plex Sans'", mono:"'IBM Plex Mono'", peso:700, radio:'10px' },
  E2: { fondo:'#EEF0F3', panel:'#FFFFFF', texto:'#1A1F2B', suave:'#5B6475', linea:'#CBD1DA', cabeza:'#1A1F2B', cabezatexto:'#F2F3F5',
        acento:'#9F1D20', acentotexto:'#FFFFFF', defendida:'#1F6B4A', defendidabg:'#DCEDE4', ilegal:'#9F1D20', ilegalbg:'#F6E0E0',
        prescrita:'#4B3A8C', prescritabg:'#E6E2F5', alerta:'#8A5A00', alertabg:'#F5E9CC', neutro:'#1A1F2B', neutrobg:'#E1E5EB',
        titulo:"'IBM Plex Serif'", cuerpo:"'IBM Plex Sans'", mono:"'IBM Plex Mono'", peso:700, radio:'3px' },
  E3: { fondo:'#0B1020', panel:'#131B36', texto:'#E6EAF5', suave:'#8E98B8', linea:'#232C4A', cabeza:'#0F1630', cabezatexto:'#E6EAF5',
        acento:'#3DDC97', acentotexto:'#062014', defendida:'#3DDC97', defendidabg:'#0F2E24', ilegal:'#FF6B6B', ilegalbg:'#3A1720',
        prescrita:'#B79CFF', prescritabg:'#271F48', alerta:'#FFC15E', alertabg:'#3A2A10', neutro:'#9DB2FF', neutrobg:'#1A2347',
        titulo:"'Space Grotesk'", cuerpo:"'Inter'", mono:"'JetBrains Mono'", peso:700, radio:'12px' },
  E4: { fondo:'#FFFFFF', panel:'#F5F7FB', texto:'#0A1F44', suave:'#4F5F7F', linea:'#D6DEEB', cabeza:'#0033A0', cabezatexto:'#FFFFFF',
        acento:'#0033A0', acentotexto:'#FFFFFF', defendida:'#007A3D', defendidabg:'#E1F3E8', ilegal:'#D52B1E', ilegalbg:'#FCE4E2',
        prescrita:'#5A2CA0', prescritabg:'#ECE4F8', alerta:'#A15C00', alertabg:'#FCEBD0', neutro:'#0033A0', neutrobg:'#E3EAF7',
        titulo:"'Public Sans'", cuerpo:"'Public Sans'", mono:"'Roboto Mono'", peso:800, radio:'4px' },
  E5: { fondo:'#F3F7F7', panel:'#FFFFFF', texto:'#16302E', suave:'#557271', linea:'#D7E4E3', cabeza:'#FFFFFF', cabezatexto:'#16302E',
        acento:'#0F766E', acentotexto:'#FFFFFF', defendida:'#0F766E', defendidabg:'#D9F0EC', ilegal:'#D9480F', ilegalbg:'#FDE8DC',
        prescrita:'#7E3AA8', prescritabg:'#F1E4F8', alerta:'#A16207', alertabg:'#FBEFCB', neutro:'#2F4A6B', neutrobg:'#E3EAF2',
        titulo:"'DM Sans'", cuerpo:"'DM Sans'", mono:"'DM Mono'", peso:700, radio:'16px' },
  E6: { fondo:'#FFFFFF', panel:'#FFFFFF', texto:'#0A0A0A', suave:'#3D3D3D', linea:'#0A0A0A', cabeza:'#0A0A0A', cabezatexto:'#FFFFFF',
        acento:'#FFD400', acentotexto:'#0A0A0A', defendida:'#0A0A0A', defendidabg:'#FFD400', ilegal:'#D0021B', ilegalbg:'#FFE3E6',
        prescrita:'#5B21B6', prescritabg:'#EDE4FE', alerta:'#8A5A00', alertabg:'#FFF1B8', neutro:'#0A0A0A', neutrobg:'#EDEDED',
        titulo:"'Archivo'", cuerpo:"'Archivo'", mono:"'Roboto Mono'", peso:900, radio:'0px' },
  E7: { fondo:'#FAFAFB', panel:'#FFFFFF', texto:'#18181B', suave:'#71717A', linea:'#E4E4E7', cabeza:'#FFFFFF', cabezatexto:'#18181B',
        acento:'#4338CA', acentotexto:'#FFFFFF', defendida:'#047857', defendidabg:'#D1FAE5', ilegal:'#BE123C', ilegalbg:'#FFE4E6',
        prescrita:'#7C3AED', prescritabg:'#EDE9FE', alerta:'#B45309', alertabg:'#FEF3C7', neutro:'#4338CA', neutrobg:'#E0E7FF',
        titulo:"'Sora'", cuerpo:"'Manrope'", mono:"'JetBrains Mono'", peso:700, radio:'10px' },
  E8: { fondo:'#F2F4F1', panel:'#FFFFFF', texto:'#14261E', suave:'#55685D', linea:'#CFD8D1', cabeza:'#14261E', cabezatexto:'#EEF3EF',
        acento:'#C08A1E', acentotexto:'#14261E', defendida:'#1F7A4D', defendidabg:'#DDEFE3', ilegal:'#B3261E', ilegalbg:'#F8E1DF',
        prescrita:'#5C3D99', prescritabg:'#E9E3F5', alerta:'#8A5A00', alertabg:'#F5E9CC', neutro:'#14261E', neutrobg:'#E1E8E2',
        titulo:"'Source Serif 4'", cuerpo:"'Inter'", mono:"'JetBrains Mono'", peso:700, radio:'6px' },
};

const ELECCION = (() => {
  const q = new URLSearchParams(location.search);
  let guardada = {};
  try { guardada = JSON.parse(localStorage.getItem('defensor-proto') || '{}'); } catch (e) {}
  const probando = q.has('probar') || q.has('estilo') || q.has('nombre');
  if (!probando) guardada = {};
  const e = { estilo: q.get('estilo') || guardada.estilo || 'E1', nombre: q.get('nombre') || guardada.nombre || 'N1', probando };
  if (!ESTILOS[e.estilo]) e.estilo = 'E1';
  if (!MARCAS[e.nombre]) e.nombre = 'N1';
  try { localStorage.setItem('defensor-proto', JSON.stringify(e)); } catch (err) {}
  return e;
})();
const MARCA = { nombre: MARCAS[ELECCION.nombre][0], bajada: MARCAS[ELECCION.nombre][1] };

(() => {
  const v = ESTILOS[ELECCION.estilo];
  const css = Object.entries(v).map(([k, val]) =>
    ['titulo', 'cuerpo', 'mono'].includes(k) ? `--f-${k}:${val},system-ui,sans-serif` : `--c-${k}:${val}`).join(';');
  const st = document.createElement('style');
  st.textContent = `:root{${css};--peso:${v.peso};--radio:${v.radio}}
    body{background:var(--c-fondo);color:var(--c-texto);font-family:var(--f-cuerpo)}
    .titulo{font-family:var(--f-titulo);font-weight:var(--peso);letter-spacing:-.015em;text-wrap:balance}
    .num{font-family:var(--f-mono);font-variant-numeric:tabular-nums}
    @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`;
  document.head.appendChild(st);
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&family=IBM+Plex+Serif:wght@600;700&family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600&family=Space+Grotesk:wght@500;700&family=Public+Sans:wght@400;600;800&family=DM+Sans:wght@400;500;700&family=DM+Mono:wght@500&family=Archivo:wght@400;600;900&family=Sora:wght@600;700&family=Manrope:wght@400;600;700&family=Source+Serif+4:wght@600;700&family=Roboto+Mono:wght@500;700&display=swap';
  document.head.appendChild(l);
})();

const c = (k) => `var(--c-${k})`;
tailwind.config = {
  theme: {
    extend: {
      colors: {
        fondo: c('fondo'), panel: c('panel'), texto: c('texto'), suave: c('suave'), linea: c('linea'),
        cabeza: c('cabeza'), cabezatexto: c('cabezatexto'), acento: c('acento'), acentotexto: c('acentotexto'),
        defendida: c('defendida'), defendidabg: c('defendidabg'), ilegal: c('ilegal'), ilegalbg: c('ilegalbg'),
        prescrita: c('prescrita'), prescritabg: c('prescritabg'), alerta: c('alerta'), alertabg: c('alertabg'),
        neutro: c('neutro'), neutrobg: c('neutrobg'),
      },
      borderRadius: { marca: 'var(--radio)' },
    },
  },
};

const clp = (n) => '$' + Math.round(n).toLocaleString('es-CL');

const LOGO = `
<svg viewBox="0 0 32 32" class="h-8 w-8 flex-none" aria-hidden="true">
  <path d="M16 2 4 6.5v8.2c0 7.3 5 13.3 12 15.3 7-2 12-8 12-15.3V6.5L16 2Z" fill="currentColor"/>
  <path d="m10.5 16.2 3.8 3.8L21.8 12" fill="none" stroke="var(--c-defendida)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

// Datos de ejemplo alineados con docs/especificacion-tecnica.md (UF $39.700)
const CASO = {
  id: 'cas_01', cliente: 'Andrés V.', rut: '12.345.678-5',
  estudio: 'Estudio Lenis & Bufadel', abogada: 'Paula Rojas',
  deudas: [
    { id: 'deu_01', acreedor: 'Banco Austral', cobrador: 'Recupera Chile SpA', tipo: 'Pagaré', capital: 850000, gastos: 0,
      vencimiento: '14-08-2025', estado: 'prescrita', regla: 'R01', norma: 'Ley 18.092 arts. 98 y 100',
      titulo: 'Posiblemente prescrita',
      texto: 'Pagaré vencido hace más de 15 meses y sin demanda notificada. No pagar ni reconocer esta deuda: el abogado alega la prescripción con demanda.',
      antes: 850000, despues: 0, accion: 'Borrador de demanda listo', comision: 'Comisión $0', defendido: 850000 },
    { id: 'deu_02', acreedor: 'Tienda Rubí', cobrador: 'Cobranzas Delta SpA', tipo: 'Tarjeta de crédito', capital: 1000000, gastos: 150000,
      vencimiento: '02-09-2026', estado: 'ilegal', regla: 'R02 · R04', norma: 'Ley 19.496 art. 37 (Ley 21.320)',
      titulo: 'Cobro ilegal',
      texto: 'Cobran $150.000 de gastos de cobranza (15%). El tope legal para 25,19 UF es $71.910. Además, 4 llamadas en una semana.',
      antes: 1150000, despues: 1071910, accion: 'Reclamo SERNAC y negociar', defendido: 78090 },
    { id: 'deu_03', acreedor: 'Financiera Sur', cobrador: 'Financiera Sur', tipo: 'Crédito de consumo', capital: 620000, gastos: 18000,
      vencimiento: '20-10-2026', estado: 'negociar', regla: 'Sin hallazgos', norma: 'Gastos dentro del tope',
      titulo: 'Exigible: negociar',
      texto: 'Deuda vigente y gastos dentro del tope. Proponer pago con rebaja y eliminación del registro de morosidad.',
      antes: 638000, despues: 638000, accion: 'Incluir en la negociación', defendido: 0 },
  ],
};

const ESTADOS = {
  prescrita: { etiqueta: 'Posiblemente prescrita', color: 'prescrita' },
  revision: { etiqueta: 'Revisión del abogado', color: 'alerta' },
  ilegal: { etiqueta: 'Cobro ilegal', color: 'ilegal' },
  recalculada: { etiqueta: 'Recalculada', color: 'alerta' },
  negociar: { etiqueta: 'A negociar', color: 'neutro' },
};

const PASOS = [
  ['1-subir.html', 'Subir'], ['2-diagnostico.html', 'Diagnóstico'], ['3-llamada.html', 'Negociación'],
  ['4-pago.html', 'Pago'], ['5-cerrado.html', 'Cerrado'],
];

// El caso viaja entre pantallas con ?caso=cas_01 (por defecto, el caso real de la demo).
const CASO_ID = new URLSearchParams(location.search).get('caso') || 'cas_01';
const enlace = (href, casoId = CASO_ID) => `${href}?caso=${encodeURIComponent(casoId)}`;

function encabezado(pasoActual) {
  const pasos = pasoActual < 0 ? '' : `
    <nav class="hidden items-center gap-1 text-sm md:flex" aria-label="Pasos del caso">
      ${PASOS.map(([href, nombre], i) => {
        const cls = i < pasoActual ? 'opacity-90 hover:opacity-100' : i === pasoActual ? 'bg-acento text-acentotexto' : 'opacity-55 hover:opacity-80';
        return `<a href="${enlace(href)}" class="flex items-center gap-1.5 rounded-marca px-3 py-1.5 font-semibold ${cls}">
          <span class="num text-xs">${i < pasoActual ? '✓' : i + 1}</span>${nombre}</a>`;
      }).join('')}
    </nav>`;
  return `
  <header class="sticky top-0 z-20 border-b border-linea bg-cabeza text-cabezatexto">
    <div class="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
      <a href="index.html" class="flex items-center gap-2.5">
        ${LOGO}
        <div class="leading-tight">
          <div class="titulo text-lg">${MARCA.nombre}</div>
          <div class="text-[11px] opacity-70">${MARCA.bajada}</div>
        </div>
      </a>
      ${pasos}
      <div class="flex items-center gap-3 text-sm">
        <span id="conexion" class="hidden"></span>
        <div class="hidden text-right sm:block">
          <div class="font-semibold">${CASO.estudio}</div>
          <div class="text-xs opacity-70">${CASO.abogada}</div>
        </div>
        <div class="grid h-9 w-9 place-items-center rounded-full bg-acento text-sm font-bold text-acentotexto">PR</div>
      </div>
    </div>
  </header>`;
}

function franjaCaso(plataDefendida, v = null) {
  return `
  <div class="border-b border-linea bg-panel">
    <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
      <div class="min-w-0">
        <a href="index.html" class="text-xs font-medium text-suave hover:underline">← Bandeja del estudio</a>
        <h1 class="titulo text-2xl">Caso ${v ? v.cliente : CASO.cliente}</h1>
        <div class="text-xs text-suave"><span class="num">${v ? v.id : CASO.id}</span> · RUT <span class="num">${v ? v.rut : CASO.rut}</span> · ${v && v.vivo ? (v.simulado ? 'Caso simulado' : 'Caso real de la demo') : 'Poder simple ante notario del 05-12-2026'}</div>
      </div>
      <div class="rounded-marca bg-defendidabg px-4 py-2 text-right text-defendida">
        <div class="text-[11px] font-bold uppercase tracking-wider">Plata defendida</div>
        <div id="contador" class="num text-3xl font-bold">${clp(plataDefendida)}</div>
      </div>
    </div>
  </div>`;
}

// Selector flotante para probar nombre y estilo mientras no estén decididos.
window.addEventListener('DOMContentLoaded', () => {
  if (!ELECCION.probando) return;
  const d = document.createElement('div');
  d.className = 'fixed bottom-3 right-3 z-50 flex items-center gap-2 rounded-marca border border-linea bg-panel px-3 py-2 text-xs shadow-lg';
  const op = (obj, sel, fn) => Object.keys(obj).map(k => `<option value="${k}" ${k === sel ? 'selected' : ''}>${k} ${fn(obj[k])}</option>`).join('');
  d.innerHTML = `<span class="font-semibold text-suave">Probar</span>
    <select id="p-nombre" class="rounded border border-linea bg-panel px-1 py-0.5">${op(MARCAS, ELECCION.nombre, v => v[0])}</select>
    <select id="p-estilo" class="rounded border border-linea bg-panel px-1 py-0.5">${op(ESTILOS, ELECCION.estilo, () => '')}</select>`;
  document.body.appendChild(d);
  const ir = () => {
    try { localStorage.setItem('defensor-proto', JSON.stringify({ nombre: d.querySelector('#p-nombre').value, estilo: d.querySelector('#p-estilo').value })); } catch (e) {}
    const u = new URL(location.href);
    u.search = '?probar=1';
    location.href = u.toString();
  };
  d.querySelector('#p-nombre').addEventListener('change', ir);
  d.querySelector('#p-estilo').addEventListener('change', ir);
});

function animarContador(el, desde, hasta, ms = 1200) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = clp(hasta); return; }
  const t0 = performance.now();
  const paso = (t) => {
    const p = Math.min(1, (t - t0) / ms);
    el.textContent = clp(desde + (hasta - desde) * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}
