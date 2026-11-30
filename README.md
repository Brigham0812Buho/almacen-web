# almacen-web — Frontend del servicio de Almacén (mini-ERP)

Interfaz web de [`almacen-api`](../almacen-api) (FastAPI, puerto 8001): dashboard,
almacenes, categorías, productos con stock por almacén, movimientos y kárdex.

**Stack:** Vite 8 + React 19 + TypeScript 7 · Material UI 9 (`@mui/material`,
`@mui/icons-material`, `@mui/x-charts`) · React Router 8 · Dexie 4 (IndexedDB) ·
Vitest 5 · oxlint.

## Puesta en marcha

Requisitos: Node 20+ y almacen-api levantado.

```powershell
npm install
copy .env.example .env.local      # opcional: VITE_API_URL y TTL de catálogos
npm run dev                       # http://localhost:5173
```

En el `.env` de **almacen-api** permite el origen del frontend:

```
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Usuarios demo (los de facturación, tabla `dbo.Users`): `admin/admin123` (ADMIN,
edita) y `vendedor/vendedor123` (VENDEDOR, solo consulta).

### Variables (`.env.local`)

| variable | por defecto | uso |
|---|---|---|
| `VITE_API_MODE` | `api` | `api` (almacen-api real) o `mock` (sin backend) |
| `VITE_API_URL` | `http://127.0.0.1:8001` | URL de almacen-api |
| `VITE_CATALOG_TTL_MINUTES` | `10` | vigencia de los catálogos en IndexedDB |

### Scripts

| comando | qué hace |
|---|---|
| `npm run dev` | servidor de desarrollo (puerto 5173 fijo) |
| `npm run build` | `tsc -b` + build de producción en `dist/` |
| `npm run lint` | oxlint |
| `npm test` | Vitest (cliente HTTP, caché IndexedDB, backend mock, validaciones) |
| `npm run preview` | sirve `dist/` |

## Qué incluye

- **Login** con `POST /auth/login`. El token (JWT, el mismo de facturación) se
  guarda en `localStorage` con su vencimiento. Cualquier **401** del backend, o
  el vencimiento del token, cierra la sesión y vuelve al login con un aviso.
- **Roles:** ADMIN ve los botones de crear/editar y registrar movimientos;
  VENDEDOR solo consulta (el backend igual responde 403 si se intentara).
- **Dashboard:** KPIs de `/reportes/resumen`, top de productos por valor y valor
  por categoría (`/reportes/valorizado` + catálogos), entradas vs. salidas de los
  últimos 14 días y movimientos recientes (`/movimientos`), y productos bajo el
  mínimo (`/productos/bajo-minimo`).
- **Pantallas:** almacenes (crear, editar, activar/desactivar), categorías
  (crear; el backend no tiene edición), productos (crear/editar con impuestos,
  stock total y por almacén en vivo), movimientos (filtros del backend + registro
  de entrada, salida, ajuste, conteo y transferencia) y kárdex por producto.
  Tablas con búsqueda (sin tildes), orden por columna y paginación.
- **Errores legibles:** `{"detail":{"code","message"}}` se muestra con un título
  en español según el código (`INSUFFICIENT_STOCK` → “Stock insuficiente”…) y el
  mensaje del backend; los 422 de FastAPI se traducen campo por campo. Los
  formularios validan antes de enviar con las mismas reglas que `app/schemas.py`.
- **Diseño:** menú lateral (permanente en escritorio, desplegable en móvil),
  tema claro/oscuro/sistema (botón en la barra y menú de la cuenta).

## Dos modos: API real o demo sin backend

En el login hay un selector **API real / Demo sin backend** (también en el menú
de la cuenta, y por defecto con `VITE_API_MODE`).

