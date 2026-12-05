// Conexión del front con la API de backend/ (Renato). Cargar DESPUÉS de comun.js.
// Si la API no responde, cada pantalla sigue funcionando con los datos de ejemplo de comun.js.
//   ?api=http://localhost:8000  cambia la URL de la API (se recuerda en el navegador)
//   ?api=off                    fuerza los datos de ejemplo (plan B sin backend)
//   ?key=...                    API key si el backend la exige (header X-Api-Key)

const API = (() => {
  const q = new URLSearchParams(location.search);
  try {
    if (q.has('api')) localStorage.setItem('defensor-api', q.get('api'));
    if (q.has('key')) localStorage.setItem('defensor-key', q.get('key'));
  } catch (e) {}
  const guardada = (() => { try { return localStorage.getItem('defensor-api'); } catch (e) { return null; } })();
  const base = (guardada || 'http://localhost:8000').replace(/\/$/, '');
  const key = (() => { try { return localStorage.getItem('defensor-key') || ''; } catch (e) { return ''; } })();
  let vivo;

  async function pedir(metodo, ruta, cuerpo, esForm) {
    const h = {};
    if (key) h['X-Api-Key'] = key;
    if (cuerpo !== undefined && !esForm) h['Content-Type'] = 'application/json';
    const r = await fetch(base + ruta, {
      method: metodo, headers: h,
      body: cuerpo === undefined ? undefined : esForm ? cuerpo : JSON.stringify(cuerpo),
    });
    const datos = await r.json().catch(() => null);
    if (!r.ok) {
      const d = datos && (datos.validacion?.motivos?.join(' ') || (typeof datos.detail === 'string' ? datos.detail : null));
      const e = new Error(d || `La API respondió ${r.status}`);
      e.status = r.status; e.datos = datos;
      throw e;
    }
    return datos;
  }

  function disponible() {
    if (base === 'off') return Promise.resolve(false);
    if (vivo === undefined) {
      const ctl = new AbortController();
      setTimeout(() => ctl.abort(), 2500);
      vivo = fetch(base + '/api/salud', { signal: ctl.signal, headers: key ? { 'X-Api-Key': key } : {} })
        .then(r => r.ok, () => false);
    }
    return vivo;
  }

  return {
    base, disponible,
    get: (r) => pedir('GET', r),
    post: (r, b = {}) => pedir('POST', r, b),
    form: (r, f) => pedir('POST', r, f, true),
  };
})();

// --- Traducción de la API a lo que pintan las pantallas ----------------------

const TIPOS_DEUDA = { pagare: 'Pagaré', tarjeta: 'Tarjeta de crédito', credito_consumo: 'Crédito de consumo', otro: 'Otra deuda' };
const SALIDAS_ILEGALES = new Set(['gastos_excesivos', 'gastos_improcedentes', 'infraccion_cobranza', 'intereses_excesivos']);
const TIPOS_DOC = {
  demanda_prescripcion: ['Borrador de demanda de prescripción', 'prescrita'],
  carta_prescripcion: ['Carta al cobrador (opcional)', 'prescrita'],
  reclamo_sernac: ['Reclamo SERNAC', 'ilegal'],
  acuerdo_pago: ['Acuerdo de pago', 'defendida'],
};
// Documento generado por el backend (redacción de Andy con citas de Croma). Sin PDF, se abre el HTML.
const urlDocumento = (casoId, doc) => `${API.base}/api/casos/${casoId}/documentos/${doc.id}?formato=${doc.pdf ? 'pdf' : 'html'}`;
const fechaCL = (iso) => iso ? iso.slice(0, 10).split('-').reverse().join('-') : '—';
const normaCL = (a) => `${a.norma.replace(/\d{4,}/g, n => Number(n).toLocaleString('es-CL'))} art. ${a.art.replace(/\d{5,}/g, n => Number(n).toLocaleString('es-CL'))}`;
const sinSimulado = (n) => (n || '').replace(/\s*\(simulado\)$/, '');

