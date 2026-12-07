# SciLink - Repositorio de papers

Esta versión utiliza enlaces externos HTTPS para consultar los papers. **No permite subir ni almacenar archivos PDF**.

## Funcionamiento
- Al publicar o editar un paper, captura el enlace HTTPS en el campo **Enlace (https)**.
- La aplicación guarda ese enlace en la columna `url_fuente` de la tabla `papers`.
- En Explorar, Ver resumen y Favoritos, el título o el enlace permite abrir la fuente externa en una pestaña nueva.
- No se necesita instalar Multer ni crear carpetas `uploads`.
- No se requiere migración para archivos PDF; utiliza el esquema SQL original `schema.sql`.

## Instalación
1. Instala Node.js y MySQL.
2. En la carpeta del proyecto ejecuta `npm install`.
3. Configura las variables de conexión a MySQL y `JWT_SECRET` en el archivo `.env` según `lib.js`.
4. Crea la base de datos e importa `schema.sql`.
5. Inicia el servidor con `npm start`.

## Nota
El enlace debe comenzar con `https://`. Utiliza enlaces públicos y estables de repositorios académicos, revistas o plataformas de acceso abierto. El contenido del documento permanece alojado en la fuente original, no en EC2.
