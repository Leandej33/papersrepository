-- Repositorio de papers abiertos (tipo Reddit) · Aurora MySQL
CREATE DATABASE IF NOT EXISTS repositorio_papers CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE repositorio_papers;

-- ===== USUARIOS (datos de acceso) =====
CREATE TABLE usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(30) NOT NULL UNIQUE,
  email_hash CHAR(64) NOT NULL UNIQUE,            -- HASH: SHA-256 del correo (búsqueda y unicidad)
  password_hash VARCHAR(100) NOT NULL,            -- HASH: bcrypt
  rol ENUM('usuario','admin') NOT NULL DEFAULT 'usuario',
  estado ENUM('activo','suspendido') NOT NULL DEFAULT 'activo',
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ===== FRAGMENTACIÓN VERTICAL: datos sensibles en otra tabla =====
CREATE TABLE usuarios_privado (
  usuario_id INT PRIMARY KEY,
  email_enc VARCHAR(400) NOT NULL,                -- CIFRADO: AES-256-GCM
  totp_secret_enc VARCHAR(255) NULL,              -- CIFRADO: AES-256-GCM (solo admin)
  totp_activo BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE codigos_respaldo (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  codigo_hash VARCHAR(100) NOT NULL,              -- HASH: bcrypt
  usado BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  INDEX (usuario_id)
);

-- ===== CONTENIDO =====
CREATE TABLE comunidades (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(80) NOT NULL,
  descripcion VARCHAR(300),
  creada_por INT,
  creada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (creada_por) REFERENCES usuarios(id) ON DELETE SET NULL
);

CREATE TABLE papers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  comunidad_id INT NOT NULL,
  usuario_id INT NULL,
  titulo VARCHAR(300) NOT NULL,
  autores VARCHAR(500) NOT NULL,
  resumen TEXT NOT NULL,
  anio SMALLINT NOT NULL,
  doi VARCHAR(120) NULL UNIQUE,
  url_fuente VARCHAR(500) NOT NULL,               -- enlace al paper en acceso abierto (no se guardan PDFs)
  fuente ENUM('arxiv','pmc','doaj','biorxiv','otra') NOT NULL DEFAULT 'otra',
  puntos INT NOT NULL DEFAULT 0,                  -- suma de votos (se actualiza en transacción)
  estado ENUM('visible','oculto') NOT NULL DEFAULT 'visible',
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (comunidad_id) REFERENCES comunidades(id),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  INDEX idx_com_pts (comunidad_id, puntos),
  INDEX idx_anio (anio),
  FULLTEXT INDEX ft_busqueda (titulo, autores, resumen)
);

CREATE TABLE votos (
  usuario_id INT NOT NULL,
  paper_id INT NOT NULL,
  valor TINYINT NOT NULL,                         -- 1 ó -1
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id, paper_id),
  CHECK (valor IN (-1, 1)),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE
);

CREATE TABLE comentarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  paper_id INT NOT NULL,
  usuario_id INT NULL,
  padre_id INT NULL,                              -- respuestas anidadas
  texto VARCHAR(2000) NOT NULL,
  estado ENUM('visible','oculto') NOT NULL DEFAULT 'visible',
  creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  FOREIGN KEY (padre_id) REFERENCES comentarios(id) ON DELETE CASCADE,
  INDEX (paper_id, creado)
);

CREATE TABLE favoritos (
  usuario_id INT NOT NULL,
  paper_id INT NOT NULL,
  guardado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id, paper_id),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE
);

-- ===== PARTICIONADO HORIZONTAL: bitácora por año (MySQL no permite FKs en tablas particionadas) =====
CREATE TABLE bitacora (
  id BIGINT AUTO_INCREMENT,
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  usuario_id INT NULL,
  accion VARCHAR(60) NOT NULL,
  detalle VARCHAR(255) NULL,
  ip VARCHAR(45) NULL,
  PRIMARY KEY (id, fecha),
  INDEX (usuario_id)
) PARTITION BY RANGE (YEAR(fecha)) (
  PARTITION p2025 VALUES LESS THAN (2026),
  PARTITION p2026 VALUES LESS THAN (2027),
  PARTITION p2027 VALUES LESS THAN (2028),
  PARTITION pmax  VALUES LESS THAN MAXVALUE
);

-- ===== Datos iniciales =====
INSERT INTO comunidades (slug, nombre, descripcion) VALUES
 ('computacion','Computación','Algoritmos, IA, sistemas y bases de datos'),
 ('biologia','Biología','Genética, ecología y biología molecular'),
 ('medicina','Medicina','Investigación clínica y salud pública'),
 ('fisica','Física','De la mecánica cuántica a la astrofísica'),
 ('ciencias-sociales','Ciencias sociales','Educación, economía y sociedad');

-- ===== Usuario de la aplicación (privilegios mínimos, TLS obligatorio) =====
CREATE USER IF NOT EXISTS 'leandej33'@'%' IDENTIFIED BY '' REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE ON repositorio_papers.* TO 'leandej33'@'%';
FLUSH PRIVILEGES;
