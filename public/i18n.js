// Idioma: español (por defecto) o inglés. Las claves son los textos en español.
let LANG = (navigator.language || '').toLowerCase().startsWith('en') ? 'en' : 'es';
try { const g = localStorage.getItem('lang'); if (g === 'es' || g === 'en') LANG = g; } catch { /* sin almacenamiento */ }

const EN = {
  // Autenticación
  'Iniciar sesión': 'Log in', 'Entrar': 'Log in', 'Crear cuenta': 'Create account', 'Nombre de usuario': 'Username',
  'Correo': 'Email', 'Contraseña (mínimo 8)': 'Password (min. 8)', 'Registrarme': 'Sign up', 'Ya tengo cuenta': 'I already have an account',
  'Verificación en dos pasos': 'Two-step verification', 'Código': 'Code', 'Verificar': 'Verify',
  'Escribe el código de 6 dígitos de Google Authenticator, o un código de respaldo.': 'Enter the 6-digit code from Google Authenticator, or a backup code.',
  'Cuenta creada. Ya puedes iniciar sesión.': 'Account created. You can now log in.',
  // Navegación
  'Explorar': 'Explore', 'Publicar': 'Publish', 'Favoritos': 'Favorites', 'Salir': 'Log out', 'Moderación': 'Moderation',
  'Usuarios': 'Users', 'Comunidades': 'Communities', 'Bitácora': 'Audit log',
  // Explorar
  'Explorar papers': 'Explore papers', 'Buscar': 'Search', 'Título, autor o tema': 'Title, author or topic', 'Comunidad': 'Community',
  'Año': 'Year', 'Orden': 'Sort by', 'Todas': 'All', 'Más votados': 'Most voted', 'Más recientes': 'Most recent',
  'No hay papers con esos filtros. Prueba otra búsqueda o publica el primero.': 'No papers match those filters. Try another search or publish the first one.',
  'Voto positivo': 'Upvote', 'Voto negativo': 'Downvote', 'Resumen y comentarios': 'Abstract and comments', 'por': 'by',
  'Editar': 'Edit', 'Eliminar': 'Delete', '★ Guardado': '★ Saved', '☆ Guardar': '☆ Save',
  'Quitado de favoritos': 'Removed from favorites', 'Guardado en favoritos': 'Saved to favorites', 'Paper eliminado': 'Paper deleted',
  '¿Eliminar este paper?': 'Delete this paper?',
  // Detalle
  '← Volver': '← Back', 'Leer el paper en la fuente abierta': 'Read the paper at the open source', 'Comentarios': 'Comments',
  'Aún no hay comentarios. Sé el primero.': 'No comments yet. Be the first.', 'Escribe un comentario': 'Write a comment',
  'Comentar': 'Comment', 'Borrar': 'Remove', 'usuario eliminado': 'deleted user',
  // Publicar
  'Editar paper': 'Edit paper', 'Publicar un paper': 'Publish a paper',
  'Solo se guardan los datos y el enlace a la fuente de acceso abierto; no se suben PDFs.': 'Only the metadata and the link to the open-access source are stored; PDFs are not uploaded.',
  'Fuente': 'Source', 'DOI (opcional)': 'DOI (optional)', 'Título': 'Title', 'Autores': 'Authors', 'Enlace (https)': 'Link (https)',
  'Resumen': 'Abstract', 'Guardar cambios': 'Save changes', 'Cancelar': 'Cancel', 'Paper modificado': 'Paper updated', 'Paper publicado': 'Paper published',
  // Favoritos
  'Mis favoritos': 'My favorites', 'Todavía no guardas ningún paper. Usa "Guardar" en Explorar.': 'You have not saved any papers yet. Use "Save" in Explore.',
  'Ver resumen': 'View abstract', 'Quitar': 'Remove',
  // Administración
  'Moderación de papers': 'Paper moderation', 'Estado': 'Status', 'Puntos': 'Points', 'Acciones': 'Actions', 'Ocultar': 'Hide', 'Mostrar': 'Show',
  '¿Eliminar definitivamente?': 'Delete permanently?', 'Rol': 'Role', 'Alta': 'Joined', 'Suspender': 'Suspend', 'Reactivar': 'Reactivate',
  'Identificador (minúsculas)': 'Identifier (lowercase)', 'Nombre': 'Name', 'Descripción': 'Description', 'Crear': 'Create', 'Identificador': 'Identifier',
  'Comunidad creada': 'Community created', '¿Eliminar comunidad?': 'Delete community?',
  'Bitácora (últimos 100 eventos)': 'Audit log (last 100 events)', 'Fecha': 'Date', 'Usuario': 'User', 'Acción': 'Action', 'Detalle': 'Details',
  'usuario': 'user', 'admin': 'admin', 'visible': 'visible', 'oculto': 'hidden', 'activo': 'active', 'suspendido': 'suspended',
  // Comunidades iniciales
  'Computación': 'Computing', 'Biología': 'Biology', 'Medicina': 'Medicine', 'Física': 'Physics', 'Ciencias sociales': 'Social sciences',
  // Mensajes del servidor
  'Datos inválidos (usuario 3-30 letras/números, contraseña mínimo 8)': 'Invalid data (username 3-30 letters/numbers, password min. 8)',
  'Usuario o correo ya registrado': 'Username or email already registered', 'Credenciales incorrectas': 'Incorrect credentials',
  'Cuenta suspendida': 'Account suspended', 'Sesión expirada, vuelve a iniciar': 'Session expired, please log in again',
  'Código incorrecto': 'Incorrect code', 'Sesión inválida': 'Invalid session', 'Sin permiso': 'Not allowed',
  'Título de 5 a 300 caracteres': 'Title must be 5 to 300 characters', 'Autores obligatorios (máx. 500)': 'Authors are required (max. 500)',
  'Resumen de 20 a 5000 caracteres': 'Abstract must be 20 to 5000 characters', 'Año inválido': 'Invalid year', 'DOI inválido': 'Invalid DOI',
  'El enlace debe ser https://': 'The link must start with https://', 'Ese DOI ya está publicado': 'That DOI is already published',
  'Comunidad inexistente': 'Community does not exist', 'No encontrado o sin permiso': 'Not found or not allowed', 'No encontrado': 'Not found',
  'Voto inválido': 'Invalid vote', 'Comentario de 1 a 2000 caracteres': 'Comment must be 1 to 2000 characters',
  'Paper o comentario inexistente': 'Paper or comment does not exist', 'Estado inválido': 'Invalid status',
  'No puedes suspenderte a ti mismo': 'You cannot suspend yourself', 'Datos inválidos (slug en minúsculas)': 'Invalid data (identifier in lowercase)',
  'Esa comunidad ya existe': 'That community already exists', 'La comunidad tiene papers': 'The community has papers',
  'Error del servidor': 'Server error', 'Error': 'Error'
};

const tr = (s) => (LANG === 'en' && Object.prototype.hasOwnProperty.call(EN, s) ? EN[s] : s);