function deudaDesdeApi(d, hallazgos) {
  const hs = hallazgos.filter(h => h.deuda_id === d.id);
  const gastos = d.gastos_cobranza_cobrados_clp || 0;
  const antes = d.monto_capital_clp + gastos;
  const revision = hs.find(h => h.salida === 'requiere_revision' || h.requiere_revision);
  const pres = hs.find(h => h.salida === 'posiblemente_prescrita');
  const ilegales = hs.filter(h => SALIDAS_ILEGALES.has(h.salida));
  const exceso = ilegales.reduce((s, h) => s + (h.exceso_clp || 0), 0);
  const recalculado = hs.find(h => (h.regla === 'R02' || h.regla === 'R03') && h.monto_recalculado_clp != null);  // R09 también recalcula, pero intereses
  let estado = 'negociar';
  if (revision) estado = 'revision';
  else if (pres) estado = 'prescrita';
  else if (ilegales.length) estado = 'ilegal';
  const textos = {
    prescrita: ['Posiblemente prescrita', 'Borrador de demanda listo', 'No se negocia'],
    revision: ['Revisión del abogado', 'Revisar posible interrupción', 'No se negocia'],
    ilegal: ['Cobro ilegal', 'Reclamo SERNAC y negociar', ''],
    negociar: ['Exigible: negociar', 'Incluir en la negociación', ''],
  }[estado];
  return {
    id: d.id, acreedor: d.acreedor, cobrador: d.cobrador || d.acreedor,
    rut_acreedor: d.rut_acreedor, rut_cobrador: d.rut_cobrador,
    tipo: TIPOS_DEUDA[d.tipo] || d.tipo, operacion: d.operacion,
    capital: d.monto_capital_clp, gastos, vencimiento: fechaCL(d.fecha_vencimiento),
    estado, regla: hs.map(h => h.regla).join(' · ') || 'Sin hallazgos',
    norma: [...new Set(hs.map(h => normaCL(h.articulo)))].join(' · ') || 'Gastos dentro del tope',
    titulo: textos[0], accion: textos[1], comision: textos[2],
    texto: hs.map(h => h.texto).join(' ') || 'Deuda vigente y sin cobros ilegales detectados. Se puede negociar.',
    antes, despues: estado === 'prescrita' || estado === 'revision' ? 0 : antes - exceso,
    defendido: (pres && pres.severidad === 'alta' && !revision ? d.monto_capital_clp : 0) + exceso,
    maximoLegal: d.monto_capital_clp + (recalculado ? recalculado.monto_recalculado_clp : gastos),
    infracciones: hs.filter(h => h.salida === 'infraccion_cobranza'),
    contactos: d.contactos || [],
  };
}

const EVENTOS = {
  caso_creado: ['neutro', () => 'Caso creado'],
  ocr_ok: ['neutro', p => `Informe CMF leído · ${(p.deudas || []).length} deudas`],
  regla_disparada: ['ilegal', (p, D) => `${p.regla} · ${D[p.deuda_id]?.acreedor || p.deuda_id} · ${normaCL(p.articulo)}`],
  cita_obtenida: ['neutro', (p, D) => p.normas ? `Croma · ${p.normas.join(' · ')} · ${D[p.deuda_id]?.acreedor || ''}` : `Cita de ${p.norma || 'Croma'}${p.rol ? ' · Rol ' + p.rol : ''}`],
  carta_generada: ['prescrita', (p, D) => `${(TIPOS_DOC[p.tipo] || [(p.tipo || '').replace(/_/g, ' ')])[0]} · ${D[p.deuda_id]?.acreedor || ''}`],
  oferta_validada: ['alerta', p => `Oferta ${clp(p.monto_clp)} ${p.ok ? 'aprobada' : 'rechazada'} por ${p.ok ? 'R07' : (p.reglas || []).filter(x => ['R01', 'R01b', 'R06', 'R07'].includes(x)).join(' · ') || 'R07'}`],
  acuerdo_registrado: ['defendida', p => `Acuerdo ${clp(p.monto_clp)} · ${p.cuotas > 1 ? p.cuotas + ' cuotas' : 'pago único'}`],
  guardia_bloqueo: ['ilegal', p => `${p.regla} bloquea: ${(p.motivos || [])[0] || ''}`],
  pago_creado: ['neutro', p => `Pago Payku creado · ${clp(p.split?.total_clp || 0)}`],
  pago_confirmado: ['defendida', p => `Pago ${p.estado === 'success' ? 'confirmado' : 'fallido'} · ${p.pago_id}`],
  llamada_iniciada: ['neutro', () => 'Llamada de voz iniciada'],
  tool_call: ['alerta', p => p.nombre || p.tool || 'Herramienta del agente'],
};
function eventoDesdeApi(e, D) {
  const [color, f] = EVENTOS[e.tipo] || ['neutro', () => ''];
  let texto = '';
  try { texto = f(e.payload || {}, D); } catch (err) {}
  const regla = e.payload?.regla || '';
  const colorRegla = regla === 'R01b' ? 'alerta' : /^R0[16]$/.test(regla) ? 'prescrita' : color;
  return { hora: e.ts.slice(11, 19), tipo: e.tipo, texto, color: e.tipo === 'regla_disparada' ? colorRegla : color };
}

