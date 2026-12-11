/* App interna de Aire de Mar: Programas, Informes, Sponsors, Métricas y Equipo sobre Supabase.
   La clave de acá es la pública (anon): lo que protege los datos son las reglas RLS de la base,
   que solo dejan leer y escribir a quien figura en la tabla "equipo". */
const SUPABASE_URL = 'https://rwxrwwuddwuzberqmela.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ3eHJ3d3VkZHd1emJlcnFtZWxhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3MTgxMTUsImV4cCI6MjEwNjI5NDExNX0.eH3xfrpCr7AsZpSj4FygahfOPmXtn59nT6HgMcvr59o';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, { auth: { persistSession: true, autoRefreshToken: true } });

const emailDe = (usuario) => {
  const u = usuario.trim().toLowerCase();
  return u.includes('@') ? u : `airedemar.uy+${u}@gmail.com`;
};

const ETAPAS_NOTA = ['Grabada', 'Edición horizontal', 'Edición vertical', 'Para programar', 'Programada', 'Publicada'];
const ETAPAS_PROG = ['Planificado', 'Grabado', 'En edición', 'Entregado al canal', 'Salió'];
const SALIO_VISIBLES = 6;
const NOTAS_VISIBLES = 8;
const ETAPAS_EMP = [
  { id: 'prospecto', label: 'Prospecto', hint: 'Encaja, falta el contacto' },
  { id: 'listo', label: 'Contacto listo', hint: 'Tiene mail: entra a la secuencia' },
  { id: 'secuencia', label: 'En secuencia', hint: 'Mails enviados, esperando respuesta' },
  { id: 'conversacion', label: 'Conversación', hint: 'Respondió o hay reunión' },
  { id: 'propuesta', label: 'Propuesta', hint: 'Propuesta con precio enviada' },
  { id: 'sponsor', label: 'Sponsor', hint: 'Activo: cuidar y renovar' },
  { id: 'pausa', label: 'No por ahora', hint: 'Dijo que no o pausado' },
];
const NIVELES = { pez_gordo: 'Pez gordo', mediano: 'Mediano', local: 'Local' };
const ACUERDOS = { pago: 'Pago', canje: 'Canje', mixto: 'Mixto' };
const ordenLead = (a, b) => (b.puntaje || 0) - (a.puntaje || 0) || (rangoPrio[a.prioridad] ?? 3) - (rangoPrio[b.prioridad] ?? 3) || porNombre(a, b);
const ESTADOS_MAIL = { borrador: 'Borrador en Gmail', enviado: 'Enviado', respondido: 'Respondió', rebotado: 'Rebotó', descartado: 'Descartado' };
const PASOS = { 1: 'Mail 1', 2: 'Seguimiento', 3: 'Último mail' };
const GMAIL_BORRADORES = 'https://mail.google.com/mail/u/?authuser=airedemar.uy@gmail.com#drafts';
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const TABLAS = ['programas', 'notas', 'empresas', 'contactos', 'envios', 'plantillas', 'paquetes', 'config', 'metricas', 'equipo'];

/* Cada pestaña tiene su URL (#programas, #informes…): se puede guardar o compartir, y "atrás" vuelve a la anterior. */
const PESTANAS = ['programas', 'informes', 'calendario', 'sponsors', 'metricas', 'equipo'];
const pestanaDeUrl = () => { const h = location.hash.slice(1); return PESTANAS.includes(h) ? h : 'programas'; };
function irA(tab) {
  S.tab = tab;
  if (location.hash.slice(1) !== tab) history.pushState(null, '', '#' + tab);
  render();
}
function seguirUrl() { if (S.tab !== pestanaDeUrl()) { S.tab = pestanaDeUrl(); render(); } }
window.addEventListener('popstate', seguirUrl);
window.addEventListener('hashchange', seguirUrl);

function vistaGuardada() { try { return localStorage.getItem('calVista') === 'lista' ? 'lista' : 'clasico'; } catch (_) { return 'clasico'; } }
const S = {
  yo: null, tab: pestanaDeUrl(), progTodos: false, colTodas: new Set(), calVista: vistaGuardada(), calMes: new Date(), subSp: 'acuerdos', resp: '', etapa: null, q: '', rubro: '', tipo: '',
  abierta: null, borrador: null, cargado: false, conCuenta: null, claves: {}, nivel: '', acuerdo: '',
  programas: [], notas: [], empresas: [], contactos: [], envios: [], plantillas: [], paquetes: [], config: [], metricas: [], equipo: [],
};
let canal = null;

/* ---------- utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n) => Number(n || 0).toLocaleString('es-UY');
const hoyIso = () => iso(new Date());
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function fechaCorta(s) { if (!s) return ''; const d = s.length === 10 ? parse(s) : new Date(s); return isNaN(d) ? s : d.getDate() + ' ' + MESES[d.getMonth()]; }
function hoy0() { const t = new Date(); t.setHours(0, 0, 0, 0); return t; }
function proximoDomingo() { const t = hoy0(); t.setDate(t.getDate() + ((7 - t.getDay()) % 7)); return t; }
const porNombre = (a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es');
const rangoPrio = { A: 0, B: 1, C: 2 };
const contactosDe = (id) => S.contactos.filter(c => c.empresa_id === id);
const enviosDe = (id) => S.envios.filter(e => e.empresa_id === id).sort((a, b) => (b.creado || '').localeCompare(a.creado || ''));
const empresa = (id) => S.empresas.find(e => e.id === id);
const flujo = () => (S.config.find(c => c.id === 'flujo') || {}).datos || {};
const metrica = (id) => (S.metricas.find(m => m.id === id) || {}).datos || null;
const responsables = () => S.equipo.filter(m => m.usuario !== 'airedemar').map(m => m.nombre).sort((a, b) => a.localeCompare(b, 'es'));
const esAdmin = () => S.yo && S.yo.rol === 'admin';

function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2600); }
function aviso(t) { const el = $('#aviso'); el.textContent = t || ''; el.hidden = !t; }

async function escribir(promesa, ok) {
  const { error } = await promesa;
  if (error) {
    const msg = error.code === '42501' ? 'No tenés permiso para hacer ese cambio.' : (error.message || 'error desconocido');
    toast('No se pudo guardar: ' + msg);
    return false;
  }
  if (ok) toast(ok);
  return true;
}

/* ---------- login ---------- */
async function iniciar() {
  const { data } = await sb.auth.getSession();
  if (data.session) await entrar(data.session); else mostrarLogin();
  sb.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_OUT') mostrarLogin(); });
}

function mostrarLogin(msg) {
  if (canal) { sb.removeChannel(canal); canal = null; }
  $('#v-app').hidden = true; $('#v-login').hidden = false;
  $('#l-error').textContent = msg || '';
  $('#l-entrar').disabled = false;
  setTimeout(() => $('#l-usuario').focus(), 50);
}

$('#f-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const usuario = $('#l-usuario').value, pass = $('#l-pass').value;
  if (!usuario.trim() || !pass) return;
  $('#l-entrar').disabled = true; $('#l-error').textContent = '';
  const { data, error } = await sb.auth.signInWithPassword({ email: emailDe(usuario), password: pass });
  if (error) {
    $('#l-entrar').disabled = false;
    $('#l-error').textContent = error.status === 400 ? 'Usuario o contraseña incorrectos.' : 'No se pudo entrar: ' + error.message;
    return;
  }
  $('#l-pass').value = '';
  await entrar(data.session);
});

async function entrar(session) {
  const email = (session.user.email || '').toLowerCase();
  const { data: yo } = await sb.from('equipo').select('*').eq('email', email).maybeSingle();
  if (!yo) { await sb.auth.signOut(); mostrarLogin('Tu usuario no está habilitado en el equipo. Hablá con Juandi.'); return; }
  S.yo = yo;
  $('#v-login').hidden = true; $('#v-app').hidden = false;
  $('#yo-nombre').textContent = yo.nombre;
  $('#t-equipo').hidden = !esAdmin();
  await cargarTodo();
  suscribir();
  render();
}

$('#b-salir').addEventListener('click', async () => { await sb.auth.signOut(); });
$('#b-cuenta').addEventListener('click', () => { $('#c-error').textContent = ''; $('#f-cuenta').reset(); $('#d-cuenta').showModal(); });
$('#c-cancelar').addEventListener('click', () => $('#d-cuenta').close());
$('#f-cuenta').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const a = $('#c-pass1').value, b = $('#c-pass2').value;
  if (a.length < 8) { $('#c-error').textContent = 'Usá al menos 8 caracteres.'; return; }
  if (a !== b) { $('#c-error').textContent = 'Las dos contraseñas no coinciden.'; return; }
  const { error } = await sb.auth.updateUser({ password: a });
  if (error) { $('#c-error').textContent = 'No se pudo cambiar: ' + error.message; return; }
  llamarEquipo({ accion: 'guardar-clave', contrasena: a });
  $('#d-cuenta').close(); toast('Contraseña cambiada.');
});

/* ---------- datos ---------- */
async function cargar(tabla) {
  const { data, error } = await sb.from(tabla).select('*');
  if (error) { aviso('No se pudo leer ' + tabla + ': ' + error.message); return; }
  S[tabla] = data || [];
}
async function cargarTodo() { await Promise.all(TABLAS.map(cargar)); S.cargado = true; }

function suscribir() {
  if (canal) sb.removeChannel(canal);
  let pendiente = new Set(), timer = null;
  canal = sb.channel('cambios')
    .on('postgres_changes', { event: '*', schema: 'public' }, (p) => {
      pendiente.add(p.table);
      clearTimeout(timer);
      timer = setTimeout(async () => { const t = [...pendiente]; pendiente = new Set(); await Promise.all(t.map(cargar)); render(); }, 250);
    })
    .subscribe();
}

