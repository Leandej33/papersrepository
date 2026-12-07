const express = require('express'), helmet = require('helmet'), rateLimit = require('express-rate-limit');
const bcrypt = require('bcrypt'), jwt = require('jsonwebtoken'), { authenticator } = require('otplib');
const { pool, enc, dec, hashEmail } = require('./lib');

authenticator.options = { window: 1 };
const S = process.env.JWT_SECRET;
const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '20kb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, max: 600 }));
const lim = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
app.use(express.static('public'));

const h = (f) => (req, res) => f(req, res).catch((e) => { console.error(e); res.status(500).json({ error: 'Error del servidor' }); });
const log = (uid, accion, detalle, ip) =>
  pool.query('INSERT INTO bitacora (usuario_id,accion,detalle,ip) VALUES (?,?,?,?)', [uid, accion, detalle, ip]).catch(() => {});
const firmar = (u) => jwt.sign({ id: u.id }, S, { expiresIn: '2h' });

// Verifica el token y consulta rol/estado reales en la BD (suspensiones inmediatas)
const auth = (rol) => async (req, res, next) => {
  try {
    const t = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), S);
    if (t.fase) throw new Error();
    const [[u]] = await pool.query('SELECT id,username,rol,estado FROM usuarios WHERE id=?', [t.id]);
    if (!u || u.estado !== 'activo') throw new Error();
    if (rol && u.rol !== rol) return res.status(403).json({ error: 'Sin permiso' });
    req.user = u; next();
  } catch { res.status(401).json({ error: 'Sesión inválida' }); }
};
const puede = async (req, tabla, id) => {
  const [[r]] = await pool.query(`SELECT usuario_id FROM ${tabla} WHERE id=?`, [id]);
  return r && (r.usuario_id === req.user.id || req.user.rol === 'admin') ? r : null;
};

// ---------- Registro y login ----------
app.post('/api/registro', lim, h(async (req, res) => {
  const { username = '', email = '', password = '' } = req.body;
  if (!/^\w{3,30}$/.test(username) || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8)
    return res.status(400).json({ error: 'Datos inválidos (usuario 3-30 letras/números, contraseña mínimo 8)' });
  const cn = await pool.getConnection();
  try {
    await cn.beginTransaction();
    const [r] = await cn.query('INSERT INTO usuarios (username,email_hash,password_hash) VALUES (?,?,?)',
      [username, hashEmail(email), await bcrypt.hash(password, 12)]);
    await cn.query('INSERT INTO usuarios_privado (usuario_id,email_enc) VALUES (?,?)', [r.insertId, enc(email.trim().toLowerCase())]);
    await cn.commit();
    log(r.insertId, 'registro', null, req.ip);
    res.status(201).json({ ok: true });
  } catch (e) {
    await cn.rollback();
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Usuario o correo ya registrado' });
    throw e;
  } finally { cn.release(); }
}));

app.post('/api/login', lim, h(async (req, res) => {
  const [[u]] = await pool.query('SELECT * FROM usuarios WHERE email_hash=?', [hashEmail(req.body.email || '')]);
  if (!u || !(await bcrypt.compare(String(req.body.password || ''), u.password_hash))) {
    log(null, 'login_fallido', null, req.ip);
    return res.status(401).json({ error: 'Credenciales incorrectas' });
  }
  if (u.estado !== 'activo') return res.status(403).json({ error: 'Cuenta suspendida' });
  if (u.rol === 'admin') // el administrador necesita segundo factor
    return res.json({ requiere_2fa: true, temp: jwt.sign({ id: u.id, fase: '2fa' }, S, { expiresIn: '5m' }) });
  log(u.id, 'login', null, req.ip);
  res.json({ token: firmar(u), nombre: u.username, rol: u.rol });
}));

app.post('/api/login/2fa', lim, h(async (req, res) => {
  let t;
  try { t = jwt.verify(req.body.temp, S); if (t.fase !== '2fa') throw new Error(); }
  catch { return res.status(401).json({ error: 'Sesión expirada, vuelve a iniciar' }); }
  const [[u]] = await pool.query(
    'SELECT u.id,u.username,u.rol,u.estado,p.totp_secret_enc FROM usuarios u JOIN usuarios_privado p ON p.usuario_id=u.id WHERE u.id=?', [t.id]);
  const c = String(req.body.codigo || '').replace(/\s/g, '');
  const valido = u && u.rol === 'admin' && u.estado === 'activo' && u.totp_secret_enc;
  let ok = valido && /^\d{6}$/.test(c) && authenticator.check(c, dec(u.totp_secret_enc));
  if (valido && !ok && !/^\d{6}$/.test(c)) { // código de respaldo (un solo uso)
    const [cods] = await pool.query('SELECT id,codigo_hash FROM codigos_respaldo WHERE usuario_id=? AND usado=FALSE', [u.id]);
    for (const k of cods) if (await bcrypt.compare(c, k.codigo_hash)) {
      await pool.query('UPDATE codigos_respaldo SET usado=TRUE WHERE id=?', [k.id]); ok = true; break;
    }
  }
  if (!ok) { log(t.id, '2fa_fallido', null, req.ip); return res.status(401).json({ error: 'Código incorrecto' }); }
  log(u.id, 'login_admin', null, req.ip);
  res.json({ token: firmar(u), nombre: u.username, rol: u.rol });
}));

