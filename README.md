# Sistema PQRSD de IdeaPro

Sistema de gestión de PQRSD basado en roles, PostgreSQL y vistas separadas para Cliente, Empleado y Administrador.

## Características
- El cliente puede crear y consultar PQRSD sin iniciar sesión (`public/index.html`).
- Funcionarios (Empleados/Administradores) inician sesión (`public/login.html`).
- Panel de administrador con estadísticas (`public/admin.html`).
- Panel de empleado para buscar por radicado y responder (`public/empleado.html`).

## Requisitos previos
- Node.js
- PostgreSQL

## Configuración
1) Instalar
npm install
npm install axios
npm install exceljs
npm install pdfkit


2) Crear base de datos y cargar el esquema (archivo recomendado):
pqrsd_ideapro2 (todo está en schema2.sql)

3) Configurar entorno
A partir de `.env`

4) Ejecutar
npm run dev

## Acceso predeterminado
- El usuario administrador viene en `schema2.sql`:
  - Código: `ADMIN001`
  - Contraseña: `admin123`
  - Ingresar en `/login.html`

## Páginas
- `/` Vista del cliente (Iddy integrado)
- `/login.html` Ingreso de funcionarios
- `/admin.html` Panel de administrador
- `/empleado.html` Panel de empleado
- `/hub.html` HUB PQRSD (consulta por radicado)
- `/formulario.html` Radicar PQRSD

## Iddy (Asistente virtual PQRSD)

Iddy es un componente HTML/JS/CSS para asistir a clientes con consultas de PQRSD. Ya está integrado en `public/view/index.html` y `public/view/hub.html`. También existe la página autónoma `public/view/iddy.html`.

- Para incrustarlo en otra página: incluir `/js/iddy.js` y, al cargar la página, ejecutar `IDDY.mount()`.
- Alternativa: abrir `/iddy.html`.

### Endpoints/backend utilizados

Iddy consulta ÚNICAMENTE endpoints públicos del backend:

- `GET /api/pqrsd/public/consultar?radicado=XXXX` — Detalle público por radicado.
- `GET /api/pqrsd/seguimiento/:radicado` — Alias compatible.
- `GET /api/pqrsd/radicado/:radicado` — Alias compatible.
- `GET /api/tipos` — Lista de tipos de PQRSD.
- `GET /api/dependencias` — Lista de dependencias.

Adicionalmente, para listar PQRSD por documento, Iddy usa el filtro público de la ruta de listado:

- `GET /api/pqrsd?numero_identificacion=CC` — Devuelve PQRSD asociadas al titular. El componente muestra solo campos permitidos (radicado, estado, fechas y, si el usuario lo pide, nombre/correo/teléfono del registro del cliente).

IMPORTANTE: No se exponen datos de funcionarios ni otra información interna sensible en respuestas del asistente.

### Seguridad

- Todas las consultas se realizan vía endpoints del backend. No se hace conexión directa a BD desde el frontend.
- En producción, se recomienda proteger los endpoints sensibles con autenticación y filtros del lado servidor que normalicen la salida para clientes.
- Iddy limita la información retornada a:
  - Datos del cliente cuando él mismo los pide (nombre, correo, teléfono) y existan en su registro.
  - PQRSD asociadas por radicado o documento: estado, fechas, descripción y respuestas (sin datos de funcionarios).
  - Listas públicas (tipos, dependencias) y guía general del proyecto.

### Integrantes
- Laura Valentina Bautista Poveda
- Alison Borda Sánchez
- Simón Jacobo Urbina Martínez
- José Felipe Wagner Penagos