/* ---------- render general ---------- */
function render() {
  if (!S.yo) return;
  if (S.tab === 'equipo' && !esAdmin()) { S.tab = 'programas'; history.replaceState(null, '', '#programas'); }
  document.querySelectorAll('.nav button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === S.tab)));
  const pend = S.envios.filter(e => e.estado === 'borrador').length;
  $('#t-sponsors').innerHTML = 'Sponsors' + (pend ? `<span class="badge">${pend}</span>` : '');
  for (const t of ['programas', 'informes', 'calendario', 'sponsors', 'metricas', 'equipo']) $('#v-' + t).hidden = S.tab !== t;
  if (S.tab === 'programas') renderProgramas();
  if (S.tab === 'informes') renderInformes();
  if (S.tab === 'calendario') renderCalendario();
  if (S.tab === 'sponsors') renderSponsors();
  if (S.tab === 'metricas') renderMetricas();
  if (S.tab === 'equipo') renderEquipo();
  if (S.abierta) renderFicha();
  refrescarPubAbierta();
  refrescarProgAbierto();
}

/* ================= PROGRAMAS ================= */
function tarjetaPrograma(p) {
  const fecha = p.fecha ? `<span class="chip line">dom ${esc(fechaCorta(p.fecha))}</span>` : '<span class="chip warn">sin fecha</span>';
  const yt = `<span class="pubs"><span class="pub ${p.yt ? 'on' : ''}">YT</span></span>`;
  const falta = [p.etapa >= 4 && !p.yt && '<span class="chip alert">falta YouTube</span>',
    { programada: '<span class="chip ok">⏱ programado en YouTube</span>', publicando: '<span class="chip warn">⏳ publicando</span>', error: '<span class="chip alert">⚠️ error al publicar</span>' }[p.pub_estado],
    faltanRelacionados(p) && '<span class="chip alert" title="Asignar el programa completo como video relacionado de cada bloque, en YouTube Studio">falta video relacionado</span>']
    .filter(Boolean).join('');
  const notas = S.notas.filter(n => n.programa_id === p.id);
  return `<div class="card" role="button" tabindex="0" draggable="true" data-prog="${esc(p.id)}">
    <span class="tt"><span>${p.numero ? 'ADM #' + esc(p.numero) : 'Programa'}</span></span>
    ${p.invitado ? `<span class="meta">${esc(p.invitado)}</span>` : ''}
    <span class="flags">${fecha}${yt}</span>
    ${falta ? `<span class="flags">${falta}</span>` : ''}
    ${notas.length ? `<span class="notas-prog">${notas.map(chipNota).join('')}</span>` : ''}
    ${p.pendientes ? `<span class="pend">${esc(p.pendientes)}</span>` : ''}
  </div>`;
}

function renderProgramas() {
  const v = $('#v-programas');
  const ps = S.programas, dom = iso(proximoDomingo());
  const prox = ps.find(p => p.fecha === dom);
  const stats = [
    [prox ? '#' + (prox.numero ?? '') : '—', prox ? `este domingo · ${prox.invitado || 'sin invitado'}` : 'no hay programa cargado para este domingo', !prox],
    [ps.filter(p => p.etapa < 3).length, 'en producción'],
    [ps.filter(p => p.etapa === 3).length, 'entregados al canal'],
    [ps.filter(p => p.etapa >= 4 && !p.yt).length, 'salieron y faltan en YouTube', ps.some(p => p.etapa >= 4 && !p.yt)],
  ];
  v.innerHTML = `
    <div class="tira">${stats.map(([n, l, a]) => `<div class="${a ? 'alerta' : ''}"><span class="n">${n}</span><span class="l">${esc(l)}</span></div>`).join('')}</div>
    <div class="barra"><span></span><div class="herr"><button class="btn" data-nuevo-programa>+ Nuevo programa</button></div></div>
    <div class="tablero">${ETAPAS_PROG.map((et, i) => {
      const fin = i === ETAPAS_PROG.length - 1;
      let items = ps.filter(p => p.etapa === i).sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9'));
      if (fin) items.reverse();
      const ocultos = fin && !S.progTodos ? Math.max(items.length - SALIO_VISIBLES, 0) : 0;
      const mas = fin && items.length > SALIO_VISIBLES
        ? `<button class="btn quiet small" data-prog-todos>${S.progTodos ? 'Ver solo los últimos' : `Ver ${ocultos} anteriores`}</button>` : '';
      if (ocultos) items = items.slice(0, SALIO_VISIBLES);
      return `<div class="col ${fin ? 'fin' : ''}" data-soltar-etapa="${i}"><h3><span>${et}</span><span>${ps.filter(p => p.etapa === i).length}</span></h3><div class="cards">${items.length ? items.map(tarjetaPrograma).join('') : '<div class="vacio">Nada acá.</div>'}${mas}</div></div>`;
    }).join('')}</div>`;
}

/* ---------- programa en YouTube: completo + entrevista (B2) + B3 si se tilda (lo publica GitHub Actions; lo disparan Supabase y estos botones).
   El B1 no se sube suelto (Juandi, 2026-11-20): los títulos llevan el nombre del entrevistado o el tema, no "B1/B2/B3". ---------- */
const BLOQUES = [1, 2, 3];
const faltanRelacionados = (p) => !!idYoutube(p.yt_completo) && BLOQUES.some(b => idYoutube(p[`yt_b${b}`]) && !p[`relacionado_b${b}`]);
const clavePubProg = (p) => `${p.pub_progreso}|${p.pub_estado}|${p.pub_detalle}`;
function progresoProg(p) {
  const pct = Math.max(0, Math.min(100, p.pub_progreso)), largo = 113.1;
  return `<div class="progreso" role="status" aria-live="polite">
    <span class="anillo"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" class="fondo"/><circle cx="22" cy="22" r="18" class="avance" style="stroke-dashoffset:${(largo * (1 - pct / 100)).toFixed(1)}"/></svg><b>${pct}%</b></span>
    <div><b>Subiendo el programa a YouTube</b><div class="nota">${esc(p.pub_detalle || 'Arrancando…')}</div>
    <div class="nota">Podés cerrar esta ventana: sigue sola. Si hay que recomprimir el completo, tarda unos 15 minutos.</div></div>
  </div>`;
}
function bloquePubProg(p) {
  if (p.pub_progreso > 0 && p.pub_progreso < 100) return progresoProg(p);
  const estado = p.pub_detalle ? `<div class="nota pub-estado ${esc(p.pub_estado)}">${p.pub_estado === 'error' ? '⚠️' : p.pub_estado === 'programada' ? '⏱' : '✅'} ${esc(p.pub_detalle)}</div>` : '';
  const botones = puedePublicar()
    ? `<button type="button" class="btn" id="p-aplicar" title="Sube lo que falte y aplica títulos y descripciones; sale el domingo a las 19:00">Aplicar en YouTube</button><button type="button" class="btn quiet" id="p-publicar-ahora">Publicar ahora</button>`
    : '<span class="nota">Publican Floppy o Juandi.</span>';
  return `${estado}<div class="acciones" id="p-pub-zona">${botones}</div>`;
}
function refrescarProgAbierto() {
  const caja = $('#p-pub'), id = $('#f-programa').dataset.id;
  if (!caja || !$('#d-programa').open || !id) return;
  const p = S.programas.find(x => x.id === id);
  if (p && caja.dataset.clave !== clavePubProg(p)) { caja.dataset.clave = clavePubProg(p); caja.innerHTML = bloquePubProg(p); }
}
function linkYt(url, texto) { return idYoutube(url) ? `<a href="https://youtu.be/${esc(idYoutube(url))}" target="_blank" rel="noopener">${texto} ↗</a>` : ''; }

function abrirPrograma(id) {
  const p = id ? S.programas.find(x => x.id === id) : null;
  const ultimo = [...S.programas].sort((a, b) => (b.numero || 0) - (a.numero || 0))[0];
  let fechaNueva = '';
  if (!p && ultimo?.fecha) { const d = parse(ultimo.fecha); d.setDate(d.getDate() + 7); fechaNueva = iso(d); }
  const n = p ? p.numero : (ultimo?.numero || 0) + 1, inv = p?.invitado || 'invitado';
  const abierta = !p ? 1 : (p.link_b1 || p.yt_completo || p.titulo_b1) ? 3 : 1;
  const seccion = (i, titulo, quien, cuerpo) => `<details ${abierta === i ? 'open' : ''}><summary>${i} · ${titulo} <span class="nota">${quien}</span></summary><div class="cuerpo">${cuerpo}</div></details>`;
  const texto = (clave, titulo, ph) => `
      <label class="f"><span>${titulo}</span><input id="p-titulo-${clave}" maxlength="100" value="${esc(p?.[`titulo_${clave}`])}" placeholder="${esc(ph)}"></label>
      <label class="f"><span>Descripción</span><textarea id="p-desc-${clave}" rows="4" placeholder="Si no ponés capítulos (0:00 …), se agregan solos.">${esc(p?.[`desc_${clave}`])}</textarea></label>`;
  const f = $('#f-programa');
  f.innerHTML = `
    <h3>${p ? `ADM #${esc(p.numero)}${p.invitado ? ' · ' + esc(p.invitado) : ''}` : 'Nuevo programa'}</h3>
    ${seccion(1, 'Programa', '', `
    <div class="campos">
      <label class="f"><span>Número</span><input id="p-numero" type="number" min="1" value="${esc(n)}"></label>
      <label class="f"><span>Domingo de emisión</span><input id="p-fecha" type="date" value="${esc(p ? p.fecha : fechaNueva)}"></label>
    </div>
    <label class="f"><span>Invitado</span><input id="p-invitado" value="${esc(p?.invitado)}"></label>
    <div class="f"><span>Etapa</span><div class="opciones">${ETAPAS_PROG.map((e, i) => `<button type="button" class="op" data-etapa-prog="${i}" aria-pressed="${(p?.etapa ?? 0) === i}">${e}</button>`).join('')}</div></div>
    <label class="f"><span>Carpeta (dentro de Programas\\2026)</span><input id="p-carpeta" value="${esc(p?.carpeta)}"></label>
    <div class="f"><span>Publicado</span><div class="checks"><label><input type="checkbox" id="p-yt" ${p?.yt ? 'checked' : ''}> YouTube</label></div></div>
    <label class="f"><span>Pendientes (uno por línea)</span><textarea id="p-pendientes">${esc(p?.pendientes)}</textarea></label>`)}
    ${seccion(2, 'Bloques finales', 'se completan solos el sábado 14:00 desde CANAL ONCE', BLOQUES.map(b => `
      <label class="f"><span>Bloque ${b}</span><input id="p-link-b${b}" type="url" value="${esc(p?.[`link_b${b}`])}" placeholder="https://drive.google.com/…"></label>`).join(''))}
    ${seccion(3, 'YouTube', 'títulos y descripciones antes del domingo 18:30', `
      <div class="nota">El sábado 14:00 se suben solos el programa completo y la entrevista (B2) y le llega un mail a Floppy. El B1 no se sube suelto. Salen a las 19:00: <b>completo el domingo, entrevista el miércoles y B3 el jueves (solo si está tildado)</b>. Los recaps, desde Informes: ping pong el lunes, B2 el viernes y B3 el sábado; el martes queda para un rescate. Títulos con el nombre del entrevistado o el tema, sin "B1/B2/B3". El domingo 18:30 se aplica lo que esté cargado acá. Si un título queda vacío, sale uno provisorio.</div>
      ${texto('completo', 'Programa completo · título', `${inv} | Aire de Mar #${n} (programa completo)`)}
      ${texto('b2', 'Entrevista (B2) · título', `${inv}, a qué se dedica | Aire de Mar`)}
      <div class="checks"><label><input type="checkbox" id="p-sube-b3" ${p?.sube_b3 ? 'checked' : ''}> Subir también el B3 como video propio (solo si es una nota con un tema que alguien buscaría)</label></div>
      ${texto('b3', 'B3 · título (si se sube)', 'Tema del informe, como se buscaría | Aire de Mar')}
      <div class="nota">${[linkYt(p?.yt_completo, 'Completo'), ...BLOQUES.map(b => linkYt(p?.[`yt_b${b}`], b === 2 ? 'Entrevista' : 'B' + b))].filter(Boolean).join(' · ')}</div>
      ${p ? `<div class="publicar" id="p-pub" data-clave="${esc(clavePubProg(p))}">${bloquePubProg(p)}</div>` : ''}`)}
    ${seccion(4, 'Videos relacionados', 'la entrevista lleva al completo (se asigna a mano en Studio)', `
      <div class="checks" style="flex-direction:column;align-items:flex-start">${BLOQUES.filter(b => b === 2 || idYoutube(p?.[`yt_b${b}`])).map(b => `
        <label><input type="checkbox" id="p-rel-b${b}" ${p?.[`relacionado_b${b}`] ? 'checked' : ''}> ${b === 2 ? 'La entrevista' : 'B' + b} tiene al programa completo como video relacionado
        ${idYoutube(p?.[`yt_b${b}`]) ? `· <a href="https://studio.youtube.com/video/${esc(idYoutube(p[`yt_b${b}`]))}/edit" target="_blank" rel="noopener">abrir en Studio ↗</a>` : ''}</label>`).join('')}</div>`)}
    <div class="acciones" style="justify-content:space-between">
      <span id="p-borrar-zona">${p ? '<button type="button" class="btn danger" id="p-borrar">Borrar</button>' : ''}</span>
      <span class="acciones"><button type="button" class="btn quiet" id="p-cancelar">Cancelar</button><button type="submit" class="btn">Guardar</button></span>
    </div>`;
  f.dataset.id = p ? p.id : '';
  f.dataset.etapa = String(p?.etapa ?? 0);
  inicialPrograma = p ? leerFormPrograma() : null;
  $('#d-programa').showModal();
}

$('#f-programa').addEventListener('click', async (ev) => {
  const t = ev.target.closest('button'); if (!t) return;
  const f = $('#f-programa');
  if (t.dataset.etapaProg) { f.dataset.etapa = t.dataset.etapaProg; f.querySelectorAll('[data-etapa-prog]').forEach(b => b.setAttribute('aria-pressed', String(b === t))); }
  if (t.id === 'p-cancelar') $('#d-programa').close();
  if (t.id === 'p-borrar') { $('#p-borrar-zona').innerHTML = '<span class="acciones"><span class="nota">¿Borrar este programa?</span><button type="button" class="btn danger" id="p-si">Sí, borrar</button><button type="button" class="btn quiet" id="p-no">No</button></span>'; }
  if (t.id === 'p-no') $('#p-borrar-zona').innerHTML = '<button type="button" class="btn danger" id="p-borrar">Borrar</button>';
  if (t.id === 'p-si') { if (await escribir(sb.from('programas').delete().eq('id', f.dataset.id), 'Programa borrado.')) { $('#d-programa').close(); await cargar('programas'); render(); } }
  if (t.id === 'p-publicar-ahora') { $('#p-pub-zona').innerHTML = '<span class="nota">¿Publicar ya en YouTube el completo y la entrevista?</span><button type="button" class="btn" id="p-publicar-si">Sí, publicar</button><button type="button" class="btn quiet" id="p-publicar-no">No</button>'; }
  if (t.id === 'p-publicar-no') { const p = S.programas.find(x => x.id === f.dataset.id); $('#p-pub').innerHTML = bloquePubProg(p); }
  if (t.id === 'p-aplicar' || t.id === 'p-publicar-si') {
    if (!(await guardarPrograma())) return;
    const { error } = await sb.rpc('publicar_programa', { p_id: f.dataset.id, p_modo: t.id === 'p-aplicar' ? 'aplicar' : 'ahora' });
    if (error) { toast('No se pudo: ' + error.message); return; }
    await cargar('programas'); render(); refrescarProgAbierto();  // queda abierta mostrando el avance
  }
});
function leerFormPrograma() {
  const f = $('#f-programa'), val = (id) => $(id).value.trim();
  const body = {
    numero: Number($('#p-numero').value) || null, fecha: $('#p-fecha').value || null, invitado: val('#p-invitado'),
    etapa: Number(f.dataset.etapa || 0), carpeta: val('#p-carpeta'), yt: $('#p-yt').checked, pendientes: val('#p-pendientes'),
    sube_b3: $('#p-sube-b3').checked,
  };
  for (const c of ['completo', 'b2', 'b3']) { body[`titulo_${c}`] = val(`#p-titulo-${c}`); body[`desc_${c}`] = val(`#p-desc-${c}`); }
  for (const b of BLOQUES) { body[`link_b${b}`] = val(`#p-link-b${b}`); body[`relacionado_b${b}`] = $(`#p-rel-b${b}`)?.checked ?? false; }
  return body;
}
let inicialPrograma = null;  // misma idea que en las notas: guardar solo lo que se cambió (el proceso del sábado carga links mientras tanto)
async function guardarPrograma(ok) {
  const id = $('#f-programa').dataset.id, body = leerFormPrograma();
  if (!id) return escribir(sb.from('programas').insert(body), ok);
  const cambios = Object.fromEntries(Object.entries(body).filter(([k, v]) => !inicialPrograma || JSON.stringify(v) !== JSON.stringify(inicialPrograma[k])));
  if (!Object.keys(cambios).length) { if (ok) toast(ok); return true; }
  const res = await escribir(sb.from('programas').update(cambios).eq('id', id), ok);
  if (res) inicialPrograma = { ...inicialPrograma, ...cambios };
  return res;
}
$('#f-programa').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const id = $('#f-programa').dataset.id;
  if (await guardarPrograma(id ? 'Programa guardado.' : 'Programa creado.')) { $('#d-programa').close(); await cargar('programas'); render(); }
});

/* ================= INFORMES ================= */
/* La etapa no se elige: sale de lo que ya está cargado. Graba → edita → coordina → se publica. */
function etapaNota(n) {
  // Publicada = salió en todos los destinos tildados (no alcanza con uno: ej. Reel a mano y falta el Short)
  const ig = n.pub_ig === false || !!n.link_ig, yt = n.pub_yt === false || !!n.link_yt_short;
  if ((n.link_ig || n.link_yt_short) && ig && yt) return 5;
  if (n.aprobado && n.publicar_el) return 4;
  if (n.link_completa && n.link_vertical) return 3;
  if (n.link_completa) return 2;
  if (n.link_crudo || n.link_vertical) return 1;
  return 0;
}
/* La horizontal (nota completa y montaje) la edita siempre la agencia; el vertical, Juandi. */
const EDITOR_HORIZONTAL = 'Agencia Boomer';
const EDITOR_VERTICAL = 'Juandi';
const HINTS_NOTA = ['Falta el link del crudo', `${EDITOR_HORIZONTAL} arma la nota completa`, `${EDITOR_VERTICAL} hace el recorte vertical`, 'El coordinador completa textos, aprueba y pone fecha', 'Lista para salir en la fecha', ''];
const HORA_PUBLICAR = '19:00';
/* Semana de un programa (días después del domingo de emisión): en YouTube el completo, la entrevista (B2) y el B3 si se tilda;
   recaps (Reel + Short): el del B1 (ping pong) el mismo lunes, el del B2 el viernes y el del B3 el sábado,
   para que el invitado no salga dos días seguidos en IG. El martes queda para un rescate. */
const DIA_YT = { completo: 0, 2: 3, 3: 4 };   // el B1 ya no se sube suelto
const DIA_RECAP = { 1: 1, 2: 5, 3: 6 };
function diaMas(fecha, dias) { const d = parse(fecha); d.setDate(d.getDate() + dias); return iso(d); }
const programa = (id) => S.programas.find(p => p.id === id);
const nombrePrograma = (p) => p ? `ADM #${p.numero ?? '?'}${p.fecha ? ' · ' + fechaCorta(p.fecha) : ''}${p.invitado ? ' · ' + p.invitado : ''}` : '';
const diaPub = (n) => n.publicar_el ? iso(new Date(n.publicar_el)) : '';
const horaPub = (n) => n.publicar_el ? new Date(n.publicar_el).toTimeString().slice(0, 5) : HORA_PUBLICAR;
function fechaHora(dia, hora) { if (!dia) return null; const [y, m, d] = dia.split('-').map(Number), [hh, mm] = (hora || HORA_PUBLICAR).split(':').map(Number); return new Date(y, m - 1, d, hh, mm).toISOString(); }
/* El "video relacionado" del Short no se puede asignar ni leer por la API de YouTube: queda registrado a mano. */
const idYoutube = (url) => ((url || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/)([\w-]{11})/) || [])[1] || '';
const faltaRelacionado = (n) => !!(n.link_yt_short && n.link_yt_completa && !n.yt_relacionado);
const entrevistadosCorto =(n) => (n.entrevistados || '').split('\n').map(s => s.trim()).filter(Boolean).join(' · ');