// ---------- Comunidades y papers ----------
app.get('/api/comunidades', auth(), h(async (_, res) => {
  const [r] = await pool.query('SELECT id,slug,nombre,descripcion FROM comunidades ORDER BY nombre');
  res.json(r);
}));

const validarPaper = (b) => {
  const { titulo = '', autores = '', resumen = '', anio, doi, url_fuente = '' } = b;
  if (titulo.length < 5 || titulo.length > 300) return 'Título de 5 a 300 caracteres';
  if (!autores.trim() || autores.length > 500) return 'Autores obligatorios (máx. 500)';
  if (resumen.length < 20 || resumen.length > 5000) return 'Resumen de 20 a 5000 caracteres';
  if (!Number.isInteger(anio) || anio < 1900 || anio > new Date().getFullYear() + 1) return 'Año inválido';
  if (doi && !/^10\.\d{4,9}\/\S+$/.test(doi)) return 'DOI inválido';
  if (!/^https:\/\/\S+$/.test(url_fuente) || url_fuente.length > 500) return 'El enlace debe ser https://';
  return null;
};
const FUENTES = ['arxiv', 'pmc', 'doaj', 'biorxiv', 'otra'];

app.get('/api/papers', auth(), h(async (req, res) => {
  const { q, comunidad, anio, autor, orden, pagina } = req.query;
  const w = ["p.estado='visible'"], a = [req.user.id];
  if (q) { w.push('MATCH(p.titulo,p.autores,p.resumen) AGAINST (? IN NATURAL LANGUAGE MODE)'); a.push(q); }
  if (comunidad) { w.push('c.slug=?'); a.push(comunidad); }
  if (anio) { w.push('p.anio=?'); a.push(Number(anio)); }
  if (autor) { w.push('p.autores LIKE ?'); a.push(`%${autor}%`); }
  const off = (Math.max(Number(pagina) || 1, 1) - 1) * 20;
  const [r] = await pool.query(
    `SELECT p.id,p.titulo,p.autores,p.anio,p.doi,p.url_fuente,p.fuente,p.puntos,p.creado,p.usuario_id,
            c.slug comunidad,u.username autor_usuario,
            (SELECT valor FROM votos v WHERE v.paper_id=p.id AND v.usuario_id=?) mi_voto,
            (SELECT COUNT(*) FROM comentarios k WHERE k.paper_id=p.id AND k.estado='visible') n_comentarios,
            EXISTS(SELECT 1 FROM favoritos f WHERE f.paper_id=p.id AND f.usuario_id=${Number(req.user.id)}) favorito
     FROM papers p JOIN comunidades c ON c.id=p.comunidad_id LEFT JOIN usuarios u ON u.id=p.usuario_id
     WHERE ${w.join(' AND ')} ORDER BY ${orden === 'nuevo' ? 'p.creado' : 'p.puntos'} DESC LIMIT 20 OFFSET ${off}`, a);
  res.json(r);
}));

app.get('/api/papers/:id', auth(), h(async (req, res) => {
  const [[p]] = await pool.query(
    `SELECT p.*,c.slug comunidad,u.username autor_usuario FROM papers p JOIN comunidades c ON c.id=p.comunidad_id
     LEFT JOIN usuarios u ON u.id=p.usuario_id WHERE p.id=? AND p.estado='visible'`, [Number(req.params.id)]);
  if (!p) return res.status(404).json({ error: 'No encontrado' });
  const [comentarios] = await pool.query(
    `SELECT k.id,k.padre_id,k.texto,k.creado,k.usuario_id,u.username FROM comentarios k LEFT JOIN usuarios u ON u.id=k.usuario_id
     WHERE k.paper_id=? AND k.estado='visible' ORDER BY k.creado`, [p.id]);
  res.json({ ...p, comentarios });
}));