// Vista del caso: misma forma con API o sin ella.
async function cargarCaso(casoId) {
  if (await API.disponible()) {
    try {
      const [c, documentos] = await Promise.all([
        API.get(`/api/casos/${casoId}/completo`),
        API.get(`/api/casos/${casoId}/documentos`).catch(() => null),  // null: backend sin el puente de Andy
      ]);
      const deudas = c.deudas.map(d => deudaDesdeApi(d, c.hallazgos));
      const D = Object.fromEntries(deudas.map(d => [d.id, d]));
      const acuerdo = c.acuerdos.at(-1) || null;
      const pago = c.pagos.filter(p => p.estado === 'success').at(-1) || c.pagos.at(-1) || null;
      const dAcuerdo = acuerdo && D[acuerdo.deuda_id];
      const rebaja = dAcuerdo ? Math.max(0, (dAcuerdo.antes - acuerdo.monto_clp) - dAcuerdo.defendido) : 0;
      return {
        vivo: true, id: c.caso.id, plataTotal: c.caso.plata_defendida_clp + rebaja, cliente: sinSimulado(c.caso.usuario?.nombre) || c.caso.id,
        rut: c.caso.usuario?.rut || '—', simulado: !!c.caso.simulado, estado: c.caso.estado,
        techo: c.caso.techo_clp, plataDefendida: c.caso.plata_defendida_clp, deudas, D, hallazgos: c.hallazgos,
        acuerdo, pago, documentos,
        eventos: c.eventos.map(e => eventoDesdeApi(e, D)),
      };
    } catch (e) {
      console.warn('[Defensor] No se pudo leer el caso desde la API:', e.message);
    }
  }
  const D = Object.fromEntries(CASO.deudas.map(d => [d.id, d]));
  return {
    vivo: false, id: CASO.id, cliente: CASO.cliente, rut: CASO.rut, simulado: false, estado: 'analizado', plataTotal: 1180000,
    techo: 820000, plataDefendida: CASO.deudas.reduce((s, d) => s + d.defendido, 0), deudas: CASO.deudas, D,
    acuerdo: null, pago: null, documentos: null, eventos: null,
  };
}

// Píldora en el encabezado: dice si la pantalla usa la API o los datos de ejemplo.
async function mostrarConexion() {
  const ok = await API.disponible();
  const el = document.getElementById('conexion');
  if (!el) return ok;
  el.className = `hidden items-center gap-1.5 rounded-marca px-2 py-1 text-[11px] font-semibold sm:flex ${ok ? 'bg-defendidabg text-defendida' : 'bg-alertabg text-alerta'}`;
  el.innerHTML = `<span class="h-1.5 w-1.5 rounded-full bg-current"></span>${ok ? 'API en vivo' : 'Datos de ejemplo'}`;
  el.title = ok ? API.base : 'Sin conexión con la API: se muestran los datos de ejemplo del prototipo';
  return ok;
}
