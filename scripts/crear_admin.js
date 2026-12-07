// Uso: node scripts/crear_admin.js usuario correo contraseña
const bcrypt = require('bcrypt'), crypto = require('crypto'), QR = require('qrcode');
const { authenticator } = require('otplib');
const { pool, enc, hashEmail } = require('../lib');

(async () => {
  const [username, email, password] = process.argv.slice(2);
  if (!username || !email || !password || password.length < 10) {
    console.log('Uso: node scripts/crear_admin.js usuario correo contraseña(mín. 10)'); process.exit(1);
  }
  const secreto = authenticator.generateSecret();
  const codigos = Array.from({ length: 8 }, () => crypto.randomBytes(4).toString('hex'));
  const cn = await pool.getConnection();
  try {
    await cn.beginTransaction();
    const [r] = await cn.query("INSERT INTO usuarios (username,email_hash,password_hash,rol) VALUES (?,?,?, 'admin')",
      [username, hashEmail(email), await bcrypt.hash(password, 12)]);
    await cn.query('INSERT INTO usuarios_privado (usuario_id,email_enc,totp_secret_enc,totp_activo) VALUES (?,?,?,TRUE)',
      [r.insertId, enc(email.toLowerCase()), enc(secreto)]);
    for (const c of codigos)
      await cn.query('INSERT INTO codigos_respaldo (usuario_id,codigo_hash) VALUES (?,?)', [r.insertId, await bcrypt.hash(c, 10)]);
    await cn.commit();
  } catch (e) { await cn.rollback(); console.error('Error:', e.message); process.exit(1); }
  const uri = authenticator.keyuri(username, 'Repositorio Papers', secreto);
  console.log('\nEscanea este QR con Google Authenticator:\n');
  console.log(await QR.toString(uri, { type: 'terminal', small: true }));
  console.log('Si no puedes escanear, clave manual:', secreto);
  console.log('\nCódigos de respaldo (guárdalos, se muestran una sola vez):\n ', codigos.join('\n  '));
  process.exit(0);
})();