app.post('/api/papers', auth(), h(async (req, res) => {
  const err = validarPaper(req.body);
  if (err) return res.status(400).json({ error: err });
  const b = req.body, fuente = FUENTES.includes(b.fuente) ? b.fuente : 'otra';
  try {
    const [r] = await pool.query(
      'INSERT INTO papers (comunidad_id,usuario_id,titulo,autores,resumen,anio,doi,url_fuente,fuente) VALUES (?,?,?,?,?,?,?,?,?)',
      [b.comunidad_id, req.user.id, b.titulo, b.autores, b.resumen, b.anio, b.doi || null, b.url_fuente, fuente]);
    log(req.user.id, 'crear_paper', String(r.insertId), req.ip);
    res.status(201).json({ id: r.insertId });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ese DOI ya está publicado' });
    if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'Comunidad inexistente' });
    throw e;
  }
}));

app.put('/api/papers/:id', auth(), h(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await puede(req, 'papers', id))) return res.status(404).json({ error: 'No encontrado o sin permiso' });
  const err = validarPaper(req.body);
  if (err) return res.status(400).json({ error: err });
  const b = req.body;
  try {
    await pool.query('UPDATE papers SET comunidad_id=?,titulo=?,autores=?,resumen=?,anio=?,doi=?,url_fuente=?,fuente=? WHERE id=?',
      [b.comunidad_id, b.titulo, b.autores, b.resumen, b.anio, b.doi || null, b.url_fuente, FUENTES.includes(b.fuente) ? b.fuente : 'otra', id]);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ese DOI ya está publicado' });
    throw e;
  }
  log(req.user.id, 'editar_paper', String(id), req.ip);
  res.json({ ok: true });
}));

app.delete('/api/papers/:id', auth(), h(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await puede(req, 'papers', id))) return res.status(404).json({ error: 'No encontrado o sin permiso' });
  await pool.query('DELETE FROM papers WHERE id=?', [id]);
  log(req.user.id, 'eliminar_paper', String(id), req.ip);
  res.json({ ok: true });
}));

// ---------- Votos, comentarios, favoritos ----------
app.post('/api/papers/:id/voto', auth(), h(async (req, res) => {
  const id = Number(req.params.id), v = Number(req.body.valor);
  if (![-1, 0, 1].includes(v)) return res.status(400).json({ error: 'Voto inválido' });
  const cn = await pool.getConnection();
  try {
    await cn.beginTransaction();
    const [[p]] = await cn.query("SELECT id FROM papers WHERE id=? AND estado='visible' FOR UPDATE", [id]);
    if (!p) { await cn.rollback(); return res.status(404).json({ error: 'No encontrado' }); }
    const [[ant]] = await cn.query('SELECT valor FROM votos WHERE usuario_id=? AND paper_id=?', [req.user.id, id]);
    if (v === 0) await cn.query('DELETE FROM votos WHERE usuario_id=? AND paper_id=?', [req.user.id, id]);
    else await cn.query('INSERT INTO votos (usuario_id,paper_id,valor) VALUES (?,?,?) ON DUPLICATE KEY UPDATE valor=VALUES(valor), fecha=NOW()', [req.user.id, id, v]);
    await cn.query('UPDATE papers SET puntos=puntos+? WHERE id=?', [v - (ant ? ant.valor : 0), id]);
    await cn.commit();
    const [[n]] = await pool.query('SELECT puntos FROM papers WHERE id=?', [id]);
    res.json(n);
  } catch (e) { await cn.rollback(); throw e; } finally { cn.release(); }
}));

app.post('/api/papers/:id/comentarios', auth(), h(async (req, res) => {
  const texto = String(req.body.texto || '').trim();
  if (!texto || texto.length > 2000) return res.status(400).json({ error: 'Comentario de 1 a 2000 caracteres' });
  try {
    const [r] = await pool.query('INSERT INTO comentarios (paper_id,usuario_id,padre_id,texto) VALUES (?,?,?,?)',
      [Number(req.params.id), req.user.id, req.body.padre_id ? Number(req.body.padre_id) : null, texto]);
    res.status(201).json({ id: r.insertId });
  } catch (e) {
    if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(404).json({ error: 'Paper o comentario inexistente' });
    throw e;
  }
}));

app.put('/api/comentarios/:id', auth(), h(async (req, res) => {
  const id = Number(req.params.id), texto = String(req.body.texto || '').trim();
  if (!texto || texto.length > 2000) return res.status(400).json({ error: 'Comentario de 1 a 2000 caracteres' });
  if (!(await puede(req, 'comentarios', id))) return res.status(404).json({ error: 'No encontrado o sin permiso' });
  await pool.query('UPDATE comentarios SET texto=? WHERE id=?', [texto, id]);
  res.json({ ok: true });
}));

