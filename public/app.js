const $ = (s) => document.querySelector(s);
const el = (t, p = {}, ...c) => {
  const e = document.createElement(t);
  for (const [k, v] of Object.entries(p)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : (k === 'placeholder' || k === 'aria-label' ? tr(v) : v));
  }
  e.append(...c.flat().filter((x) => x !== null && x !== undefined && x !== false).map((x) => (typeof x === 'string' ? tr(x) : x)));
  return e;
};
const campo = (l, i) => el('label', { class: 'c' }, l, i);
const mount = (...n) => $('#app').replaceChildren(...n);
const msg = (t, ok) => { $('#msg').textContent = tr(t || ''); $('#msg').className = ok ? 'ok' : 'err'; };

let S = { token: sessionStorage.getItem('t'), rol: sessionStorage.getItem('r'), nombre: sessionStorage.getItem('n'), com: [], f: { q: '', comunidad: '', anio: '', orden: 'top' } };

async function api(url, method = 'GET', body) {
  const r = await fetch('/api' + url, {
    method, headers: { 'Content-Type': 'application/json', ...(S.token && { Authorization: 'Bearer ' + S.token }) },
    body: body && JSON.stringify(body)
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && S.token) { salir(); }
  if (!r.ok) throw new Error(d.error || 'Error');
  return d;
}
const intenta = (f) => async (...a) => { try { await f(...a); } catch (e) { msg(e.message); } };

function salir() { S.token = null; sessionStorage.clear(); $('#nav').replaceChildren(); $('#quien').textContent = ''; vistaAuth(); }
function sesion(d) {
  S.vista = 'explorar'; S.token = d.token; S.rol = d.rol; S.nombre = d.nombre;
  sessionStorage.setItem('t', d.token); sessionStorage.setItem('r', d.rol); sessionStorage.setItem('n', d.nombre);
  msg(''); arrancar();
}

// ---------- Autenticación ----------
function vistaAuth() {
  let reg = false;
  const user = el('input', { autocomplete: 'username' }), email = el('input', { type: 'email', autocomplete: 'email' }),
    pass = el('input', { type: 'password', autocomplete: 'current-password' });
  const userC = campo('Nombre de usuario', user); userC.hidden = true;
  const titulo = el('h2', {}, 'Iniciar sesión'), btn = el('button', {}, 'Entrar'), alt = el('button', { class: 'sec', type: 'button' }, 'Crear cuenta');
  btn.addEventListener('click', intenta(async () => {
    if (reg) {
      await api('/registro', 'POST', { username: user.value, email: email.value, password: pass.value });
      msg('Cuenta creada. Ya puedes iniciar sesión.', 1); alt.click(); return;
    }
    const d = await api('/login', 'POST', { email: email.value, password: pass.value });
    d.requiere_2fa ? vista2fa(d.temp) : sesion(d);
  }));
  alt.addEventListener('click', () => {
    reg = !reg; userC.hidden = !reg; titulo.textContent = reg ? 'Crear cuenta' : 'Iniciar sesión';
    btn.textContent = reg ? 'Registrarme' : 'Entrar'; alt.textContent = reg ? 'Ya tengo cuenta' : 'Crear cuenta';
  });
  mount(el('div', { class: 'card auth' }, titulo, userC, campo('Correo', email), campo('Contraseña (mínimo 8)', pass),
    el('div', { class: 'acc' }, btn, alt)));
}
function vista2fa(temp) {
  const c = el('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '12' });
  mount(el('div', { class: 'card auth' }, el('h2', {}, 'Verificación en dos pasos'),
    el('p', { class: 'meta' }, 'Escribe el código de 6 dígitos de Google Authenticator, o un código de respaldo.'),
    campo('Código', c), el('button', { onclick: intenta(async () => sesion(await api('/login/2fa', 'POST', { temp, codigo: c.value }))) }, 'Verificar')));
}

// ---------- Estructura ----------
async function arrancar() {
  S.com = await api('/comunidades').catch(() => []);
  $('#quien').textContent = `${S.nombre} (${tr(S.rol)})`;
  const items = S.rol === 'admin'
    ? [['Explorar', 'explorar'], ['Moderación', 'moderacion'], ['Usuarios', 'usuarios'], ['Comunidades', 'comunidades'], ['Bitácora', 'bitacora']]
    : [['Explorar', 'explorar'], ['Publicar', 'publicar'], ['Favoritos', 'favoritos']];
  $('#nav').replaceChildren(...items.map(([t, v]) => el('button', { class: 'sec', 'data-v': v, onclick: () => ir(v) }, t)),
    el('button', { class: 'sec', onclick: salir }, 'Salir'));
  ir(VISTAS[S.vista] ? S.vista : 'explorar');
}
const VISTAS = { explorar: vExplorar, publicar: (id) => vForm(id), favoritos: vFavoritos, moderacion: vModeracion, usuarios: vUsuarios, comunidades: vComunidades, bitacora: vBitacora };
function ir(v, arg) {
  S.vista = v; msg('');
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  intenta(() => VISTAS[v](arg))();
}
const tabla = (cab, filas) => el('div', { class: 'tw card' }, el('table', {}, el('thead', {}, el('tr', {}, cab.map((c) => el('th', {}, c)))),
  el('tbody', {}, filas.map((f) => el('tr', {}, f.map((c) => el('td', {}, c)))))));
const fecha = (s) => String(s || '').slice(0, 16).replace('T', ' ');

// ---------- Explorar ----------
async function vExplorar() {
  const f = S.f, lista = el('div');
  const q = el('input', { type: 'search', value: f.q, placeholder: 'Título, autor o tema' });
  const com = el('select', {}, el('option', { value: '' }, 'Todas'), S.com.map((c) => el('option', { value: c.slug }, c.nombre)));
  const anio = el('input', { type: 'number', value: f.anio, min: '1900' });
  const ord = el('select', {}, el('option', { value: 'top' }, 'Más votados'), el('option', { value: 'nuevo' }, 'Más recientes'));
  com.value = f.comunidad; ord.value = f.orden;
  const buscar = intenta(async () => {
    Object.assign(S.f, { q: q.value, comunidad: com.value, anio: anio.value, orden: ord.value });
    const qs = new URLSearchParams(Object.entries(S.f).filter(([, v]) => v)).toString();
    const ps = await api('/papers?' + qs);
    lista.replaceChildren(...(ps.length ? ps.map((p) => tarjeta(p, buscar)) : [el('p', { class: 'meta' }, 'No hay papers con esos filtros. Prueba otra búsqueda o publica el primero.')]));
  });
  mount(el('h2', {}, 'Explorar papers'),
    el('div', { class: 'grid' }, campo('Buscar', q), campo('Comunidad', com), campo('Año', anio), campo('Orden', ord)),
    el('button', { onclick: buscar }, 'Buscar'), el('div', { style: 'height:14px' }), lista);
  buscar();
}
function tarjeta(p, recargar) {
  const mio = p.autor_usuario === S.nombre, gestiona = mio || S.rol === 'admin';
  const votar = (v) => intenta(async () => { await api(`/papers/${p.id}/voto`, 'POST', { valor: p.mi_voto === v ? 0 : v }); recargar(); });
  return el('article', { class: 'card paper' },
    el('div', { class: 'votos' }, el('button', { class: p.mi_voto === 1 ? 'on' : '', 'aria-label': 'Voto positivo', onclick: votar(1) }, '▲'), String(p.puntos),
      el('button', { class: p.mi_voto === -1 ? 'on' : '', 'aria-label': 'Voto negativo', onclick: votar(-1) }, '▼')),
    el('div', {}, el('h3', {}, el('a', { href: p.url_fuente, target: '_blank', rel: 'noopener noreferrer' }, p.titulo)),
      el('div', { class: 'meta' }, `${p.comunidad} · ${p.autores} · ${p.anio} · ${p.fuente}${p.autor_usuario ? ' · ' + tr('por') + ' ' + p.autor_usuario : ''}`),
      el('div', { class: 'acc' },
        el('button', { class: 'sec', onclick: intenta(() => detalle(p.id)) }, `${tr('Resumen y comentarios')} (${p.n_comentarios})`),
        el('button', { class: 'sec', onclick: intenta(async () => { await api('/favoritos/' + p.id, p.favorito ? 'DELETE' : 'POST'); msg(p.favorito ? 'Quitado de favoritos' : 'Guardado en favoritos', 1); p.favorito = !p.favorito; recargar(); }) }, p.favorito ? '★ Guardado' : '☆ Guardar'),
        gestiona && el('button', { class: 'sec', onclick: () => ir('publicar', p.id) }, 'Editar'),
        gestiona && el('button', { class: 'pel', onclick: intenta(async () => { if (confirm(tr('¿Eliminar este paper?'))) { await api('/papers/' + p.id, 'DELETE'); msg('Paper eliminado', 1); recargar(); } }) }, 'Eliminar'))));
}
async function detalle(id) {
  const p = await api('/papers/' + id), box = el('div');
  const pinta = (cs) => box.replaceChildren(...cs.map((k) => el('div', { class: 'com' },
    el('div', { class: 'meta' }, `${k.username || tr('usuario eliminado')} · ${fecha(k.creado)}`), el('div', {}, k.texto),
    (k.username === S.nombre || S.rol === 'admin') && el('button', { class: 'sec', onclick: intenta(async () => { await api('/comentarios/' + k.id, 'DELETE'); detalle(id); }) }, 'Borrar'))));
  const t = el('textarea', { maxlength: '2000' });
  mount(el('button', { class: 'sec', onclick: () => ir('explorar') }, '← Volver'),
    el('div', { class: 'card' }, el('h2', {}, p.titulo), el('div', { class: 'meta' }, `${p.autores} · ${p.anio}${p.doi ? ' · DOI ' + p.doi : ''}`),
      el('p', {}, p.resumen), el('a', { href: p.url_fuente, target: '_blank', rel: 'noopener noreferrer' }, 'Leer el paper en la fuente abierta')),
    el('h3', {}, 'Comentarios'), box, campo('Escribe un comentario', t),
    el('div', { class: 'acc' }, el('button', { onclick: intenta(async () => { await api(`/papers/${id}/comentarios`, 'POST', { texto: t.value }); detalle(id); }) }, 'Comentar')));
  pinta(p.comentarios);
  if (!p.comentarios.length) box.append(el('p', { class: 'meta' }, 'Aún no hay comentarios. Sé el primero.'));
}

// ---------- Publicar / editar ----------
async function vForm(id) {
  const p = id ? await api('/papers/' + id) : {};
  const I = { com: el('select', {}, S.com.map((c) => el('option', { value: c.id }, c.nombre))), titulo: el('input', { value: p.titulo || '' }),
    autores: el('input', { value: p.autores || '', placeholder: 'Apellido, N.; Apellido, N.' }), resumen: el('textarea', {}, p.resumen || ''),
    anio: el('input', { type: 'number', value: p.anio || '' }), doi: el('input', { value: p.doi || '', placeholder: '10.xxxx/xxxxx' }),
    url: el('input', { type: 'url', value: p.url_fuente || '', placeholder: 'https://...' }),
    fuente: el('select', {}, ['arxiv', 'pmc', 'doaj', 'biorxiv', 'otra'].map((f) => el('option', { value: f }, f))) };
  if (p.comunidad_id) I.com.value = p.comunidad_id; if (p.fuente) I.fuente.value = p.fuente;
  const guardar = intenta(async () => {
    const b = { comunidad_id: Number(I.com.value), titulo: I.titulo.value, autores: I.autores.value, resumen: I.resumen.value,
      anio: Number(I.anio.value), doi: I.doi.value.trim() || null, url_fuente: I.url.value, fuente: I.fuente.value };
    await api(id ? '/papers/' + id : '/papers', id ? 'PUT' : 'POST', b);
    msg(id ? 'Paper modificado' : 'Paper publicado', 1); ir('explorar');
  });
  mount(el('h2', {}, id ? 'Editar paper' : 'Publicar un paper'), el('p', { class: 'meta' }, 'Solo se guardan los datos y el enlace a la fuente de acceso abierto; no se suben PDFs.'),
    el('div', { class: 'card' }, el('div', { class: 'grid' }, campo('Comunidad', I.com), campo('Año', I.anio), campo('Fuente', I.fuente), campo('DOI (opcional)', I.doi)),
      campo('Título', I.titulo), el('div', { style: 'height:10px' }), campo('Autores', I.autores), el('div', { style: 'height:10px' }),
      campo('Enlace (https)', I.url), el('div', { style: 'height:10px' }), campo('Resumen', I.resumen),
      el('div', { class: 'acc' }, el('button', { onclick: guardar }, id ? 'Guardar cambios' : 'Publicar'), id && el('button', { class: 'sec', onclick: () => ir('explorar') }, 'Cancelar'))));
}

async function vFavoritos() {
  const fs = await api('/favoritos');
  mount(el('h2', {}, 'Mis favoritos'), ...(fs.length ? fs.map((p) => el('div', { class: 'card' }, el('h3', {}, el('a', { href: p.url_fuente, target: '_blank', rel: 'noopener noreferrer' }, p.titulo)),
    el('div', { class: 'meta' }, `${p.autores} · ${p.anio}`),
    el('div', { class: 'acc' }, el('button', { class: 'sec', onclick: () => detalle(p.id).catch((e) => msg(e.message)) }, 'Ver resumen'),
      el('button', { class: 'sec', onclick: intenta(async () => { await api('/favoritos/' + p.id, 'DELETE'); ir('favoritos'); }) }, 'Quitar')))) : [el('p', { class: 'meta' }, 'Todavía no guardas ningún paper. Usa "Guardar" en Explorar.')]));
}

// ---------- Administración ----------
async function vModeracion() {
  const ps = await api('/admin/papers');
  mount(el('h2', {}, 'Moderación de papers'), tabla(['ID', 'Título', 'Estado', 'Puntos', 'Acciones'], ps.map((p) => [String(p.id), p.titulo.slice(0, 60), p.estado, String(p.puntos),
    el('span', { class: 'acc' }, el('button', { class: 'sec', onclick: intenta(async () => { await api(`/admin/papers/${p.id}/estado`, 'PUT', { estado: p.estado === 'visible' ? 'oculto' : 'visible' }); ir('moderacion'); }) }, p.estado === 'visible' ? 'Ocultar' : 'Mostrar'),
      el('button', { class: 'pel', onclick: intenta(async () => { if (confirm(tr('¿Eliminar definitivamente?'))) { await api('/papers/' + p.id, 'DELETE'); ir('moderacion'); } }) }, 'Eliminar'))])));
}
async function vUsuarios() {
  const us = await api('/admin/usuarios');
  mount(el('h2', {}, 'Usuarios'), tabla(['ID', 'Usuario', 'Rol', 'Estado', 'Alta', ''], us.map((u) => [String(u.id), u.username, u.rol, u.estado, fecha(u.creado),
    u.rol === 'admin' ? '' : el('button', { class: u.estado === 'activo' ? 'pel' : 'sec', onclick: intenta(async () => { await api(`/admin/usuarios/${u.id}/estado`, 'PUT', { estado: u.estado === 'activo' ? 'suspendido' : 'activo' }); ir('usuarios'); }) }, u.estado === 'activo' ? 'Suspender' : 'Reactivar')])));
}
async function vComunidades() {
  const cs = await api('/comunidades'), slug = el('input', { placeholder: 'ej. quimica' }), nom = el('input'), des = el('input');
  mount(el('h2', {}, 'Comunidades'), el('div', { class: 'card' }, el('div', { class: 'grid' }, campo('Identificador (minúsculas)', slug), campo('Nombre', nom), campo('Descripción', des)),
    el('button', { onclick: intenta(async () => { await api('/admin/comunidades', 'POST', { slug: slug.value, nombre: nom.value, descripcion: des.value }); S.com = await api('/comunidades'); msg('Comunidad creada', 1); ir('comunidades'); }) }, 'Crear')),
    tabla(['Nombre', 'Identificador', ''], cs.map((c) => [c.nombre, c.slug, el('button', { class: 'pel', onclick: intenta(async () => { if (confirm(tr('¿Eliminar comunidad?'))) { await api('/admin/comunidades/' + c.id, 'DELETE'); S.com = await api('/comunidades'); ir('comunidades'); } }) }, 'Eliminar')])));
}
async function vBitacora() {
  const b = await api('/admin/bitacora');
  mount(el('h2', {}, 'Bitácora (últimos 100 eventos)'), tabla(['Fecha', 'Usuario', 'Acción', 'Detalle', 'IP'], b.map((r) => [fecha(r.fecha), String(r.usuario_id ?? '—'), r.accion, r.detalle || '', r.ip || ''])));
}

function aplicarIdioma() {
  document.documentElement.lang = LANG;
  document.title = LANG === 'en' ? 'SciLink · Open paper repository' : 'Atlas Abierto · Repositorio de papers';
  $('#lang').textContent = LANG === 'es' ? 'EN' : 'ES';
  $('#lang').setAttribute('aria-label', LANG === 'es' ? 'Change language to English' : 'Cambiar idioma a español');
  $('#pie').textContent = `© 2026 Atlas Abierto · ${LANG === 'es' ? 'Desarrollado por' : 'Developed by'} Bruno Barrón`;
}
$('#lang').addEventListener('click', () => {
  LANG = LANG === 'es' ? 'en' : 'es';
  try { localStorage.setItem('lang', LANG); } catch { /* sin almacenamiento */ }
  aplicarIdioma(); msg('');
  S.token ? arrancar() : vistaAuth();
});
aplicarIdioma();
S.token ? arrancar() : vistaAuth();