- **API real:** llama a almacen-api en `VITE_API_URL`.
- **Demo sin backend (mock):** `src/mock/` implementa los mismos endpoints de
  almacen-api en el navegador, con sus reglas (stock nunca negativo, costo
  promedio ponderado, transferencias, conteo que devuelve `null` si coincide,
  roles ADMIN/VENDEDOR, token con vencimiento) y sus errores
  (`{"detail":{"code","message"}}` y 422 por campo). Se conecta como
  `fetchImpl` del cliente HTTP, así que el resto de la app no sabe que es un
  mock. Trae los mismos datos de demo que la base AlmacenDemo (3 almacenes,
  15 productos, ~170 movimientos en 14 días, 3 bajo el mínimo). Los cambios se
  guardan en `localStorage`; “Restablecer datos de demo” en el menú de la cuenta
  vuelve a la semilla. Usuarios: `admin/admin123` y `vendedor/vendedor123`.
- Cada modo usa su propia base IndexedDB de catálogos, y al cambiar de modo se
  cierra la sesión.
- El mock se carga en un chunk aparte solo en modo demo.

## Caché de catálogos (IndexedDB)

`src/cache/` guarda **almacenes, categorías y productos** (solo datos maestros,
sin stock) en la base IndexedDB `almacen-web` con Dexie:

- Cada catálogo lleva su fecha de descarga en la tabla `meta`; mientras no
  venza el TTL se lee de IndexedDB sin pedirlo al servidor.
- Se **invalida** al crear o editar (la pantalla llama a `invalidate(...)`), al
  vencer el **TTL** (por `.env` o cambiable en la app: menú de la cuenta →
  “Catálogos en caché…”), y con el botón **Actualizar catálogos** (icono ⟳ de la
  barra superior o el mismo diálogo).
- Peticiones simultáneas del mismo catálogo comparten una descarga. Si el
  servidor no responde (red o 5xx) y hay copia, se usa la copia vencida; un 4xx
  nunca se tapa con datos viejos. Al cerrar sesión se borra todo.
- La pantalla de productos detecta si el servidor tiene productos que la caché
  no (creados desde otra sesión) y la refresca.
- **Stock, movimientos, kárdex y reportes siempre se piden en vivo.**

## Estructura

```
src/
  api/        http.ts (cliente fetch + ApiError), almacen.ts (endpoints), types.ts
  auth/       sesión en localStorage, AuthProvider (login, logout, 401)
  cache/      db.ts (Dexie), catalogCache.ts (TTL, invalidación), hooks useCatalog
  mock/       mockServer.ts (almacen-api simulado) y seed.ts (datos de demo)
  components/ Layout, DataTable, ErrorAlert, selects, diálogo de catálogos
  pages/      Login, Dashboard, Productos, Movimientos (+ diálogo), Kárdex, Almacenes, Categorías
  utils/      formato (moneda PEN, fechas UTC) y validaciones
```

## Demo local con SQL Server LocalDB

Para probar sin el SQL Server real se usó la base `AlmacenDemo` en
`(localdb)\MSSQLLocalDB` (scripts `db/01..07` de facturacion-api y
`db/01_almacen.sql` de almacen-api con `InvoicesDB` → `AlmacenDemo`), y en el
`.env` de almacen-api:

```
DATABASE_URL=mssql+pyodbc:///?odbc_connect=DRIVER%3D%7BODBC+Driver+17+for+SQL+Server%7D%3BSERVER%3D%28localdb%29%5CMSSQLLocalDB%3BDATABASE%3DAlmacenDemo%3BTrusted_Connection%3Dyes
```

`.claude/launch.json` trae las dos configuraciones (`almacen-api` en 8001 y
`almacen-web` en 5173) para el panel de vista previa de Claude Code.

## Pendiente / conocido

- Probado contra SQL Server LocalDB. Hizo falta corregir en almacen-api el
  filtro `Producto.activo.is_(True)` (generaba `Activo IS 1`, inválido en SQL
  Server) por `== True`; sin ese arreglo `/reportes/resumen` y
  `/productos/bajo-minimo` devuelven 500 y, como el 500 sale sin cabeceras CORS,
  el navegador lo muestra como fallo de red.
- El backend no tiene paginación del lado del servidor: las tablas paginan en el
  cliente (`/movimientos` admite `limite` hasta 1000).