app.delete('/api/comentarios/:id', auth(), h(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await puede(req, 'comentarios', id))) return res.status(404).json({ error: 'No encontrado o sin permiso' });
  await pool.query('DELETE FROM comentarios WHERE id=?', [id]);
  log(req.user.id, 'eliminar_comentario', String(id), req.ip);
  res.json({ ok: true });
}));

app.get('/api/favoritos', auth(), h(async (req, res) => {
  const [r] = await pool.query(
    `SELECT p.id,p.titulo,p.autores,p.anio,p.url_fuente,p.puntos FROM favoritos f JOIN papers p ON p.id=f.paper_id
     WHERE f.usuario_id=? AND p.estado='visible' ORDER BY f.guardado DESC`, [req.user.id]);
  res.json(r);
}));
app.post('/api/favoritos/:id', auth(), h(async (req, res) => {
  try { await pool.query('INSERT IGNORE INTO favoritos (usuario_id,paper_id) VALUES (?,?)', [req.user.id, Number(req.params.id)]); }
  catch (e) { if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(404).json({ error: 'No encontrado' }); throw e; }
  res.status(201).json({ ok: true });
}));
app.delete('/api/favoritos/:id', auth(), h(async (req, res) => {
  await pool.query('DELETE FROM favoritos WHERE usuario_id=? AND paper_id=?', [req.user.id, Number(req.params.id)]);
  res.json({ ok: true });
}));

// ---------- Panel de administración (rol admin + 2FA) ----------
const adm = auth('admin');
app.get('/api/admin/usuarios', adm, h(async (_, res) => {
  const [r] = await pool.query('SELECT id,username,rol,estado,creado FROM usuarios ORDER BY creado DESC LIMIT 200');
  res.json(r);
}));
app.put('/api/admin/usuarios/:id/estado', adm, h(async (req, res) => {
  const id = Number(req.params.id), estado = req.body.estado;
  if (!['activo', 'suspendido'].includes(estado)) return res.status(400).json({ error: 'Estado inválido' });
  if (id === req.user.id) return res.status(400).json({ error: 'No puedes suspenderte a ti mismo' });
  await pool.query("UPDATE usuarios SET estado=? WHERE id=? AND rol<>'admin'", [estado, id]);
  log(req.user.id, 'estado_usuario', `${id}:${estado}`, req.ip);
  res.json({ ok: true });
}));
for (const [ruta, tabla] of [['papers', 'papers'], ['comentarios', 'comentarios']])
  app.put(`/api/admin/${ruta}/:id/estado`, adm, h(async (req, res) => {
    if (!['visible', 'oculto'].includes(req.body.estado)) return res.status(400).json({ error: 'Estado inválido' });
    await pool.query(`UPDATE ${tabla} SET estado=? WHERE id=?`, [req.body.estado, Number(req.params.id)]);
    log(req.user.id, `moderar_${ruta}`, `${req.params.id}:${req.body.estado}`, req.ip);
    res.json({ ok: true });
  }));
app.get('/api/admin/papers', adm, h(async (_, res) => {
  const [r] = await pool.query('SELECT id,titulo,estado,puntos,creado FROM papers ORDER BY creado DESC LIMIT 100');
  res.json(r);
}));
app.post('/api/admin/comunidades', adm, h(async (req, res) => {
  const { slug = '', nombre = '', descripcion = '' } = req.body;
  if (!/^[a-z0-9-]{2,40}$/.test(slug) || !nombre.trim()) return res.status(400).json({ error: 'Datos inválidos (slug en minúsculas)' });
  try {
    const [r] = await pool.query('INSERT INTO comunidades (slug,nombre,descripcion,creada_por) VALUES (?,?,?,?)', [slug, nombre, descripcion.slice(0, 300), req.user.id]);
    res.status(201).json({ id: r.insertId });
  } catch (e) { if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Esa comunidad ya existe' }); throw e; }
}));
app.delete('/api/admin/comunidades/:id', adm, h(async (req, res) => {
  try { await pool.query('DELETE FROM comunidades WHERE id=?', [Number(req.params.id)]); res.json({ ok: true }); }
  catch (e) { if (e.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: 'La comunidad tiene papers' }); throw e; }
}));
app.get('/api/admin/bitacora', adm, h(async (_, res) => {
  const [r] = await pool.query('SELECT id,fecha,usuario_id,accion,detalle,ip FROM bitacora ORDER BY fecha DESC LIMIT 100');
  res.json(r);
}));

app.listen(process.env.PORT || 3000, () => console.log('API lista en el puerto', process.env.PORT || 3000));