function notasFiltradas() { return S.resp ? S.notas.filter(n => [n.grabo, n.editor, n.editor_vertical].includes(S.resp)) : S.notas; }

function tarjetaNota(n) {
  const e = etapaNota(n), p = programa(n.programa_id);
  const prog = p ? `<span class="chip line">ADM #${esc(p.numero ?? '?')}${n.bloque ? ' · B' + esc(n.bloque) : ''}</span>` : (e >= 3 ? '<span class="chip warn">sin programa</span>' : '');
  const pub = n.publicar_el ? `<span class="chip line">redes ${esc(fechaCorta(diaPub(n)))} ${esc(horaPub(n))}</span>` : '';
  const faltan =
    ({ programada: '<span class="chip ok">⏱ programada</span>', publicando: '<span class="chip warn">⏳ publicando</span>', error: '<span class="chip alert">⚠️ error al publicar</span>' }[n.pub_estado] || '') +
    (faltaRelacionado(n) ? '<span class="chip alert" title="Asignar la nota completa como video relacionado del Short en YouTube Studio">falta video relacionado</span>' : '');
  const act = pasoActual(n), hecho = pasosHechos(n)[act];
  const proximo = hecho ? '' : `<span class="proximo-paso">→ ${PASOS_NOTA[act]} · ${esc(quienPaso(n, act))}</span>`;
  return `<div class="card" role="button" tabindex="0" draggable="true" data-nota="${esc(n.id)}">
    <span class="tt"><span>${esc(n.titulo)}</span>${puntosNota(n)}</span>
    ${proximo}
    ${n.entrevistados ? `<span class="meta">${esc(entrevistadosCorto(n))}</span>` : ''}
    ${prog || pub || faltan ? `<span class="flags">${prog}${pub}${faltan}</span>` : ''}
    ${n.pendientes ? `<span class="pend">${esc(n.pendientes)}</span>` : ''}
  </div>`;
}

function barraNotas(izq = '') {
  const opcResp = ['', ...new Set([...responsables(), ...S.notas.flatMap(n => [n.grabo, n.editor, n.editor_vertical]).filter(Boolean)])];
  return `<div class="barra">${izq || '<span></span>'}
      <div class="herr">
        <select id="f-resp" aria-label="Quién graba o edita">${opcResp.map(r => `<option value="${esc(r)}" ${r === S.resp ? 'selected' : ''}>${r ? esc(r) : 'Todo el equipo'}</option>`).join('')}</select>
        <button class="btn" data-nueva-nota>+ Nueva nota</button>
      </div>
    </div>`;
}

function chipNota(n) {
  return `<div class="chip-nota e${etapaNota(n)}" role="button" tabindex="0" draggable="true" data-nota="${esc(n.id)}" title="${esc(n.titulo)} · ${esc(ETAPAS_NOTA[etapaNota(n)])}${n.publicar_el ? ' · ' + esc(horaPub(n)) : ''}">${esc(n.titulo)}</div>`;
}

function renderInformes() {
  const v = $('#v-informes');
  const ns = S.notas, cuenta = (i) => ns.filter(n => etapaNota(n) === i).length;
  const stats = [
    [cuenta(0), 'sin link del crudo', cuenta(0) > 0],
    [cuenta(1) + cuenta(2), 'en edición (horizontal o vertical)'],
    [cuenta(3), 'esperan al coordinador', cuenta(3) > 0],
    [cuenta(4), 'programadas para redes'],
    [cuenta(5), 'publicadas'],
    [ns.filter(faltaRelacionado).length, 'Shorts sin video relacionado', ns.some(faltaRelacionado)],
  ];
  const lista = notasFiltradas();
  v.innerHTML = `
    <div class="tira">${stats.map(([n, l, a]) => `<div class="${a ? 'alerta' : ''}"><span class="n">${n}</span><span class="l">${l}</span></div>`).join('')}</div>
    ${barraNotas()}
    <div class="tablero">${ETAPAS_NOTA.map((et, i) => {
      const numProg = (n) => programa(n.programa_id)?.numero ?? 999;  // sin programa = lo más nuevo
      const items = lista.filter(n => etapaNota(n) === i).sort((a, b) => i >= 4
        ? (b.publicar_el || '').localeCompare(a.publicar_el || '')
        : numProg(b) - numProg(a) || (b.creado || '').localeCompare(a.creado || ''));
      const todas = S.colTodas.has(i), visibles = todas ? items : items.slice(0, NOTAS_VISIBLES);
      const mas = items.length > NOTAS_VISIBLES ? `<button class="btn quiet small" data-col-todas="${i}">${todas ? 'Ver menos' : `Ver ${items.length - NOTAS_VISIBLES} más`}</button>` : '';
      return `<div class="col ${i === 5 ? 'fin' : ''}"><h3><span>${et}</span><span>${items.length}</span></h3>${HINTS_NOTA[i] ? `<div class="hint">${HINTS_NOTA[i]}</div>` : ''}<div class="cards">${items.length ? visibles.map(tarjetaNota).join('') : '<div class="vacio">Nada acá.</div>'}${mas}</div></div>`;
    }).join('')}</div>`;
}

