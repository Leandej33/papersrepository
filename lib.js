require('dotenv').config();
const fs = require('fs'), crypto = require('crypto'), mysql = require('mysql2/promise');

// Conexión segura: TLS verificando el certificado de AWS
const pool = mysql.createPool({
  host: process.env.DB_HOST, port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER, password: process.env.DB_PASS, database: process.env.DB_NAME,
  ssl: { ca: fs.readFileSync(process.env.DB_CA), rejectUnauthorized: true },
  dateStrings: true, connectionLimit: 10
});

const KEY = Buffer.from(process.env.ENC_KEY || '', 'hex');
if (KEY.length !== 32) throw new Error('ENC_KEY debe tener 64 caracteres hexadecimales');

// AES-256-GCM: iv(12) | tag(16) | texto cifrado
const enc = (t) => {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const ct = Buffer.concat([c.update(t, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
};
const dec = (s) => {
  const b = Buffer.from(s, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
};
// SHA-256 del correo normalizado (búsqueda y unicidad sin descifrar)
const hashEmail = (e) => crypto.createHash('sha256').update(String(e).trim().toLowerCase()).digest('hex');

module.exports = { pool, enc, dec, hashEmail };