/* El calendario muestra cuándo sale cada nota en redes; los domingos llevan el programa que va por TV. */
function renderCalendario() {
  const v = $('#v-calendario');
  const lista = notasFiltradas();
  const clasico = S.calVista === 'clasico';
  const mes = new Date(S.calMes.getFullYear(), S.calMes.getMonth(), 1);
  const nombreMes = mes.toLocaleDateString('es-UY', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase());
  const izq = `<div class="herr"><div class="sub" role="tablist"><button data-calvista="clasico" aria-selected="${clasico}">Clásico</button><button data-calvista="lista" aria-selected="${!clasico}">Lista</button></div>` +
    (clasico ? `<div class="mes-nav"><button class="btn quiet small" data-calmes="-1" aria-label="Mes anterior">‹</button><b class="mes-nombre">${esc(nombreMes)}</b><button class="btn quiet small" data-calmes="1" aria-label="Mes siguiente">›</button><button class="btn quiet small" data-calmes="hoy">Hoy</button></div>` : '') + '</div>';
  const sin = lista.filter(n => !n.publicar_el && etapaNota(n) < 5);
  const progDel = (s) => S.programas.find(p => p.fecha === s);
  const ytDel = (s) => S.programas.flatMap(p => p.fecha ? Object.entries(DIA_YT).filter(([, d]) => diaMas(p.fecha, d) === s)
    .filter(([c]) => c !== '3' || p.sube_b3).map(([c]) => `YT · #${p.numero} ${c === 'completo' ? 'completo' : c === '2' ? 'entrevista' : 'B3'}`) : []);
  let cuerpo;
  if (clasico) {
    const offset = (mes.getDay() + 6) % 7, total = Math.ceil((offset + new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate()) / 7) * 7;
    const hoy = hoyIso();
    const dias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<div class="cab">${d}</div>`).join('');
    const celdas = Array.from({ length: total }, (_, i) => {
      const d = new Date(mes.getFullYear(), mes.getMonth(), 1 - offset + i), s = iso(d), p = progDel(s);
      const items = lista.filter(n => diaPub(n) === s).sort((a, b) => a.publicar_el.localeCompare(b.publicar_el));
      return `<div class="dia ${d.getMonth() !== mes.getMonth() ? 'fuera' : ''} ${s === hoy ? 'hoy' : ''} ${d.getDay() === 0 ? 'domingo' : ''}" data-soltar-fecha="${s}"><span class="num">${d.getDate()}</span>${p ? `<span class="tv-dia" title="${esc(nombrePrograma(p))}">TV · ADM #${esc(p.numero ?? '?')}</span>` : ''}${ytDel(s).map(t => `<span class="tv-dia yt-dia">${esc(t)}</span>`).join('')}${items.map(chipNota).join('')}</div>`;
    }).join('');
    cuerpo = `<div class="grilla-wrap"><div class="grilla">${dias}${celdas}</div></div>
      <div class="sinfecha" data-soltar-fecha=""><h4>Sin fecha para redes <span>${sin.length}</span></h4><div class="items">${sin.length ? sin.map(chipNota).join('') : '<div class="nota">Todas tienen fecha.</div>'}</div></div>`;
  } else {
    const hoy = hoyIso(), dias = new Set([hoy]);
    lista.forEach(n => { const s = diaPub(n); if (s && s >= iso(new Date(Date.now() - 14 * 864e5))) dias.add(s); });
    let html = [...dias].sort().map(s => {
      const items = lista.filter(n => diaPub(n) === s).sort((a, b) => a.publicar_el.localeCompare(b.publicar_el)), d = parse(s), p = progDel(s);
      const dia = d.toLocaleDateString('es-UY', { weekday: 'long' });
      return `<div class="dom ${s < hoy ? 'pasado' : ''} ${s === hoy ? 'proximo' : ''}" data-soltar-fecha="${s}">
        <div class="d"><b>${d.getDate()} ${MESES[d.getMonth()]}</b><span>${esc(dia)}${p ? ` · TV ADM #${esc(p.numero ?? '?')}` : ''}</span>${s === hoy ? '<br><em>Hoy</em>' : ''}</div>
        <div class="items">${items.length ? items.map(tarjetaNota).join('') : '<div class="nota">Nada para publicar.</div>'}</div></div>`;
    }).join('');
    html += `<div class="dom" data-soltar-fecha=""><div class="d"><b>Sin fecha</b><span>${sin.length} nota${sin.length === 1 ? '' : 's'}</span></div><div class="items">${sin.length ? sin.map(tarjetaNota).join('') : '<div class="nota">Todas tienen fecha.</div>'}</div></div>`;
    cuerpo = `<div class="cal">${html}</div>`;
  }
  v.innerHTML = barraNotas(izq) + cuerpo;
}

/* ---------- arrastrar tarjetas: en Programas cambia la etapa, en el calendario el día de redes ---------- */
async function mover(tabla, id, cambio) {
  const n = S[tabla].find(x => x.id === id);
  if (!n || Object.keys(cambio).every(k => n[k] === cambio[k])) return;
  const antes = { ...n };
  Object.assign(n, cambio); render();
  if (!(await escribir(sb.from(tabla).update(cambio).eq('id', id)))) { Object.assign(n, antes); render(); }
}
let arrastrando = null;
document.addEventListener('dragstart', (ev) => {
  const c = ev.target.closest && ev.target.closest('[draggable="true"][data-nota], [draggable="true"][data-prog]'); if (!c) return;
  arrastrando = c.dataset.prog ? { tabla: 'programas', id: c.dataset.prog } : { tabla: 'notas', id: c.dataset.nota };
  ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', arrastrando.id);
  setTimeout(() => c.classList.add('arrastrando'), 0);
});
document.addEventListener('dragend', () => { arrastrando = null; document.querySelectorAll('.arrastrando, .sobre').forEach(e => e.classList.remove('arrastrando', 'sobre')); });
const destino = (ev) => {
  const d = ev.target.closest && ev.target.closest('[data-soltar-etapa], [data-soltar-fecha]');
  if (!d || !arrastrando) return null;
  return (d.dataset.soltarEtapa !== undefined) === (arrastrando.tabla === 'programas') ? d : null;
};
document.addEventListener('dragover', (ev) => { const d = destino(ev); if (!d) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; });
document.addEventListener('dragenter', (ev) => { const d = destino(ev); if (d) d.classList.add('sobre'); });
document.addEventListener('dragleave', (ev) => { const d = ev.target.closest && ev.target.closest('.sobre'); if (d && !d.contains(ev.relatedTarget)) d.classList.remove('sobre'); });
document.addEventListener('drop', (ev) => {
  const d = destino(ev); if (!d) return;
  ev.preventDefault();
  const { tabla, id } = arrastrando; arrastrando = null;
  if (tabla === 'programas') mover(tabla, id, { etapa: Number(d.dataset.soltarEtapa) });
  else { const n = S.notas.find(x => x.id === id); mover(tabla, id, { publicar_el: fechaHora(d.dataset.soltarFecha, n && horaPub(n)) }); }
});

/* La nota se trabaja por pasos: arriba la barra (hecho / actual / falta) y abajo solo el paso actual,
   con qué falta y quién lo hace. "Ver todos los datos" muestra el formulario entero. */
const PASOS_NOTA = ['Grabación', 'Horizontal', 'Vertical', 'Textos', 'Programar', 'Publicada'];
const textosListos = (n) => (!n.pub_ig || !!n.copy_ig || !!n.link_ig) && (!n.pub_yt || !!n.yt_titulo || !!n.link_yt_short);
function pasosHechos(n) {
  const pub = etapaNota(n) === 5;
  // La grabación cuenta como hecha si ya hay edición (notas viejas sin link del crudo)
  return [!!(n.link_crudo || n.link_completa || n.link_vertical) || pub, !!n.link_completa || pub, !!n.link_vertical || pub, textosListos(n) || pub,
          (n.aprobado && !!n.publicar_el) || pub, pub && !faltaRelacionado(n)];
}
function pasoActual(n) {
  if (!n) return 0;
  const h = pasosHechos(n), i = h.indexOf(false);
  return i === -1 ? 5 : i;
}
function quienPaso(n, i) {
  return [n?.grabo || 'quien graba', n?.editor || EDITOR_HORIZONTAL, n?.editor_vertical || EDITOR_VERTICAL,
          'coordinación', 'Floppy o Juandi', 'Floppy o Juandi'][i];
}
function quePasoFalta(n, i) {
  if (!n) return 'Cargá el rótulo, quiénes hablan y el link del crudo en Drive.';
  const hechos = pasosHechos(n);
  if (hechos[i]) return i === 5 ? 'Todo listo: publicada y con su video relacionado.' : 'Hecho. Podés revisarlo o corregirlo acá.';
  return [
    'Pegá el link del crudo en Drive y anotá quiénes hablan.',
    `Cuando ${n.editor || EDITOR_HORIZONTAL} termine la nota completa (horizontal, para TV y YouTube), pegá el link acá.`,
    'Pegá el link del vertical (1080×1920, menos de 300 MB). Si el Reel ya salió a mano, pegá el link del Reel.',
    'Elegí programa y bloque, dónde se publica y escribí los textos.',
    n.pub_estado === 'error' ? 'La publicación falló: mirá el detalle, corregí y probá de nuevo.' : 'Revisá día y hora y tocá Programar, o Publicar ahora.',
    n.link_yt_short && n.link_yt_completa && !n.yt_relacionado ? 'Falta asignar la nota completa como video relacionado del Short (en Studio) y tildarlo.' : 'Esperando que salga en redes.',
  ][i];
}
function barraPasos(n, actual) {
  const hechos = n ? pasosHechos(n) : [];
  return `<ol class="pasos" aria-label="Pasos de la nota">${PASOS_NOTA.map((p, i) => `
    <li><button type="button" data-ir-paso="${i}" class="${hechos[i] ? 'hecho' : ''} ${i === actual ? 'actual' : ''}" ${!n && i > 0 ? 'disabled' : ''}
      aria-current="${i === actual ? 'step' : 'false'}"><span class="punto">${hechos[i] ? '✓' : i + 1}</span><span class="nombre">${p}</span></button></li>`).join('')}</ol>`;
}
function puntosNota(n) {
  const h = pasosHechos(n), act = pasoActual(n);
  return `<span class="mini-pasos" title="${PASOS_NOTA.map((p, i) => (h[i] ? '✓ ' : '· ') + p).join('  ')}">${h.map((x, i) => `<i class="${x ? 'hecho' : i === act ? 'actual' : ''}"></i>`).join('')}</span>`;
}

function abrirNota(id, paso) {
  const n = id ? S.notas.find(x => x.id === id) : null;
  const actual = paso ?? pasoActual(n);
  const gente = (actual, extra) => [...new Set([extra, ...responsables(), actual].filter(Boolean))];
  const sel = (id, actual, extra) => `<select id="${id}"><option value="">—</option>${gente(actual, extra).map(r => `<option ${r === actual ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>`;
  const progs = [...S.programas].sort((a, b) => (b.numero || 0) - (a.numero || 0));
  const ultimo = PASOS_NOTA.length - 1;
  const seccion = (i, titulo, quien, cuerpo) => `<section class="paso" data-paso="${i - 1}" ${i - 1 === actual ? '' : 'hidden'}>
      <header><span class="nota">Paso ${i} de ${PASOS_NOTA.length} · ${esc(quienPaso(n, i - 1))}</span><h4>${PASOS_NOTA[i - 1]}</h4>
      <p class="que-falta ${n && pasosHechos(n)[i - 1] ? 'ok' : ''}">${esc(quePasoFalta(n, i - 1))}</p></header>
      <div class="cuerpo">${cuerpo}</div>
      ${n ? `<div class="acciones nav-pasos">${i > 1 ? `<button type="button" class="btn quiet small" data-ir-paso="${i - 2}">← ${PASOS_NOTA[i - 2]}</button>` : '<span></span>'}
        ${i - 1 < ultimo - 1 ? `<button type="button" class="btn" data-guardar-seguir="${i}">Guardar y seguir: ${PASOS_NOTA[i]} →</button>` : ''}</div>` : ''}
    </section>`;
  const f = $('#f-nota');
  f.classList.remove('todo');
  f.innerHTML = `
    <h3>${n ? esc(n.titulo) : 'Nueva nota'}</h3>
    ${barraPasos(n, actual)}
    ${seccion(1, 'Grabación', 'quien graba', `
      <label class="f"><span>Rótulo: qué y dónde, como alguien lo buscaría (con esto se arma el título de YouTube)</span><input id="n-titulo" required value="${esc(n?.titulo)}" placeholder="Ej: Test epigenético en Centro Eona · Mural marino de La Pastora"></label>
      <label class="f"><span>Entrevistados (nombre y @ de IG, uno por línea)</span><textarea id="n-entrevistados" placeholder="Paula Rodríguez @paulirodriguez.psi">${esc(n?.entrevistados)}</textarea></label>
      <label class="f"><span>Link del crudo (Google Drive)</span><input id="n-crudo" type="url" value="${esc(n?.link_crudo)}" placeholder="https://drive.google.com/…"></label>
      <label class="f"><span>Quién grabó</span>${sel('n-grabo', n ? n.grabo : S.yo.nombre)}</label>`)}
    ${seccion(2, 'Edición horizontal', 'nota completa: TV y YouTube', `
      <label class="f"><span>Quién edita</span>${sel('n-editor', n ? n.editor : EDITOR_HORIZONTAL, EDITOR_HORIZONTAL)}</label>
      <label class="f"><span>Link nota completa</span><input id="n-completa" type="url" value="${esc(n?.link_completa)}" placeholder="https://drive.google.com/…"></label>`)}
    ${seccion(3, 'Edición vertical', 'recorte: Reel y Short', `
      <label class="f"><span>Quién edita</span>${sel('n-editor-v', n ? n.editor_vertical : EDITOR_VERTICAL)}</label>
      <label class="f"><span>Link recorte vertical · exportar en 1080×1920, menos de 300 MB · Drive o el link del Reel si ya se publicó a mano</span><input id="n-vertical" type="url" value="${esc(n?.link_vertical)}" placeholder="https://drive.google.com/… o https://www.instagram.com/reel/…"></label>
      <label class="f"><span>Portada del Reel (opcional) · imagen 1080×1920 en Drive · es lo que se ve en el perfil</span><input id="n-portada" type="url" value="${esc(n?.link_portada)}" placeholder="https://drive.google.com/…"></label>`)}
    ${seccion(4, 'Textos', 'coordinación', `
      <div class="campos">
        <label class="f"><span>Programa en el que sale</span><select id="n-programa"><option value="">—</option>${progs.map(p => `<option value="${esc(p.id)}" ${p.id === n?.programa_id ? 'selected' : ''}>${esc(nombrePrograma(p))}</option>`).join('')}</select></label>
        <label class="f"><span>Bloque del programa</span><select id="n-bloque"><option value="">—</option>${[1, 2, 3].map(b => `<option value="${b}" ${n?.bloque === b ? 'selected' : ''}>B${b} · recap el ${['', 'lunes', 'viernes', 'sábado'][b]}</option>`).join('')}</select></label>
      </div>
      <div class="f"><span>Publicar en</span><div class="checks">
        <label><input type="checkbox" id="n-pub-ig" ${(n ? n.pub_ig && !n.link_ig : true) ? 'checked' : ''}> Instagram (Reel)</label>
        <label><input type="checkbox" id="n-pub-yt" ${(n ? n.pub_yt && !n.link_yt_short : true) ? 'checked' : ''}> YouTube (Short)</label>
        <label title="Primero lo ve gente que no sigue la cuenta. Se comparte con los seguidores a mano desde la app de IG. No admite collabs."><input type="checkbox" id="n-prueba" ${n?.reel_prueba ? 'checked' : ''}> Reel de prueba (sin collabs; después se comparte con los seguidores desde IG)</label>
        ${n?.link_ig ? '<span class="nota">El Reel ya está publicado: Instagram queda destildado.</span>' : ''}</div></div>
      <label class="f"><span>Copy de IG <span id="n-copy-cuenta"></span></span><textarea id="n-copy" rows="6">${esc(n?.copy_ig)}</textarea></label>
      <label class="f"><span>Collabs de IG (hasta 5 usuarios, sin @; tienen que ser cuentas públicas y aceptar la invitación)</span><input id="n-collabs" value="${esc(n?.colaboradores)}" placeholder="afavordelmar_, ipereyrarivero" autocapitalize="none" spellcheck="false"></label>
      <label class="f"><span>Etiquetados en el Reel (sin @, separados por coma; para quien aparece unos segundos: la collab es para el protagonista)</span><input id="n-etiquetados" value="${esc(n?.etiquetados)}" placeholder="aubodyboarding, emi.nievess_" autocapitalize="none" spellcheck="false"></label>
      <div><button type="button" class="btn quiet small" id="n-desde-copy">Completar YouTube desde el copy</button></div>
      <label class="f"><span>Título de YouTube</span><input id="n-yt-titulo" maxlength="100" value="${esc(n?.yt_titulo)}"></label>
      <label class="f"><span>Descripción de YouTube</span><textarea id="n-yt-desc" rows="5">${esc(n?.yt_descripcion)}</textarea></label>`)}
    ${seccion(5, 'Programar', 'Floppy o Juandi', `
      ${n ? `<div class="nota resumen-destinos">${[n.pub_ig && !n.link_ig ? 'Reel en Instagram' : '', n.pub_yt && !n.link_yt_short ? 'Short en YouTube' : ''].filter(Boolean).join(' + ') || 'Nada para publicar: revisá "Publicar en" en el paso Textos.'}</div>` : ''}
      <div class="campos">
        <label class="f"><span>Día de publicación en redes</span><input id="n-dia" type="date" value="${esc(n ? diaPub(n) : '')}"></label>
        <label class="f"><span>Hora</span><input id="n-hora" type="time" value="${esc(n ? horaPub(n) : HORA_PUBLICAR)}"></label>
      </div>
      ${n ? `<div class="publicar" id="n-pub" data-clave="${esc(clavePub(n))}">${bloquePub(n)}</div>` : ''}`)}
    ${seccion(6, 'Publicada', 'se completa sola al publicar', `
      <label class="f"><span>Reel en IG</span><input id="n-link-ig" type="url" value="${esc(n?.link_ig)}"></label>
      <label class="f"><span>Short en YouTube</span><input id="n-link-short" type="url" value="${esc(n?.link_yt_short)}"></label>
      <label class="f"><span>Nota completa en YouTube</span><input id="n-link-ytc" type="url" value="${esc(n?.link_yt_completa)}"></label>
      <div class="checks"><label><input type="checkbox" id="n-relacionado" ${n?.yt_relacionado ? 'checked' : ''}> El Short tiene la nota completa como "video relacionado" (se asigna a mano en YouTube Studio)</label></div>
      ${idYoutube(n?.link_yt_short) ? `<a class="nota" href="https://studio.youtube.com/video/${esc(idYoutube(n.link_yt_short))}/edit" target="_blank" rel="noopener">Abrir el Short en YouTube Studio ↗</a>` : ''}`)}
    <label class="f solo-todo"><span>Pendientes (uno por línea)</span><textarea id="n-pendientes">${esc(n?.pendientes)}</textarea></label>
    <div class="acciones pie-nota">
      <span id="n-borrar-zona">${n ? '<button type="button" class="btn danger small" id="n-borrar">Borrar</button>' : ''}</span>
      ${n ? '<button type="button" class="btn quiet small" id="n-ver-todo">Ver todos los datos</button>' : ''}
      <span class="acciones"><button type="button" class="btn quiet" id="n-cancelar">Cerrar</button><button type="submit" class="btn ${n ? 'quiet' : ''}">${n ? 'Guardar' : 'Crear nota'}</button></span>
    </div>`;
  f.dataset.id = n ? n.id : '';
  f.dataset.paso = String(actual);
  contarCopy();
  inicialNota = n ? leerFormNota() : null;  // foto de lo que se ve al abrir, para guardar solo lo que cambie
  if (!$('#d-nota').open) $('#d-nota').showModal();
}
function mostrarPaso(i) {
  const f = $('#f-nota'); f.classList.remove('todo'); f.dataset.paso = String(i);
  f.querySelectorAll('.paso').forEach(s => { s.hidden = Number(s.dataset.paso) !== i; });
  f.querySelectorAll('.pasos button').forEach(b => { const a = Number(b.dataset.irPaso) === i; b.classList.toggle('actual', a); b.setAttribute('aria-current', a ? 'step' : 'false'); });
}
/* Título y descripción de YouTube armados con reglas a partir del copy de IG (sin IA, gratis). */
const SUFIJO_SHORT = ' | Aire de Mar #Shorts';
const CTA = '▶️ Mirá la nota completa en nuestro canal de YouTube.';  // estándar desde 2026-10-14 (versión de Floppy)
const sinEmojis = (s) => s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/\s{2,}/g, ' ').trim();
const SOLO_IG = /nota completa|canal de youtube|\breel\b|link en (la )?bio/i;
/* Título del Short: qué y dónde (el rótulo) + quién habla (el primer entrevistado). Así se encuentra en YouTube.
   Si no hay rótulo, cae en la primera frase del copy. */
function tituloShort(rotulo, entrevistados, copy) {
  const persona = sinEmojis(((entrevistados || '').split('\n')[0] || '').replace(/\s*[(@].*$/, '')).trim();
  const que = sinEmojis((rotulo || '').replace(/\s*·\s*/g, ' · ')).trim()
    || (sinEmojis((copy || '').split('\n').find(l => sinEmojis(l)) || '').match(/^.+?[.!?](?=\s|$)/) || [''])[0];
  const base = [que, persona && !que.toLowerCase().includes(persona.toLowerCase()) ? persona : ''].filter(Boolean).join(' | ');
  const max = 100 - ' #Shorts'.length;
  return (base.length > max ? base.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : base) + ' #Shorts';
}
function youtubeDesdeCopy(copy, linkCompleta, rotulo, entrevistados) {
  const lineas = copy.split('\n');
  const titulo = tituloShort(rotulo, entrevistados, copy);
  const cuerpo = lineas.filter(l => !SOLO_IG.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const hashtags = cuerpo.match(/^(#\S+\s*)+$/m);
  const sinTags = hashtags ? cuerpo.replace(hashtags[0], '').trim() : cuerpo;
  const descripcion = [sinTags, linkCompleta ? `${CTA.replace(/\.$/, '')}: ${linkCompleta}` : CTA,
    'Domingos 17:30 por Canal Once Punta del Este.', hashtags ? hashtags[0].trim() : ''].filter(Boolean).join('\n\n');
  return { titulo, descripcion };
}

function contarCopy() { const c = $('#n-copy'), s = $('#n-copy-cuenta'); if (c && s) { s.textContent = `(${c.value.length} de 2200)`; s.style.color = c.value.length > 2200 ? 'var(--bad, #c23b2a)' : ''; } }
$('#f-nota').addEventListener('input', (ev) => { if (ev.target.id === 'n-copy') contarCopy(); });
// Al elegir programa y bloque, propone el día del recap (DIA_RECAP) si todavía no hay fecha
$('#f-nota').addEventListener('change', (ev) => {
  if (!['n-programa', 'n-bloque'].includes(ev.target.id)) return;
  const p = programa($('#n-programa').value), b = Number($('#n-bloque').value);
  if (!p?.fecha || !b || $('#n-dia').value) return;
  $('#n-dia').value = diaMas(p.fecha, DIA_RECAP[b]); $('#n-hora').value = HORA_PUBLICAR;
  toast(`Propuesto: recap del B${b} el ${fechaCorta($('#n-dia').value)} a las ${HORA_PUBLICAR}.`);
});

$('#f-nota').addEventListener('click', async (ev) => {
  const t = ev.target.closest('button'); if (!t) return;
  const f = $('#f-nota');
  if (t.dataset.irPaso !== undefined) { mostrarPaso(Number(t.dataset.irPaso)); return; }
  if (t.id === 'n-ver-todo') {
    const todo = !f.classList.contains('todo');
    f.classList.toggle('todo', todo);
    f.querySelectorAll('.paso').forEach(s => { s.hidden = !todo && Number(s.dataset.paso) !== Number(f.dataset.paso); });
    t.textContent = todo ? 'Ver por pasos' : 'Ver todos los datos';
    return;
  }
  if (t.dataset.guardarSeguir) {
    const body = leerFormNota(), err = errorNota(body);
    if (err) { toast(err); return; }
    if (!(await guardarNota(body, 'Guardado.'))) return;
    await cargar('notas'); render();
    abrirNota(f.dataset.id, Number(t.dataset.guardarSeguir));
    return;
  }
  if (t.id === 'n-cancelar') $('#d-nota').close();
  if (['n-programar', 'n-publicar-ahora', 'n-publicar-si', 'n-cancelar-pub', 'n-ensayo'].includes(t.id)) { await accionPub(t); return; }
  if (t.id === 'n-publicar-no') { const n = S.notas.find(x => x.id === f.dataset.id); $('#n-pub-zona').innerHTML = botonesPub(n); return; }
  if (t.id === 'n-desde-copy') {
    const copy = $('#n-copy').value.trim();
    if (!copy) { toast('Primero escribí el copy de IG.'); return; }
    const { titulo, descripcion } = youtubeDesdeCopy(copy, $('#n-link-ytc').value.trim(), $('#n-titulo').value, $('#n-entrevistados').value);
    $('#n-yt-titulo').value = titulo; $('#n-yt-desc').value = descripcion;
    toast('Título y descripción listos. Revisalos y guardá.');
  }
  if (t.id === 'n-borrar') { $('#n-borrar-zona').innerHTML = '<span class="acciones"><span class="nota">¿Borrar esta nota?</span><button type="button" class="btn danger" id="n-si">Sí, borrar</button><button type="button" class="btn quiet" id="n-no">No</button></span>'; }
  if (t.id === 'n-no') $('#n-borrar-zona').innerHTML = '<button type="button" class="btn danger" id="n-borrar">Borrar</button>';
  if (t.id === 'n-si') { if (await escribir(sb.from('notas').delete().eq('id', f.dataset.id), 'Nota borrada.')) { $('#d-nota').close(); await cargar('notas'); render(); } }
});
function leerFormNota() {
  const val = (id) => $(id).value.trim();
  return {
    titulo: val('#n-titulo'), entrevistados: val('#n-entrevistados'), link_crudo: val('#n-crudo'), grabo: $('#n-grabo').value,
    editor: $('#n-editor').value, link_completa: val('#n-completa'), editor_vertical: $('#n-editor-v').value, link_vertical: val('#n-vertical'), link_portada: val('#n-portada'),
    programa_id: $('#n-programa').value || null, bloque: Number($('#n-bloque').value) || null, copy_ig: val('#n-copy'), yt_titulo: val('#n-yt-titulo'), yt_descripcion: val('#n-yt-desc'),
    colaboradores: val('#n-collabs').split(/[,\s]+/).map(u => u.replace(/^@/, '')).filter(Boolean).join(', '),
    etiquetados: val('#n-etiquetados').split(/[,\s]+/).map(u => u.replace(/^@/, '')).filter(Boolean).join(', '),
    publicar_el: fechaHora($('#n-dia').value, $('#n-hora').value),
    link_ig: val('#n-link-ig'), link_yt_short: val('#n-link-short'), link_yt_completa: val('#n-link-ytc'), pendientes: val('#n-pendientes'),
    pub_ig: $('#n-pub-ig').checked, pub_yt: $('#n-pub-yt').checked, reel_prueba: $('#n-prueba').checked,
    yt_relacionado: $('#n-relacionado').checked,
  };
}
function errorNota(body) {
  if (!body.titulo) return 'Poné un rótulo.';
  if (body.copy_ig.length > 2200) return 'El copy de IG pasa los 2200 caracteres.';
  if (body.colaboradores.split(', ').filter(Boolean).length > 5) return 'Instagram permite hasta 5 collabs.';
  if (body.etiquetados.split(', ').filter(Boolean).length > 20) return 'Instagram permite hasta 20 etiquetados.';
  return '';
}
/* Al guardar se mandan solo los campos que la persona cambió desde que abrió la ventana: así no se pisa
   lo que el sistema cargó mientras tanto (ej. el link del Short que guarda la publicación automática). */
let inicialNota = null;
async function guardarNota(body, ok) {
  const id = $('#f-nota').dataset.id;
  if (!id) return escribir(sb.from('notas').insert(body), ok);
  const cambios = Object.fromEntries(Object.entries(body).filter(([k, v]) => !inicialNota || JSON.stringify(v) !== JSON.stringify(inicialNota[k])));
  if (!Object.keys(cambios).length) { if (ok) toast(ok); return true; }
  const res = await escribir(sb.from('notas').update(cambios).eq('id', id), ok);
  if (res) inicialNota = { ...inicialNota, ...cambios };
  return res;
}
$('#f-nota').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = $('#f-nota'), body = leerFormNota(), err = errorNota(body);
  if (err) { toast(err); return; }
  const n = f.dataset.id && S.notas.find(x => x.id === f.dataset.id);
  const cambioFecha = n && n.pub_estado === 'programada' && body.publicar_el !== new Date(n.publicar_el).toISOString();
  if (cambioFecha && !puedePublicar()) { toast('La nota está programada: solo Floppy o Juandi pueden cambiarle la fecha.'); return; }
  if (!(await guardarNota(body, f.dataset.id ? 'Nota guardada.' : 'Nota creada.'))) return;
  if (cambioFecha) await llamarPublicar(f.dataset.id, body.publicar_el);
  $('#d-nota').close(); await cargar('notas'); render();
});

/* ---------- publicación en IG y YouTube (la hace GitHub Actions; la dispara Supabase) ---------- */
const puedePublicar = () => ['juandi', 'floppy'].includes(S.yo?.usuario);
const destinosNota = (n) => [n.pub_ig !== false && !n.link_ig && 'Instagram', n.pub_yt !== false && !n.link_yt_short && 'YouTube'].filter(Boolean).join(' y ') || 'redes';
function estadoPub(n) {
  const cuando = n.publicar_el ? `${fechaCorta(diaPub(n))} ${horaPub(n)}` : '';
  const txt = {
    programada: `⏱ Programada para el ${cuando}: sale sola en ${destinosNota(n)}.`,
    publicando: `⏳ Publicando… ${n.pub_detalle}`,
    publicada: `✅ ${n.pub_detalle || 'Publicada'}`,
    error: `⚠️ No se pudo publicar. ${n.pub_detalle}`,
  }[n.pub_estado] || n.pub_detalle;
  return txt ? `<div class="nota pub-estado ${esc(n.pub_estado)}">${esc(txt)}</div>` : '';
}
/* Publicación en curso (1-99 %): círculo de avance que se actualiza en vivo con los cambios de la base. */
const enCurso = (n) => n.pub_progreso > 0 && n.pub_progreso < 100;
const clavePub = (n) => `${n.pub_progreso}|${n.pub_estado}|${n.pub_detalle}`;
function progresoPub(n) {
  const p = Math.max(0, Math.min(100, n.pub_progreso)), largo = 113.1;
  return `<div class="progreso" role="status" aria-live="polite">
    <span class="anillo"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" class="fondo"/><circle cx="22" cy="22" r="18" class="avance" style="stroke-dashoffset:${(largo * (1 - p / 100)).toFixed(1)}"/></svg><b>${p}%</b></span>
    <div><b>${n.pub_estado === 'publicando' ? `Publicando en ${[n.pub_ig !== false && 'Instagram', n.pub_yt !== false && 'YouTube'].filter(Boolean).join(' y ')}` : 'Probando sin publicar'}</b><div class="nota">${esc(n.pub_detalle || 'Arrancando…')}</div>
    <div class="nota">Podés cerrar esta ventana: sigue sola.</div></div>
  </div>`;
}
function bloquePub(n) {
  if (enCurso(n)) return progresoPub(n);
  const errorEnsayo = n.pub_progreso === -1 && n.pub_estado !== 'error' ? `<div class="nota pub-estado error">⚠️ ${esc(n.pub_detalle)}</div>` : '';
  return `${errorEnsayo || estadoPub(n)}<div class="acciones" id="n-pub-zona">${botonesPub(n)}</div>`;
}
function refrescarPubAbierta() {
  const caja = $('#n-pub'), id = $('#f-nota').dataset.id;
  if (!caja || !$('#d-nota').open || !id) return;
  const n = S.notas.find(x => x.id === id);
  if (!n || caja.dataset.clave === clavePub(n)) return;
  const antes = Number(caja.dataset.clave.split('|')[0]);
  caja.dataset.clave = clavePub(n); caja.innerHTML = bloquePub(n);
  // Terminó una publicación en curso: se vuelve a abrir la nota para que pasos y campos muestren lo nuevo
  if (antes > 0 && antes < 100 && !enCurso(n)) abrirNota(id);
}
function botonesPub(n) {
  if (!puedePublicar()) return '<span class="nota">Programan y publican Floppy o Juandi.</span>';
  if (n.pub_estado === 'publicando' || n.pub_estado === 'publicada') return '';
  const ensayo = '<button type="button" class="btn quiet small" id="n-ensayo" title="Hace todo el recorrido sin publicar nada">Probar sin publicar</button>';
  if (n.pub_estado === 'programada') return `<button type="button" class="btn" id="n-programar">Reprogramar</button><button type="button" class="btn quiet" id="n-cancelar-pub">Cancelar programación</button>${ensayo}`;
  return `<button type="button" class="btn" id="n-programar">Programar</button><button type="button" class="btn quiet" id="n-publicar-ahora">Publicar ahora</button>${ensayo}`;
}
async function llamarPublicar(id, cuando, ensayo = false) {
  const { data, error } = await sb.rpc('publicar_nota', { p_id: id, p_cuando: cuando, p_ensayo: ensayo });
  if (error) { toast('No se pudo: ' + error.message); return false; }
  if (data === 'programada') { const n = S.notas.find(x => x.id === id); toast(`Programada. Sale sola a esa hora en ${n ? destinosNota(n) : 'redes'}.`); }
  return data;
}
async function accionPub(t) {
  const f = $('#f-nota'), id = f.dataset.id, body = leerFormNota(), err = errorNota(body);
  if (t.id === 'n-cancelar-pub') {
    const { error } = await sb.rpc('cancelar_publicacion', { p_id: id });
    toast(error ? 'No se pudo cancelar: ' + error.message : 'Programación cancelada.');
  } else {
    if (err) { toast(err); return; }
    if (!body.pub_ig && !body.pub_yt) { toast('Elegí dónde publicar: Instagram, YouTube o los dos.'); return; }
    if (!body.link_vertical) { toast('Falta el link del vertical (Drive o el Reel de Instagram).'); return; }
    if (!/drive\.google\.com|instagram\.com\/(reel|p)\//.test(body.link_vertical)) { toast('El link vertical tiene que ser de Google Drive o de un Reel de Instagram.'); return; }
    if (body.pub_ig && /instagram\.com/.test(body.link_vertical)) { toast('Ese Reel ya está en Instagram: destildá Instagram para subir solo el Short.'); return; }
    if (body.pub_ig && !body.copy_ig) { toast('Para Instagram falta el copy.'); return; }
    if (body.pub_yt && !body.yt_titulo) {
      // Sin título: se arma solo (rótulo + quién habla) y la descripción desde el copy
      const auto = youtubeDesdeCopy(body.copy_ig || '', body.link_yt_completa, body.titulo, body.entrevistados);
      body.yt_titulo = auto.titulo; $('#n-yt-titulo').value = auto.titulo;
      if (!body.yt_descripcion && body.copy_ig) { body.yt_descripcion = auto.descripcion; $('#n-yt-desc').value = auto.descripcion; }
    }
    if (t.id === 'n-publicar-ahora') {
      const donde = [body.pub_ig && 'el Reel en Instagram', body.pub_yt && 'el Short en YouTube'].filter(Boolean).join(' y ');
      $('#n-pub-zona').innerHTML = `<span class="nota">¿Publicar ya ${esc(donde)}?</span><button type="button" class="btn" id="n-publicar-si">Sí, publicar</button><button type="button" class="btn quiet" id="n-publicar-no">No</button>`;
      return;
    }
    if (t.id === 'n-programar') {
      if (!body.publicar_el) { toast('Elegí el día y la hora de publicación.'); return; }
      if (new Date(body.publicar_el) < new Date(Date.now() + 11 * 60000)) { toast('Para dentro de menos de 11 minutos usá "Publicar ahora".'); return; }
    }
    if (!(await guardarNota(body))) return;
    const res = t.id === 'n-ensayo' ? await llamarPublicar(id, null, true)
      : await llamarPublicar(id, t.id === 'n-programar' ? body.publicar_el : null);
    if (!res) return;
    if (res === 'publicando' || res === 'ensayo') {
      // La nota queda abierta mostrando el avance; se actualiza sola con cada paso.
      await cargar('notas'); render(); refrescarPubAbierta();
      return;
    }
  }
  $('#d-nota').close(); await cargar('notas'); render();
}

/* ================= SPONSORS ================= */
function banderas(e) {
  const f = [];
  if (e.nivel === 'pez_gordo') f.push('<span class="chip ok">🐋 Pez gordo</span>');
  if (e.acuerdo === 'canje') f.push('<span class="chip line">Canje</span>');
  if (e.acuerdo === 'mixto') f.push('<span class="chip line">Mixto</span>');
  if (!contactosDe(e.id).some(c => c.email && !c.baja)) f.push('<span class="chip warn">Sin mail</span>');
  if (e.conflicto) f.push('<span class="chip alert">Conflicto</span>');
  if (e.verificar) f.push('<span class="chip warn">Verificar</span>');
  if (e.proxima_fecha) { const venc = e.proxima_fecha < hoyIso(); f.push(`<span class="chip ${venc ? 'alert' : 'line'}">${venc ? 'Vencido · ' : ''}${esc(fechaCorta(e.proxima_fecha))}</span>`); }
  return f.join('');
}

function renderSponsors() {
  const v = $('#v-sponsors');
  const pend = S.envios.filter(e => e.estado === 'borrador').length;
  const foco = document.activeElement;
  if (S.subSp === 'acuerdos' && foco && foco.dataset && foco.dataset.ac && v.contains(foco)) return; /* no pisar lo que se está escribiendo */
  v.innerHTML = `
    <div class="tira">${ETAPAS_EMP.map(e => `<button data-etapa-emp="${e.id}" aria-pressed="${S.etapa === e.id}" title="${esc(e.hint)}"><span class="n">${S.empresas.filter(x => x.etapa === e.id).length}</span><span class="l">${esc(e.label)}</span></button>`).join('')}</div>
    <div class="barra"><div class="sub" role="tablist">
      <button data-subsp="acuerdos" aria-selected="${S.subSp === 'acuerdos'}">Acuerdos</button>
      <button data-subsp="embudo" aria-selected="${S.subSp === 'embudo'}">Embudo</button>
      <button data-subsp="empresas" aria-selected="${S.subSp === 'empresas'}">Empresas</button>
      <button data-subsp="mails" aria-selected="${S.subSp === 'mails'}">Mails${pend ? `<span class="badge">${pend}</span>` : ''}</button>
      <button data-subsp="formatos" aria-selected="${S.subSp === 'formatos'}">Formatos</button></div>
      ${S.subSp === 'acuerdos' ? '<button class="btn" data-nuevo-sponsor>+ Sponsor</button>' : '<button class="btn" data-nueva-empresa>+ Empresa</button>'}</div>
    <div id="sp-cuerpo"></div>`;
  const c = $('#sp-cuerpo');
  if (S.subSp === 'acuerdos') c.innerHTML = htmlAcuerdos();
  if (S.subSp === 'embudo') c.innerHTML = htmlEmbudo();
  if (S.subSp === 'empresas') { c.innerHTML = htmlEmpresas(); }
  if (S.subSp === 'mails') c.innerHTML = htmlMails();
  if (S.subSp === 'formatos') c.innerHTML = htmlFormatos();
}

/* Acuerdos: lo que tenemos con cada sponsor activo. Cada casilla se guarda sola al salir. */
const sponsorsActivos = () => S.empresas.filter(e => e.tipo === 'sponsor' && e.etapa === 'sponsor')
  .sort((a, b) => (b.valor_mes ?? -1) - (a.valor_mes ?? -1) || a.nombre.localeCompare(b.nombre, 'es'));
function resumenAcuerdos() {
  const sp = sponsorsActivos(), con = sp.filter(e => e.valor_mes != null);
  const total = con.reduce((t, e) => t + e.valor_mes, 0);
  const sin = sp.length - con.length;
  return `<b>$${nf(total)} por mes</b> entre ${con.length} sponsor${con.length === 1 ? '' : 's'}${sin ? ` · <span class="chip warn">${sin} sin valor cargado</span>` : ''}`;
}
function htmlAcuerdos() {
  const sp = sponsorsActivos();
  if (!sp.length) return '<div class="vacio">No hay sponsors activos. Sumá uno con "+ Sponsor".</div>';
  const packs = [...S.paquetes].sort((a, b) => a.orden - b.orden);
  const campo = (e, k, label, type = 'text', full, ph = '') => `<label class="f ${full ? 'full' : ''}"><span>${label}</span><input data-ac="${k}" data-id="${esc(e.id)}" type="${type}" value="${esc(e[k] ?? '')}" placeholder="${esc(ph)}"${type === 'number' ? ' min="0" step="100" inputmode="numeric"' : ''}></label>`;
  return `<div class="seccion"><h2>Acuerdos con sponsors</h2>
    <p class="lead">Lo que tenemos hoy con cada sponsor. Completá lo que falta o corregí lo que cambió: cada casilla se guarda sola al salir. El valor va en pesos por mes; si es canje, lo que vale la mercadería.</p>
    <p id="ac-resumen">${resumenAcuerdos()}</p>
    <div class="grid2">${sp.map(e => `<div class="item">
      <div class="row"><b>${esc(e.nombre)}</b>${e.pendiente ? '<span class="chip warn">Pendiente</span>' : ''}</div>
      <div class="campos">
        <label class="f"><span>Arreglo</span><select data-ac="acuerdo" data-id="${esc(e.id)}">${Object.entries(ACUERDOS).map(([k, v]) => `<option value="${k}" ${e.acuerdo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        ${campo(e, 'valor_mes', 'Valor por mes ($)', 'number', false, 'Ej: 9600')}
        ${campo(e, 'aporte', 'Qué nos da', 'text', true, 'Ej: 6 cajas x 24 por mes')}
        <div class="f full"><span>Qué le damos</span><div class="opciones">${packs.map(pk =>
          `<button type="button" class="op" data-ac-formato="${esc(pk.id)}" data-id="${esc(e.id)}" aria-pressed="${(e.formatos || []).includes(pk.id)}">${esc(pk.nombre)}</button>`).join('')}</div></div>
        ${campo(e, 'le_damos', 'Detalle de lo que le damos', 'text', true, 'Ej: regalitos a los invitados, mención en los Reels')}
        ${campo(e, 'desde', 'Desde', 'date')}${campo(e, 'hasta', 'Hasta', 'date')}
        ${campo(e, 'pendiente', 'Pendiente (lo que le debemos o nos debe)', 'text', true, 'Vacío si está todo al día')}
      </div>
      <div class="acciones"><button class="btn quiet small" data-empresa="${esc(e.id)}">Ficha completa</button></div></div>`).join('')}</div></div>`;
}
async function guardarAcuerdo(el) {
  const id = el.dataset.id, k = el.dataset.ac, e = empresa(id); if (!e) return;
  let v = el.value.trim();
  if (k === 'valor_mes') { v = v === '' ? null : Math.round(Number(v)); if (v !== null && (isNaN(v) || v < 0)) { toast('El valor tiene que ser un número.'); return; } }
  if ((k === 'desde' || k === 'hasta') && v === '') v = null;
  if ((e[k] ?? null) === v) return;
  if (await escribir(sb.from('empresas').update({ [k]: v }).eq('id', id), 'Guardado.')) {
    e[k] = v;
    const r = $('#ac-resumen'); if (r) r.innerHTML = resumenAcuerdos();
  }
}
async function nuevoSponsor() {
  const { data, error } = await sb.from('empresas').insert({ nombre: 'Sponsor nuevo', tipo: 'sponsor', etapa: 'sponsor', proximo_paso: '' }).select().single();
  if (error) { toast('No se pudo crear: ' + error.message); return; }
  await cargar('empresas'); abrirFicha(data.id);
  setTimeout(() => { const n = $('#d-nombre'); if (n) { n.focus(); n.select(); } }, 60);
}

function htmlEmbudo() {
  if (!S.empresas.length) return '<div class="vacio">Todavía no hay empresas. Sumá la primera con "+ Empresa".</div>';
  const etapas = S.etapa ? ETAPAS_EMP.filter(e => e.id === S.etapa) : ETAPAS_EMP;
  return `<div class="tablero">${etapas.map(et => {
    const items = S.empresas.filter(e => e.etapa === et.id && (!S.nivel || e.nivel === S.nivel) && (!S.acuerdo || e.acuerdo === S.acuerdo)).sort(ordenLead);
    return `<div class="col ${et.id === 'sponsor' ? 'fin' : ''}"><h3><span>${esc(et.label)}</span><span>${items.length}</span></h3><p class="hint">${esc(et.hint)}</p><div class="cards">${
      items.length ? items.map(e => `<button class="card" data-empresa="${esc(e.id)}">
        <span class="tt"><span>${esc(e.nombre)}</span><span style="display:flex;gap:6px;align-items:center">${e.puntaje ? `<span class="nota num">${e.puntaje}/10</span>` : ''}<span class="prio ${esc(e.prioridad)}">${esc(e.prioridad)}</span></span></span>
        <span class="meta">${esc(e.rubro)}${e.responsable ? ' · ' + esc(e.responsable) : ''}</span>
        ${e.proximo_paso ? `<span class="meta">→ ${esc(e.proximo_paso)}</span>` : ''}
        <span class="flags">${banderas(e)}</span></button>`).join('') : '<div class="vacio">Nada en esta etapa.</div>'}</div></div>`;
  }).join('')}</div>`;
}

function htmlEmpresas() {
  const rubros = [...new Set(S.empresas.map(e => e.rubro).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const q = S.q.toLowerCase();
  const filas = S.empresas.filter(e => (!S.etapa || e.etapa === S.etapa) && (!S.rubro || e.rubro === S.rubro) && (!S.tipo || e.tipo === S.tipo)
    && (!S.nivel || e.nivel === S.nivel) && (!S.acuerdo || e.acuerdo === S.acuerdo)
    && (!q || [e.nombre, e.rubro, e.zona, e.encaje, e.notas].join(' ').toLowerCase().includes(q)))
    .sort(ordenLead);
  return `<div class="herr" style="margin-bottom:12px">
      <input type="search" id="f-q" placeholder="Buscar empresa, rubro o nota" value="${esc(S.q)}" aria-label="Buscar">
      <select id="f-rubro" aria-label="Rubro"><option value="">Todos los rubros</option>${rubros.map(r => `<option ${r === S.rubro ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
      <select id="f-nivel" aria-label="Nivel"><option value="">Todos los niveles</option>${Object.entries(NIVELES).map(([k, v]) => `<option value="${k}" ${S.nivel === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select id="f-acuerdo" aria-label="Acuerdo"><option value="">Pago, canje o mixto</option>${Object.entries(ACUERDOS).map(([k, v]) => `<option value="${k}" ${S.acuerdo === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select id="f-tipo" aria-label="Tipo"><option value="">Sponsors y prospectos</option><option value="sponsor" ${S.tipo === 'sponsor' ? 'selected' : ''}>Solo sponsors</option><option value="prospecto" ${S.tipo === 'prospecto' ? 'selected' : ''}>Solo prospectos</option></select>
      <span class="nota">${filas.length} de ${S.empresas.length}</span></div>
    <div class="tabla"><table><thead><tr><th></th><th>Puntaje</th><th>Empresa</th><th>Rubro</th><th>Nivel</th><th>Acuerdo</th><th>Etapa</th><th>Contacto</th><th>Por qué encaja</th></tr></thead>
    <tbody>${filas.map(e => {
      const c = contactosDe(e.id).find(c => c.email && !c.baja);
      return `<tr data-empresa="${esc(e.id)}"><td><span class="prio ${esc(e.prioridad)}">${esc(e.prioridad)}</span></td><td class="num"><b>${e.puntaje ?? '—'}</b></td>
        <td><b>${esc(e.nombre)}</b>${e.conflicto ? ' <span class="chip alert">Conflicto</span>' : ''}${e.zona ? `<div class="nota">${esc(e.zona)}</div>` : ''}</td><td>${esc(e.rubro)}</td>
        <td>${e.nivel === 'pez_gordo' ? '🐋 ' : ''}${esc(NIVELES[e.nivel] || '')}</td><td>${esc(ACUERDOS[e.acuerdo] || '')}</td>
        <td>${esc((ETAPAS_EMP.find(x => x.id === e.etapa) || {}).label || e.etapa)}</td>
        <td>${c ? esc(c.nombre || c.email) : (e.contacto_publico ? `<span class="nota">${esc(e.contacto_publico)}</span>` : '<span class="chip warn">Sin mail</span>')}</td>
        <td><div class="enc">${esc(e.encaje)}</div></td></tr>`;
    }).join('') || '<tr><td colspan="9" class="nota">Ninguna empresa coincide con el filtro.</td></tr>'}</tbody></table></div>`;
}

function tarjetaMail(m, pendiente) {
  const e = empresa(m.empresa_id) || {}, c = S.contactos.find(x => x.id === m.contacto_id) || {};
  return `<div class="item">
    <div class="row"><span><b>${esc(e.nombre || '—')}</b> · <span class="nota">${esc(c.nombre)} ${c.email ? '&lt;' + esc(c.email) + '&gt;' : ''}</span></span>
      <span class="chip ${m.estado === 'respondido' ? 'ok' : m.estado === 'rebotado' ? 'alert' : ''}">${esc(ESTADOS_MAIL[m.estado] || m.estado)} · ${esc(fechaCorta(m.enviado || m.creado))}</span></div>
    <div><span class="chip line">${esc(PASOS[m.paso] || 'Mail')}</span> <b>${esc(m.asunto)}</b></div>
    ${pendiente ? `<pre>${esc(m.cuerpo)}</pre><div class="acciones"><a class="btn" href="${GMAIL_BORRADORES}" target="_blank" rel="noopener">Abrir en Gmail</a><button class="btn quiet" data-descartar="${esc(m.id)}">Descartar</button></div>` : ''}
    ${m.respuesta ? `<div class="nota"><b>${esc(m.respuesta.de)}</b> · ${esc(fechaCorta(m.respuesta.fecha))}: ${esc(m.respuesta.extracto)}</div>` : ''}
    ${!pendiente && m.notas ? `<div class="nota">${esc(m.notas)}</div>` : ''}</div>`;
}

function htmlMails() {
  const pend = S.envios.filter(e => e.estado === 'borrador').sort((a, b) => (a.creado || '').localeCompare(b.creado || ''));
  const hist = S.envios.filter(e => e.estado !== 'borrador').sort((a, b) => (b.enviado || b.creado || '').localeCompare(a.enviado || a.creado || ''));
  const cfg = flujo();
  const tpls = [...S.plantillas].sort((a, b) => a.orden - b.orden);
  return `
    <div class="seccion"><h2>Para revisar y enviar</h2>
      <p class="lead">Claude deja estos mails como borradores en el Gmail de Aire de Mar. Revisalos ahí y tocá <b>Enviar</b>: eso es la aprobación. Si uno no va, descartalo acá y el flujo lo borra de Gmail.</p>
      <div class="lista">${pend.length ? pend.map(m => tarjetaMail(m, true)).join('') : '<div class="vacio">No hay borradores esperando. Cuando una empresa pase a <b>Contacto listo</b>, en la próxima corrida del flujo su primer mail aparece acá y en Gmail.</div>'}</div></div>
    <div class="seccion"><h2>Historial</h2><div class="lista">${hist.length ? hist.map(m => tarjetaMail(m, false)).join('') : '<div class="vacio">Todavía no salió ningún mail.</div>'}</div></div>
    <div class="seccion"><h2>Reglas del flujo</h2>
      ${cfg.reglas ? `<p class="lead">Sale desde <b>${esc(cfg.remitente)}</b> · hasta ${esc(cfg.limiteDiario)} primeros contactos por corrida · seguimiento cada ${esc(cfg.diasSeguimiento)} días hábiles</p><ul class="reglas">${cfg.reglas.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : '<div class="vacio">Sin reglas cargadas.</div>'}</div>
    <div class="seccion"><h2>Plantillas</h2>
      <p class="lead">Variables: {{nombre}}, {{empresa}}, {{encaje}}, {{formato}}, {{firma}}. Los próximos borradores salen con la versión que guardes acá.</p>
      <div class="grid2">${tpls.map(t => `<div class="item">
        <div class="row"><b>${esc(t.nombre)}</b><span class="chip">${esc(t.cuando)}</span></div>
        <label class="f"><span>Asunto</span><input id="tpl-a-${esc(t.id)}" value="${esc(t.asunto)}"></label>
        <label class="f"><span>Cuerpo</span><textarea id="tpl-c-${esc(t.id)}" style="min-height:220px">${esc(t.cuerpo)}</textarea></label>
        <div class="acciones"><button class="btn ghost" data-guardar-tpl="${esc(t.id)}">Guardar plantilla</button></div></div>`).join('')}</div></div>`;
}

function htmlFormatos() {
  const packs = [...S.paquetes].sort((a, b) => a.orden - b.orden);
  return `<div class="seccion"><h2>Formatos que vendemos</h2>
    <p class="lead">El inventario real del programa, sacado de las placas y spots que ya salieron al aire. "Hoy" muestra qué sponsors lo ocupan.</p>
    <div class="grid2">${packs.map(p => {
      const quienes = S.empresas.filter(e => e.etapa === 'sponsor' && (e.formatos || []).includes(p.id)).map(e => e.nombre);
      return `<div class="item"><h3 style="color:var(--teal)">${esc(p.nombre)}</h3><div>${esc(p.descripcion)}</div>
        <div class="nota">${esc(p.pantallas)}${p.cupo ? ' · Cupo: ' + esc(p.cupo) : ''}</div>
        <div class="nota">Hoy: ${quienes.length ? esc(quienes.join(', ')) : 'libre'}</div>
        <label class="f"><span>Precio de lista</span><input id="precio-${esc(p.id)}" value="${esc(p.precio)}" placeholder="A definir"></label>
        <div class="acciones"><button class="btn ghost" data-guardar-precio="${esc(p.id)}">Guardar precio</button></div></div>`;
    }).join('')}</div></div>`;
}

/* ---- ficha de empresa ---- */
function abrirFicha(id) {
  const e = empresa(id); if (!e) return;
  S.abierta = id; S.borrador = JSON.parse(JSON.stringify(e));
  $('#velo').hidden = false; $('#ficha').hidden = false;
  renderFicha(true);
}
function cerrarFicha() { S.abierta = null; S.borrador = null; $('#velo').hidden = true; $('#ficha').hidden = true; }

function renderFicha(primera) {
  const e = empresa(S.abierta); if (!e) { cerrarFicha(); return; }
  const p = $('#ficha');
  if (!primera && document.activeElement && p.contains(document.activeElement) && (document.activeElement.id || '').startsWith('d-')) return;
  const d = S.borrador, cs = contactosDe(e.id), ms = enviosDe(e.id);
  const inp = (k, label, type = 'text', full) => `<label class="f ${full ? 'full' : ''}"><span>${label}</span><input id="d-${k}" data-k="${k}" type="${type}" value="${esc(d[k] ?? '')}"></label>`;
  const area = (k, label) => `<label class="f full"><span>${label}</span><textarea id="d-${k}" data-k="${k}">${esc(d[k] ?? '')}</textarea></label>`;
  const sel = (k, label, ops) => `<label class="f"><span>${label}</span><select id="d-${k}" data-k="${k}">${ops.map(([v, t]) => `<option value="${esc(v)}" ${d[k] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  p.innerHTML = `
    <header><div><div class="eyebrow">${e.tipo === 'sponsor' ? 'Sponsor' : 'Prospecto'} · ${esc(e.rubro)}</div><h2>${esc(e.nombre)}</h2></div><button class="cerrar" id="cerrar-ficha" aria-label="Cerrar">×</button></header>
    <div class="campos">
      ${inp('nombre', 'Nombre', 'text', true)}
      ${sel('etapa', 'Etapa', ETAPAS_EMP.map(x => [x.id, x.label]))}
      ${sel('prioridad', 'Prioridad', [['A', 'A · ir ya'], ['B', 'B · esta temporada'], ['C', 'C · más adelante']])}
      ${sel('responsable', 'Responsable', [['', '—'], ...responsables().map(r => [r, r])])}
      ${sel('tipo', 'Tipo', [['prospecto', 'Prospecto'], ['sponsor', 'Sponsor']])}
      ${sel('nivel', 'Nivel', Object.entries(NIVELES))}
      ${sel('acuerdo', 'Acuerdo', Object.entries(ACUERDOS))}
      ${inp('puntaje', 'Puntaje (1 a 10)', 'number')}
      ${inp('proximo_paso', 'Próximo paso', 'text', true)}
      ${inp('proxima_fecha', 'Fecha', 'date')}
      ${inp('valor', 'Valor estimado (USD/mes)')}
      ${area('encaje', 'Por qué encaja con Aire de Mar')}
      <div class="f full"><span>Formatos que le proponemos</span><div class="opciones">${[...S.paquetes].sort((a, b) => a.orden - b.orden).map(pk =>
        `<button type="button" class="op" data-formato="${esc(pk.id)}" aria-pressed="${(d.formatos || []).includes(pk.id)}">${esc(pk.nombre)}</button>`).join('')}</div></div>
      ${inp('conflicto', 'Conflicto de rubro (vacío si no hay)', 'text', true)}
      ${inp('rubro', 'Rubro')}${inp('zona', 'Zona')}${inp('web', 'Web')}${inp('instagram', 'Instagram')}
      ${inp('contacto_publico', 'Contacto público (web, IG o teléfono del negocio)', 'text', true)}
      ${inp('fuente', 'Fuente del dato', 'text', true)}${/^https?:/.test(d.fuente || '') ? `<a class="nota full" href="${esc(d.fuente)}" target="_blank" rel="noopener">Abrir la fuente</a>` : ''}
      ${area('notas', 'Notas')}
      <label class="f full" style="flex-direction:row;display:flex;gap:8px;align-items:center"><input type="checkbox" id="d-verificar" ${d.verificar ? 'checked' : ''}><span style="font-size:14px;color:var(--ink)">Datos a verificar</span></label>
    </div>
    <div class="guardar"><button class="btn" id="guardar-empresa">Guardar cambios</button><span class="nota" id="msg-empresa"></span></div>
    <div class="bloque"><h3>Contactos</h3>
      <div class="lista">${cs.length ? cs.map(c => `<div class="contacto"><div class="who"><b>${esc(c.nombre || 'Sin nombre')}</b>${c.cargo ? ' · ' + esc(c.cargo) : ''}
        <small>${esc(c.email || 'sin mail')}${c.telefono ? ' · ' + esc(c.telefono) : ''}${c.origen ? ' · ' + esc(c.origen) : ''}</small>
        ${c.baja ? '<span class="chip alert">Pidió no recibir mails</span>' : ''}</div>
        <div class="acciones"><button class="btn quiet small" data-baja="${esc(c.id)}">${c.baja ? 'Reactivar' : 'Dar de baja'}</button><button class="btn danger small" data-borrar-contacto="${esc(c.id)}">Borrar</button></div></div>`).join('')
        : '<div class="vacio">Sin contactos. Sin un mail, esta empresa no puede entrar a la secuencia.</div>'}</div>
      <form class="campos" id="f-contacto" style="margin-top:8px">
        <label class="f"><span>Nombre</span><input id="c-nombre"></label><label class="f"><span>Cargo</span><input id="c-cargo" placeholder="Ej: Marketing"></label>
        <label class="f"><span>Mail</span><input id="c-email" type="email"></label><label class="f"><span>Teléfono</span><input id="c-tel"></label>
        <label class="f full"><span>¿De dónde salió?</span><input id="c-origen" placeholder="Ej: web oficial, conocido de Floppy"></label>
        <div class="full acciones"><button class="btn ghost" type="submit">Agregar contacto</button><span class="nota" id="msg-contacto"></span></div>
      </form></div>
    <div class="bloque"><h3>Mails</h3><div class="lista">${ms.length ? ms.map(m => `<div class="item"><div class="row"><b>${esc(m.asunto)}</b><span class="chip">${esc(ESTADOS_MAIL[m.estado] || m.estado)} · ${esc(fechaCorta(m.enviado || m.creado))}</span></div>${m.notas ? `<div class="nota">${esc(m.notas)}</div>` : ''}</div>`).join('') : '<div class="vacio">Sin mails todavía.</div>'}</div></div>
    ${e.carpeta ? `<p class="nota" style="margin-top:18px">Material de la marca en Drive: ${esc(e.carpeta)}</p>` : ''}
    <p class="nota">Último cambio: ${e.actualizado ? new Date(e.actualizado).toLocaleString('es-UY') : '—'}${e.actualizado_por ? ' · ' + esc(nombreDe(e.actualizado_por)) : ''}</p>`;
}
function nombreDe(email) { const m = S.equipo.find(x => x.email === email); return m ? m.nombre : email; }

async function guardarEmpresa() {
  const e = empresa(S.abierta), d = S.borrador, ch = {};
  for (const k of ['nombre', 'etapa', 'prioridad', 'responsable', 'tipo', 'nivel', 'acuerdo', 'proximo_paso', 'proxima_fecha', 'valor', 'encaje', 'conflicto', 'web', 'instagram', 'rubro', 'zona', 'notas', 'contacto_publico', 'fuente'])
    if ((d[k] ?? '') !== (e[k] ?? '')) ch[k] = k === 'proxima_fecha' ? (d[k] || null) : (d[k] ?? '');
  if (String(d.puntaje ?? '') !== String(e.puntaje ?? '')) {
    const n = d.puntaje === '' || d.puntaje == null ? null : Math.round(Number(d.puntaje));
    if (n !== null && (isNaN(n) || n < 1 || n > 10)) { $('#msg-empresa').textContent = 'El puntaje va de 1 a 10.'; return; }
    ch.puntaje = n;
  }
  d.verificar = $('#d-verificar').checked;
  if (d.verificar !== e.verificar) ch.verificar = d.verificar;
  if (JSON.stringify(d.formatos || []) !== JSON.stringify(e.formatos || [])) ch.formatos = d.formatos || [];
  if (!Object.keys(ch).length) { $('#msg-empresa').textContent = 'No hay cambios.'; return; }
  if (ch.nombre === '') { $('#msg-empresa').textContent = 'La empresa necesita un nombre.'; return; }
  if (await escribir(sb.from('empresas').update(ch).eq('id', e.id), 'Guardado.')) { await cargar('empresas'); S.borrador = JSON.parse(JSON.stringify(empresa(e.id))); render(); }
}

async function nuevaEmpresa() {
  const { data, error } = await sb.from('empresas').insert({ nombre: 'Empresa nueva', proximo_paso: 'Conseguir contacto' }).select().single();
  if (error) { toast('No se pudo crear: ' + error.message); return; }
  await cargar('empresas'); irA('sponsors'); abrirFicha(data.id);
  setTimeout(() => { const n = $('#d-nombre'); if (n) { n.focus(); n.select(); } }, 60);
}

/* ================= MÉTRICAS ================= */
function renderMetricas() {
  const v = $('#v-metricas');
  const ig = metrica('instagram'), yt = metrica('youtube');
  if (!ig) { v.innerHTML = '<div class="vacio">Todavía no hay métricas cargadas. Pedile a Claude que las actualice.</div>'; return; }
  const tramos = ig.tramos || [];
  const bruto = Math.max(...tramos.map(t => t.reproducciones), 1);
  const paso = bruto > 100000 ? 50000 : bruto > 20000 ? 10000 : 1000;
  const max = Math.ceil(bruto / paso) * paso;
  const W = 640, H = 220, pad = { l: 44, r: 8, t: 12, b: 30 }, bw = (W - pad.l - pad.r) / Math.max(tramos.length, 1);
  const escala = (x) => pad.t + (H - pad.t - pad.b) * (1 - x / max);
  const ticks = [0, max / 2, max];
  const svg = `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Reproducciones por período de 30 días">
    ${ticks.map(t => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${escala(t)}" y2="${escala(t)}" stroke="var(--line)" stroke-width="1"/><text x="${pad.l - 6}" y="${escala(t) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${t >= 1000 ? Math.round(t / 1000) + 'k' : t}</text>`).join('')}
    ${tramos.map((t, i) => { const x = pad.l + i * bw + 3, y = escala(t.reproducciones), d = parse(t.desde); const ult = i === tramos.length - 1;
      return `<rect x="${x}" y="${y}" width="${bw - 6}" height="${H - pad.b - y}" rx="3" fill="${ult ? 'var(--teal)' : 'var(--sea)'}"><title>${MESES[d.getMonth()]} ${d.getFullYear()}: ${nf(t.reproducciones)} reproducciones · ${nf(t.alcance)} cuentas</title></rect>
      <text x="${x + (bw - 6) / 2}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--muted)">${MESES[d.getMonth()]}</text>`; }).join('')}
  </svg>`;
  const barras = (items, k, lab, fmt) => { const m = Math.max(...items.map(x => x[k]), 1);
    return `<div class="barras">${items.map(x => `<div class="fila"><span>${esc(x[lab])}</span><div class="track"><div class="fill ${x[k] === m ? 'hi' : ''}" style="width:${(100 * x[k] / m).toFixed(1)}%"></div></div><span class="v">${fmt(x[k])}</span></div>`).join('')}</div>`; };
  v.innerHTML = `
    <p class="nota" style="margin:0 0 12px">Instagram ${esc(ig.cuenta)} · datos al ${esc(fechaCorta(ig.fecha))} ${esc((ig.fecha || '').slice(0, 4))}</p>
    <div class="kpis">
      <div class="kpi"><div class="n">${nf(ig.seguidores)}</div><div class="l">seguidores</div></div>
      <div class="kpi"><div class="n">${nf(ig.ultimos30.alcance)}</div><div class="l">cuentas alcanzadas (30 días)</div></div>
      <div class="kpi"><div class="n">${nf(ig.ultimos30.reproducciones)}</div><div class="l">reproducciones (30 días)</div></div>
      <div class="kpi"><div class="n">${nf(ig.doceMeses.reproducciones)}</div><div class="l">reproducciones (12 meses)</div></div>
    </div>
    <div class="paneles">
      <div class="panel" style="grid-column:1/-1"><h4>Reproducciones por período de 30 días</h4>${svg}</div>
      <div class="panel"><h4>Reproducciones por publicación (mediana)</h4>${barras(ig.medianaPorPost, 'reproducciones', 'anio', nf)}</div>
      <div class="panel"><h4>Edad de los seguidores</h4>${barras(ig.edades, 'pct', 'rango', x => x.toFixed(0) + '%')}</div>
      <div class="panel"><h4>Ciudades</h4>${barras(ig.ciudades, 'pct', 'ciudad', x => x.toFixed(1).replace('.', ',') + '%')}</div>
      <div class="panel"><h4>YouTube</h4>${yt ? `<div class="kpis" style="margin:0"><div><div class="n num" style="font-family:var(--display);font-size:26px;color:var(--teal)">${nf(yt.suscriptores)}</div><div class="nota">suscriptores</div></div><div><div class="n num" style="font-family:var(--display);font-size:26px;color:var(--teal)">${nf(yt.programas)}</div><div class="nota">programas publicados</div></div><div><div class="n num" style="font-family:var(--display);font-size:26px;color:var(--teal)">${nf(yt.reproduccionesTotales)}</div><div class="nota">reproducciones totales</div></div></div>` : '<div class="nota">Sin datos.</div>'}</div>
    </div>
    <div class="panel"><h4>Publicaciones que más funcionaron</h4><div class="tabla" style="border:0"><table><thead><tr><th>Fecha</th><th>Publicación</th><th>Reproducciones</th><th>Cuentas</th><th>Compartidos</th></tr></thead><tbody>
      ${(ig.top || []).map(t => `<tr><td class="num">${esc(fechaCorta(t.fecha))}</td><td>${t.link ? `<a href="${esc(t.link)}" target="_blank" rel="noopener">${esc(t.titulo)}</a>` : esc(t.titulo)}</td><td class="num">${nf(t.reproducciones)}</td><td class="num">${nf(t.alcance)}</td><td class="num">${nf(t.compartidos)}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

/* ================= EQUIPO ================= */
async function llamarEquipo(body) {
  const { data, error } = await sb.functions.invoke('equipo-admin', { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j.error) msg = j.error; } catch (_) {}
    return { error: msg };
  }
  return data;
}

const OJO = '<button type="button" class="ojo" data-ojo aria-label="Mostrar contraseña" aria-pressed="false" title="Mostrar contraseña"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="ojo-abierto" d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle class="ojo-abierto" cx="12" cy="12" r="3"/><path class="ojo-tachado" d="M17.9 17.9A10.9 10.9 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.1A10.9 10.9 0 0 1 12 5c7 0 11 7 11 7a18.5 18.5 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M1 1l22 22"/></svg></button>';

async function guardarContrasena(btn) {
  const u = btn.dataset.pass || btn.dataset.activar;
  const inp = btn.closest('.acciones').querySelector('input[data-fpass]');
  if (inp.value.length < 8) { toast('La contraseña tiene que tener al menos 8 caracteres.'); inp.focus(); return; }
  const fila = S.equipo.find(m => m.usuario === u) || {};
  const r = await llamarEquipo(btn.dataset.pass
    ? { accion: 'contrasena', usuario: u, contrasena: inp.value }
    : { accion: 'crear', usuario: u, nombre: fila.nombre, rol: fila.rol, contrasena: inp.value });
  if (r.error) { toast(r.error); return; }
  toast('Listo: ' + u + ' ya puede entrar con esa contraseña.'); S.conCuenta = null; render();
}

function renderEquipo() {
  const v = $('#v-equipo');
  if (!esAdmin()) { v.innerHTML = '<div class="vacio">Esta sección es solo para administradores.</div>'; return; }
  if (S.conCuenta === null) { S.conCuenta = []; llamarEquipo({ accion: 'estado' }).then(r => { S.conCuenta = r.conCuenta || []; S.claves = r.claves || {}; if (S.tab === 'equipo') renderEquipo(); }); }
  const miembros = [...S.equipo].sort((a, b) => a.usuario.localeCompare(b.usuario));
  v.innerHTML = `
    <div class="seccion"><h2>Equipo</h2><p class="lead">Cada persona entra con su usuario y contraseña. Desde acá creás usuarios, les cambiás la contraseña si se la olvidan o les sacás el acceso.</p>
      <div class="tabla"><table><thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Estado</th><th>Contraseña</th><th></th></tr></thead><tbody>
      ${miembros.map(m => { const tiene = (S.conCuenta || []).includes(m.usuario);
        return `<tr><td><b>${esc(m.usuario)}</b></td><td>${esc(m.nombre)}</td><td>${m.rol === 'admin' ? 'Administrador' : 'Editor'}</td>
        <td>${tiene ? '<span class="chip ok">Puede entrar</span>' : '<span class="chip warn">Sin contraseña</span>'}</td>
        <td><span class="pass-wrap fila-pass"><input type="password" data-fpass="${esc(m.usuario)}" value="${esc((S.claves || {})[m.usuario] || '')}" placeholder="${tiene ? 'No registrada: escribí una' : 'Elegí una (mín. 8)'}" autocomplete="new-password" minlength="8" aria-label="Contraseña de ${esc(m.usuario)}">${OJO}</span></td>
        <td><div class="acciones">${tiene ? `<button class="btn quiet small" data-pass="${esc(m.usuario)}">Cambiar contraseña</button>` : `<button class="btn small" data-activar="${esc(m.usuario)}">Crear contraseña</button>`}
        ${m.email !== S.yo.email ? `<button class="btn danger small" data-quitar="${esc(m.usuario)}">Quitar</button>` : ''}</div></td></tr>`; }).join('')}
      </tbody></table></div></div>
    <div class="seccion"><h2>Sumar a alguien</h2>
      <form class="campos" id="f-miembro" style="max-width:640px">
        <label class="f"><span>Usuario (minúsculas, sin espacios)</span><input id="m-usuario" autocapitalize="none" spellcheck="false" required pattern="[a-z0-9._\\-]{2,30}"></label>
        <label class="f"><span>Nombre</span><input id="m-nombre" required></label>
        <label class="f"><span>Contraseña inicial (mínimo 8)</span><span class="pass-wrap"><input id="m-pass" type="password" autocomplete="new-password" minlength="8" required>${OJO}</span></label>
        <label class="f"><span>Rol</span><select id="m-rol"><option value="editor">Editor</option><option value="admin">Administrador</option></select></label>
        <div class="full acciones"><button class="btn" type="submit">Crear usuario</button><span class="nota" id="msg-miembro"></span></div>
      </form></div>`;
}

/* ---------- eventos ---------- */
document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button, tr[data-empresa], [data-nota], [data-prog]');
  if (!t || t.closest('#f-nota') || t.closest('#f-programa') || t.closest('#f-login') || t.closest('#f-cuenta')) return;
  if (t.dataset.tab) { irA(t.dataset.tab); return; }
  if (t.dataset.subsp) { S.subSp = t.dataset.subsp; render(); return; }
  if (t.dataset.nota) { abrirNota(t.dataset.nota); return; }
  if (t.dataset.prog) { abrirPrograma(t.dataset.prog); return; }
  if (t.hasAttribute('data-nuevo-programa')) { abrirPrograma(null); return; }
  if (t.hasAttribute('data-prog-todos')) { S.progTodos = !S.progTodos; render(); return; }
  if (t.dataset.colTodas) { const i = Number(t.dataset.colTodas); S.colTodas.has(i) ? S.colTodas.delete(i) : S.colTodas.add(i); render(); return; }
  if (t.dataset.calvista) { S.calVista = t.dataset.calvista; try { localStorage.setItem('calVista', S.calVista); } catch (_) {} render(); return; }
  if (t.dataset.calmes) { S.calMes = t.dataset.calmes === 'hoy' ? new Date() : new Date(S.calMes.getFullYear(), S.calMes.getMonth() + Number(t.dataset.calmes), 1); render(); return; }
  if (t.hasAttribute('data-nueva-nota')) { abrirNota(null); return; }
  if (t.dataset.etapaEmp) { S.etapa = S.etapa === t.dataset.etapaEmp ? null : t.dataset.etapaEmp; render(); return; }
  if (t.dataset.empresa) { abrirFicha(t.dataset.empresa); return; }
  if (t.hasAttribute('data-nueva-empresa')) { await nuevaEmpresa(); return; }
  if (t.hasAttribute('data-nuevo-sponsor')) { await nuevoSponsor(); return; }
  if (t.dataset.acFormato) {
    const e = empresa(t.dataset.id), f = new Set(e.formatos || []);
    f.has(t.dataset.acFormato) ? f.delete(t.dataset.acFormato) : f.add(t.dataset.acFormato);
    if (await escribir(sb.from('empresas').update({ formatos: [...f] }).eq('id', e.id), 'Guardado.')) { e.formatos = [...f]; t.setAttribute('aria-pressed', String(f.has(t.dataset.acFormato))); }
    return;
  }
  if (t.id === 'cerrar-ficha') { cerrarFicha(); return; }
  if (t.dataset.formato) { const f = new Set(S.borrador.formatos || []); f.has(t.dataset.formato) ? f.delete(t.dataset.formato) : f.add(t.dataset.formato); S.borrador.formatos = [...f]; t.setAttribute('aria-pressed', String(f.has(t.dataset.formato))); $('#msg-empresa').textContent = 'Cambios sin guardar'; return; }
  if (t.id === 'guardar-empresa') { await guardarEmpresa(); return; }
  if (t.dataset.baja) { const c = S.contactos.find(x => x.id === t.dataset.baja); if (await escribir(sb.from('contactos').update({ baja: !c.baja }).eq('id', c.id))) { await cargar('contactos'); render(); } return; }
  if (t.dataset.borrarContacto) { if (t.dataset.confirmar === '1') { if (await escribir(sb.from('contactos').delete().eq('id', t.dataset.borrarContacto), 'Contacto borrado.')) { await cargar('contactos'); render(); } } else { t.dataset.confirmar = '1'; t.textContent = '¿Seguro?'; } return; }
  if (t.dataset.descartar) { if (await escribir(sb.from('envios').update({ estado: 'descartado', notas: 'Descartado desde la app' }).eq('id', t.dataset.descartar), 'Descartado. El flujo lo borra de Gmail.')) { await cargar('envios'); render(); } return; }
  if (t.dataset.guardarTpl) { const id = t.dataset.guardarTpl; if (await escribir(sb.from('plantillas').update({ asunto: $('#tpl-a-' + id).value, cuerpo: $('#tpl-c-' + id).value }).eq('id', id), 'Plantilla guardada.')) await cargar('plantillas'); return; }
  if (t.dataset.guardarPrecio) { const id = t.dataset.guardarPrecio; if (await escribir(sb.from('paquetes').update({ precio: $('#precio-' + id).value.trim() }).eq('id', id), 'Precio guardado.')) await cargar('paquetes'); return; }
  if (t.dataset.pass || t.dataset.activar) { await guardarContrasena(t); return; }
  if (t.dataset.ojo !== undefined) { const i = t.parentElement.querySelector('input'), ver = i.type === 'password'; i.type = ver ? 'text' : 'password'; t.setAttribute('aria-pressed', String(ver)); const l = ver ? 'Ocultar contraseña' : 'Mostrar contraseña'; t.setAttribute('aria-label', l); t.title = l; return; }
  if (t.dataset.quitar) {
    if (t.dataset.confirmar !== '1') { t.dataset.confirmar = '1'; t.textContent = '¿Quitar acceso?'; return; }
    const r = await llamarEquipo({ accion: 'quitar', usuario: t.dataset.quitar });
    if (r.error) { toast(r.error); return; }
    toast('Acceso quitado.'); S.conCuenta = null; await cargar('equipo'); render(); return;
  }
});
$('#velo').addEventListener('click', cerrarFicha);
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && S.abierta) cerrarFicha(); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.fpass) { ev.preventDefault(); ev.target.closest('.acciones').querySelector('[data-pass], [data-activar]').click(); } });
document.addEventListener('keydown', (ev) => {
  const d = ev.target.dataset; if (!d || ev.target.getAttribute('role') !== 'button' || (ev.key !== 'Enter' && ev.key !== ' ')) return;
  if (d.nota) { ev.preventDefault(); abrirNota(d.nota); }
  if (d.prog) { ev.preventDefault(); abrirPrograma(d.prog); }
});
document.addEventListener('input', (ev) => {
  const k = ev.target.dataset && ev.target.dataset.k;
  if (k && S.borrador) { S.borrador[k] = ev.target.value; const m = $('#msg-empresa'); if (m) m.textContent = 'Cambios sin guardar'; return; }
  if (ev.target.id === 'f-q') { S.q = ev.target.value; const pos = ev.target.selectionStart; $('#sp-cuerpo').innerHTML = htmlEmpresas(); const el = $('#f-q'); el.focus(); el.setSelectionRange(pos, pos); }
});
document.addEventListener('change', (ev) => {
  if (ev.target.dataset && ev.target.dataset.ac) { guardarAcuerdo(ev.target); return; }
  if (ev.target.id === 'f-resp') { S.resp = ev.target.value; render(); }
  if (ev.target.id === 'f-rubro') { S.rubro = ev.target.value; $('#sp-cuerpo').innerHTML = htmlEmpresas(); }
  if (ev.target.id === 'f-tipo') { S.tipo = ev.target.value; $('#sp-cuerpo').innerHTML = htmlEmpresas(); }
  if (ev.target.id === 'f-nivel') { S.nivel = ev.target.value; $('#sp-cuerpo').innerHTML = htmlEmpresas(); }
  if (ev.target.id === 'f-acuerdo') { S.acuerdo = ev.target.value; $('#sp-cuerpo').innerHTML = htmlEmpresas(); }
  if (ev.target.id === 'd-verificar') { const m = $('#msg-empresa'); if (m) m.textContent = 'Cambios sin guardar'; }
});
document.addEventListener('submit', async (ev) => {
  if (ev.target.id === 'f-contacto') {
    ev.preventDefault();
    const email = $('#c-email').value.trim(), nombre = $('#c-nombre').value.trim(), msg = $('#msg-contacto');
    if (!email && !nombre) { msg.textContent = 'Poné al menos un nombre o un mail.'; return; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = 'Ese mail no parece válido.'; return; }
    const ok = await escribir(sb.from('contactos').insert({ empresa_id: S.abierta, nombre, cargo: $('#c-cargo').value.trim(), email, telefono: $('#c-tel').value.trim(), origen: $('#c-origen').value.trim() }), 'Contacto agregado.');
    if (ok) {
      const e = empresa(S.abierta);
      if (email && e.etapa === 'prospecto') await escribir(sb.from('empresas').update({ etapa: 'listo' }).eq('id', e.id));
      await Promise.all([cargar('contactos'), cargar('empresas')]);
      S.borrador.etapa = empresa(S.abierta).etapa; render();
    }
  }
  if (ev.target.id === 'f-miembro') {
    ev.preventDefault();
    const msg = $('#msg-miembro'); msg.textContent = 'Creando…';
    const r = await llamarEquipo({ accion: 'crear', usuario: $('#m-usuario').value.trim().toLowerCase(), nombre: $('#m-nombre').value.trim(), contrasena: $('#m-pass').value, rol: $('#m-rol').value });
    if (r.error) { msg.textContent = r.error; return; }
    toast('Usuario creado. Ya puede entrar.'); S.conCuenta = null; await cargar('equipo'); render();
  }
}); 

iniciar();
