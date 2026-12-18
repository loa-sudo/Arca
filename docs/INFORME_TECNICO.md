# Informe Técnico, Arquitectura y Seguridad del Sistema

> [!NOTE]
> Este documento describe la arquitectura real, tecnologías, modelo de datos, controles de seguridad y especificaciones técnicas del **Ecosistema de Inventario, Despachos, Presupuestos, Auditoría y Respaldos** (**Arca**, compatible con instalación Web, PWA y empaquetado Android APK vía TWA).

---

## 1. Resumen Ejecutivo

El sistema es una aplicación web progresiva (**PWA**) y multiplataforma construida bajo arquitectura **Serverless + PostgreSQL con Row-Level Security (RLS)**. Centraliza la gestión operativa de almacenes multisucursal con enfoque en:

- **Búsqueda inteligente en tiempo real** ordenada por frecuencia de salidas y tolerante a errores tipográficos (`pg_trgm` + `unaccent`).
- **Movimientos transaccionales tipo carrito** (`entradas`, `salidas`, `traslados`) con correlativo del ERP **Profit Plus** y respaldo automático **Offline-First** mediante `IndexedDB` + Service Worker.
- **Presupuestos y listas de precios inteligentes** con lectura directa del reporte PDF `LISTADO DE PRECIOS` de Profit Plus, extracción automática de **Tasa BCV**, régimen fiscal diferenciado por artículo (**IVA 16%** vs **Exento `(E)`**), conversión en **Bs.** e **IGTF 3%**.
- **Trazabilidad documental y logística**: solicitudes de traslado/ajuste con aprobación gerencial, conciliación automática contra Profit Plus 2K8 con alerta de saldos fiscales negativos, reportes gerenciales (PDF/Excel), planilla automática de conteo físico semanal, etiquetas de envío (`EvR`/`CoD`/`EnG`/`CaS`) con código de barras `Code128` y calcomanías QR para estantes con escáner móvil integrado.
- **Arquitectura White-Label**: toda la identidad visual y fiscal de la empresa (`EMPRESA`) se configura mediante variables de entorno sin modificar el código fuente.

---

## 2. Stack Tecnológico

Todas las versiones detalladas provienen del manifiesto [package.json](../package.json):

| Capa | Tecnología / Paquete | Versión | Función Principal |
| :--- | :--- | :---: | :--- |
| **Framework & Runtime** | Next.js (`next`) | `16.5.1` | App Router, Server Components, Server Actions, Turbopack, Cache Components |
| **UI React** | `react` / `react-dom` | `19.3.1` | Renderizado interactivo cliente y servidor |
| **Lenguaje** | `typescript` | `^5` | Tipado estático estricto integrado con esquema PostgreSQL |
| **Estilos & Iconos** | `tailwindcss` / `@tailwindcss/turbopack` | `4.3.3` | Diseño responsive móvil/escritorio y modo oscuro |
| **Iconografía** | `lucide-react` | `1.92.0` | Iconos vectoriales consistentes |
| **Base de Datos & Auth** | Supabase PostgreSQL + `@supabase/ssr` | `0.12.7` | Autenticación JWT, cookies SSR y sesiones |
| **Cliente Supabase** | `@supabase/supabase-js` | `2.120.1` | Consultas RPC, almacenamiento Storage y políticas RLS |
| **Lectura de PDFs** | `unpdf` | `3.1.0` | Extracción posicional de Stock y Lista de Precios PDF de Profit Plus |
| **Generación de PDFs** | `jspdf` / `jspdf-autotable` | `4.2.1` / `5.0.9` | Reportes ejecutivos, etiquetas térmicas/A4, calcomanías QR, presupuestos |
| **Excel Profesional** | `exceljs` / `xlsx` | `4.4.0` / `0.18.5` | Libros multihoja con estilos y AutoFilter; lectura/escritura `.xlsx`/`.csv` |
| **Exportación Imagen** | `html-to-image` | `1.11.13` | Captura PNG HD de presupuestos lista para WhatsApp |
| **QR y Código de Barras** | `qrcode` / `jsbarcode` / `jsqr` | `1.5.4` / `3.12.3` / `1.4.0` | Generación de QR/Code128 y lectura en vivo con cámara móvil |
| **Móvil Android (Opcional)** | `@bubblewrap/core` (TWA) | `—` | Empaquetado nativo `.apk` firmado (`v2`/`v3`) sin duplicar código |

---

## 3. Diagramas de Arquitectura y Flujos

### 3.1 Arquitectura General de Capas

```mermaid
flowchart TD
    U["Usuario (PC, iOS Safari PWA, Android APK TWA)"] -->|"HTTPS / TLS 1.3"| EDGE["Vercel Edge & Next.js Proxy"]
    EDGE -->|"Valida JWT: getClaims()"| APP["Next.js 16 App Router (Server + Client Components)"]

    subgraph MODULOS["Módulos Funcionales"]
        INV["Inventario y Búsqueda QR"]
        MOV["Movimientos / Carrito"]
        PRE["Presupuestos, IVA/IGTF y Precios PDF"]
        SOL["Solicitudes y Reportes"]
        CON["Conciliación Profit 2K8"]
        ETQ["Etiquetas Envío y Estantes QR"]
        USR["Usuarios, Roles y Sedes"]
    end

    APP --> MODULOS
    MODULOS -->|"Server Actions / RPC"| SUPA["Supabase PostgreSQL 17 + RLS"]
    SUPA -->|"Storage"| IMG["Bucket Imágenes de Artículos"]
    APP -->|"API Routes"| PDF["Parser Profit PDF (unpdf)"]
    APP -->|"Service Account JWT"| GS["Google Sheets API (Opcional)"]

    subgraph OFFLINE["Capa Offline en Dispositivo"]
        SW["Service Worker (sw.js)"]
        IDB["IndexedDB (arca_offline_v1)"]
    end

    U <-->|"Caché estática + Cola"| OFFLINE
    IDB -->|"Reconexión automática"| MOV
```

### 3.2 Modelo Relacional de Base de Datos (15 Tablas)

```mermaid
erDiagram
    perfiles ||--o{ movimientos : registra
    perfiles ||--o{ presupuestos : emite
    perfiles ||--o{ solicitudes : solicita
    perfiles ||--o{ etiquetas_envio : crea
    perfiles ||--o{ conciliaciones_profit : audita

    almacenes ||--o{ stock_almacen : contiene
    articulos ||--o{ stock_almacen : ubicado_en

    movimientos ||--|{ movimientos_detalle : detalla
    articulos ||--o{ movimientos_detalle : mueve
    clientes ||--o{ movimientos : recibe

    solicitudes ||--|{ solicitudes_detalle : incluye
    articulos ||--o{ solicitudes_detalle : ajusta_o_traslada

    presupuestos ||--|{ presupuestos_detalle : detalla
    clientes ||--o{ presupuestos : cotizado_a
    articulos ||--o{ presupuestos_detalle : cotiza

    clientes ||--o{ etiquetas_envio : destinatario
    movimientos ||--o{ etiquetas_envio : origina

    perfiles {
        uuid id PK
        text nombre
        text rol
        boolean activo
        text sede_asignada
        text[] modulos_permitidos
    }
    almacenes {
        uuid id PK
        text codigo UK
        text nombre
        text sede
        boolean activo
    }
    articulos {
        uuid id PK
        text codigo_base UK
        text descripcion
        numeric precio_ref
        boolean aplica_iva
        boolean activo
    }
    stock_almacen {
        uuid id PK
        uuid articulo_id FK
        uuid almacen_id FK
        integer cantidad
        text ubicacion
        integer stock_minimo
    }
    presupuestos {
        uuid id PK
        text numero UK
        text moneda
        numeric tasa_cambio
        numeric monto_exento
        numeric base_imponible
        numeric iva_monto
        boolean aplicar_igtf
        numeric igtf_monto
        numeric total
    }
    configuracion_fiscal {
        integer id PK
        numeric tasa_bcv
        text fecha_lista_precios
    }
```

### 3.3 Flujo de Autenticación, Aprobación y Seguridad Multi-Sede

```mermaid
sequenceDiagram
    actor U as Usuario
    participant P as Proxy Next.js (proxy.ts)
    participant A as Supabase Auth (JWT)
    participant DB as PostgreSQL + RLS

    U->>P: Solicita ruta protegida (ej. /movimientos)
    P->>A: supabase.auth.getClaims()
    alt Sin token JWT válido
        P-->>U: Redirección 307 a /login
    else JWT verificado criptográficamente
        P->>DB: Consulta perfil en public.perfiles
        alt perfil.activo = false (cuenta nueva o suspendida)
            P-->>U: Redirección a /pendiente
        else perfil.activo = true
            P->>P: Verifica rol y modulos_permitidos
            U->>DB: Ejecuta RPC registrar_movimiento_carrito()
            DB->>DB: Evalúa private.puede_operar_almacen(almacen_origen_id)
            alt Almacén pertenece a la sede autorizada
                DB-->>U: Commit atómico + actualización de stock
            else Sede no autorizada o rol consulta
                DB-->>U: Error 42501 / Excepción RLS denegada
            end
        end
    end
```

### 3.4 Flujo Offline-First y Sincronización Automática

```mermaid
flowchart LR
    ONLINE["Estado: En Línea"] -->|"Cada 10 min o al iniciar"| SYNC["Descarga Espejo RPC"]
    SYNC -->|"Guarda hasta 1000 regs"| IDB1["IndexedDB: articulos, almacenes, clientes"]
    ONLINE -->|"Pérdida de señal"| OFF["Estado: Modo Offline"]
    OFF -->|"Consulta local + QR"| IDB1
    OFF -->|"Despacho en Carrito"| COLA["IndexedDB: cola_movimientos"]
    COLA -->|"Descuenta visualmente"| OPT["Stock Optimista Local"]
    OFF -->|"Evento window online"| REC["Recupera Conectividad"]
    REC -->|"Auto-envío secuencial"| RPC["registrarMovimientoCarritoAction()"]
    RPC -->|"Éxito"| CLEAN["Limpia Cola + Refresca Espejo"]
    RPC -->|"Error negocio/stock"| FLAG["Marca pendiente para revisión manual"]
```

---

## 4. Arquitectura de Seguridad y Control de Acceso

### 4.1 Validación de Identidad y Sesiones

1. **Verificación JWT en el Servidor (`proxy.ts`)**: Todas las rutas privadas pasan por `updateSession()` en `src/lib/supabase/proxy.ts`, que valida la firma del token mediante `supabase.auth.getClaims()` (usando claves públicas del proyecto, evitando confiar únicamente en `getSession()`).
2. **Exclusiones controladas en Proxy**: Únicamente rutas estáticas/públicas indispensables quedan exentas (`/login`, `/auth/*`, `/manifest.webmanifest`, `/offline`, `/sw.js` y `/.well-known/*` para verificación Digital Asset Links de Android).
3. **Aprobación obligatoria de nuevas cuentas (`private.handle_new_user`)**:
   - El **primer usuario** registrado en una instancia vacía recibe automáticamente `rol = 'admin'` y `activo = true`.
   - Todo usuario registrado posteriormente queda en estado pendiente (`activo = false`) y es redirigido a `/pendiente` hasta que un Administrador apruebe su acceso y asigne rol, sede y menús desde `/usuarios`.

### 4.2 Modelo de Permisos (RBAC + Permisos Modulares + Multi-Sede)

| Capacidad del Sistema | `admin` | `almacenista` | `consulta` |
| :--- | :---: | :---: | :---: |
| Consultar stock, ubicaciones, fotos y movimientos | ✅ | ✅ | ✅ |
| Crear y exportar presupuestos (PNG / PDF / Excel) | ✅ | ✅ | ✅ |
| Crear/editar artículos, fotos y clientes | ✅ | ✅ | ❌ |
| Registrar entradas, salidas y traslados en Carrito | ✅ | ✅ (solo su sede) | ❌ |
| Emitir etiquetas de envío y calcomanías QR | ✅ | ✅ | ❌ |
| Crear solicitudes de traslado o ajuste | ✅ | ✅ | ❌ |
| Cargar Excel masivo, Lista de Precios PDF y Profit | ✅ | ✅ | ❌ |
| Aprobar / rechazar solicitudes (exige correlativo Profit) | ✅ | ❌ | ❌ |
| Eliminar registros o administrar almacenes | ✅ | ❌ | ❌ |
| Aprobar usuarios, asignar roles, sedes y módulos | ✅ | ❌ | ❌ |

- **Control granular por módulo (`perfiles.modulos_permitidos`)**: El Administrador puede ocultar o habilitar módulos específicos por usuario dentro del techo permitido para su rol.
- **Aislamiento de escritura Multi-Sede**: Todos los usuarios activos pueden consultar el stock de todas las sedes (`S01` / `S02`) para visibilidad intersucursal, pero las operaciones de escritura en `stock_almacen` y `movimientos` están protegidas a nivel de PostgreSQL mediante `private.puede_operar_almacen(uuid)`.

### 4.3 Seguridad en Base de Datos (PostgreSQL RLS)

- **RLS habilitado en el 100% de las tablas** (15 tablas en esquema `public`).
- **Esquema `private` aislado**: Las funciones auxiliares (`es_usuario_activo()`, `es_admin()`, `puede_operar()`, `puede_operar_almacen(uuid)`) viven en el esquema `private`, revocado para `public` y `anon`, con `set search_path = ''` para evitar ataques de inyección por `search_path`.
- **Anti-escalada en `perfiles`**: Los usuarios no administradores no pueden modificar su propio `rol`, `activo`, `sede_asignada` ni `modulos_permitidos`.
- **Integridad de negocio en servidor**: Las mutaciones críticas (ej. aprobación de solicitudes, creación de correlativos de envío, descuento de stock en carrito) se ejecutan en PostgreSQL mediante funciones atómicas transaccionales.

### 4.4 Seguridad de Aplicación Móvil y Secretos

- **APK Android (TWA) firmado**: Compilado con clave privada RSA 2048 (`v2` y `v3 APK Signature Scheme`) y verificado criptográficamente en producción mediante `/.well-known/assetlinks.json` para garantizar apertura en ventana aislada sin barra de navegador.
- **Higiene de secretos**: Las claves de servicio de Google Sheets (`GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`) nunca salen del servidor (`src/app/api/sheets/sync/route.ts`). Archivos `.env*`, `.keystore` y artefactos `.apk` están bloqueados en `.gitignore` y `.vercelignore`.

---

## 5. Documentación Técnica de Referencia

### 5.1 Mapa de Rutas (App Router — 23 rutas)

| Ruta | Tipo | Propósito |
| :--- | :---: | :--- |
| `/` | Protegida | Ubicación y búsqueda inteligente de inventario (Tabla / Catálogo + Filtros) |
| `/inventario/[id]` | Protegida | Ficha detallada de artículo, edición, foto, historial y calcomanía QR |
| `/inventario/importar` | Operativa | Importador masivo Excel/CSV, Libro Histórico y sincronización Google Sheets |
| `/movimientos` | Operativa | Carrito atómico de entradas/salidas/traslados y bitácora global |
| `/presupuestos` | Protegida | Editor de cotizaciones con IVA 16% por ítem, Base Imponible Bs., IGTF 3% y exportación |
| `/presupuestos/precios` | Operativa | Carga de PDF Profit `LISTADO DE PRECIOS` / Excel + gestión de régimen IVA 16% |
| `/clientes` | Protegida | Catálogo compartido de clientes e importación masiva |
| `/solicitudes` | Operativa | Solicitudes de traslado y ajuste/cambio con planilla PDF firmable y aprobación |
| `/reportes` | Protegida | Panel gerencial interactivo (pastel + evolución) y Conteo Físico Semanal |
| `/conciliacion` | Operativa | Cruce contra PDF/Excel Profit Plus 2K8 + detección de negativos fiscales |
| `/etiquetas` | Operativa | Generador de guías de envío (`4×6` / A4 / espejo) + calcomanías QR de estante |
| `/usuarios` | Admin | Aprobación de cuentas, roles, permisos modulares y gestor de Sedes/Almacenes |
| `/auditoria` | Admin | Bitácora de Auditoría Inalterable (solo lectura), filtros avanzados, visor Antes/Después y exportación Excel/PDF |
| `/ayuda` | Protegida (Todos) | Centro de Ayuda ABC paso a paso con vistas ilustradas, Preguntas Frecuentes, Informe Simplificado de Seguridad y Créditos/Contacto |
| `/login` | Pública | Inicio de sesión y registro de cuenta |
| `/pendiente` | Semi-pública | Sala de espera para cuentas pendientes de aprobación o suspendidas |
| `/offline` | Pública | Pantalla de respaldo offline en Service Worker |
| `/manifest.webmanifest` | Pública | Manifiesto PWA (nombre, colores, orientación, íconos 192/512) |
| `/api/conciliacion/parse-profit` | API POST | Parser servidor de reportes PDF/Excel Profit Plus 2K8 |
| `/api/presupuestos/parse-precios-pdf` | API POST | Parser servidor de PDF `LISTADO DE PRECIOS` (Tasa BCV + precios Bs./USD) |
| `/api/sheets/sync` | API POST/GET | Exportación manual / verificada hacia Google Sheets |
| `/auth/signout` | Route POST | Cierre seguro de sesión y limpieza de cookies |

### 5.2 Funciones RPC y Lógica Fiscal Clave

- **RPCs PostgreSQL**: `buscar_articulos`, `registrar_movimiento_carrito`, `registrar_movimiento_carrito_v2`, `cambiar_documento_movimiento`, `anular_movimiento_admin`, `aprobar_y_aplicar_solicitud`, `obtener_estadisticas_inventario`, `obtener_conteo_semanal`, `crear_etiqueta_envio`, `actualizar_precios_lote`, `importar_catalogo_lote`, `importar_libro_historico`, `marcar_tutorial_usuario`, `registrar_evento_respaldo`, `restaurar_respaldo_integral`.
- **Portabilidad, Respaldos Integrales y Tutorial por Rol (Fase 12)**:
  - Exportación selectiva por secciones o del sistema completo en **JSON con huella criptográfica `SHA-256`** (`ARCA_BACKUP_V1`, paginación automática de 1000 en 1000 filas) y en **Excel multi-hoja (`.xlsx`)** con hoja `Resumen_Integridad`.
  - Descarga opcional en **`.zip`** (empaquetador PKZIP puro CRC-32 sin dependencias externas en `src/lib/zip-builder.ts`) con todas las fotografías del catálogo nombradas por `codigo_base` + `manifest_fotos.json`.
  - Restauración por **Fusión Segura (`upsert`)** vía RPC transaccional `restaurar_respaldo_integral` en orden topológico de claves foráneas y bloques de 250 registros sin borrar historial ni violar `auditoria_eventos`.
  - Recordatorio discreto automático al Administrador cuando superan **7 días** sin descargar un respaldo completo (`configuracion_fiscal.ultimo_respaldo_en`).
  - Modal de **Tutorial Interactivo de Primera Vez por Rol** (`perfiles.tutorial_completado`) con botón de omisión inmediata y repetible en cualquier momento desde `/ayuda`.
- **Control Documental, Anulación Contable y Auditoría Inalterable (Fase 11)**:
  - `public.movimientos` incorpora `tipo_documento` (`factura`, `nota_entrega`, `traslado`, `ajuste`, `otro`), `estado` (`activo`, `anulado`), `documento_anterior`, `anulado_por`, `anulado_en` y `motivo_anulacion`, sin política RLS directa de `UPDATE`.
  - `cambiar_documento_movimiento` (solo Admin, `SECURITY DEFINER`, revocada para `PUBLIC`/`anon`) permite convertir `Nota de Entrega → Factura` o corregir correlativos exigiendo motivo obligatorio, sin alterar el stock y preservando la referencia anterior.
  - `anular_movimiento_admin` (solo Admin, `SECURITY DEFINER`, bloqueos `FOR UPDATE` ordenados por `articulo_id`) marca el movimiento como `anulado`, revierte atómicamente el stock en origen (y destino en traslados), alerta si existen `etiquetas_envio` vinculadas y excluye los anulados de `obtener_estadisticas_inventario`, `buscar_articulos` y `obtener_conteo_semanal`.
  - `public.auditoria_eventos` cuenta con RLS de solo lectura (`SELECT`) exclusivo para `admin`, sin políticas de mutación y con triggers `BEFORE UPDATE` y `BEFORE DELETE` (`private.bloquear_mutacion_auditoria`) que impiden físicamente cualquier alteración o borrado de registros históricos. Triggers automáticos auditan `movimientos`, `articulos` (altas, ediciones, archivado, precios/IVA), `solicitudes` y `perfiles`.
- **Cálculo Fiscal en Presupuestos (`src/modules/presupuestos/types.ts`)**:
  - Cada ítem posee bandera booleana `aplica_iva`.
  - `monto_exento`: suma neta tras descuento de ítems con `aplica_iva = false`.
  - `base_imponible`: suma neta tras descuento de ítems con `aplica_iva = true` (mostrada en moneda base y equivalente en **Bs.** según `tasa_cambio`).
  - `iva_monto`: aplicado **exclusivamente** sobre `base_imponible` (`base_imponible × iva_porcentaje / 100`).
  - `igtf_monto`: si `aplicar_igtf = true`, calcula `(monto_exento + base_imponible + iva_monto) × (igtf_porcentaje / 100)` (`3%` por defecto).

### 5.3 Personalización White-Label

Toda la marca corporativa está centralizada en `src/lib/empresa.ts` y controlada por variables de entorno definidas en `.env.example`:

- `NEXT_PUBLIC_EMPRESA_NOMBRE`: Nombre corto mostrado en barra superior, títulos y reportes.
- `NEXT_PUBLIC_EMPRESA_NOMBRE_LEGAL`: Razón social usada en encabezados legales, etiquetas y planillas.
- `NEXT_PUBLIC_EMPRESA_RIF`, `NEXT_PUBLIC_EMPRESA_TELEFONO`, `NEXT_PUBLIC_EMPRESA_DIRECCION`, `NEXT_PUBLIC_EMPRESA_WEB`, `NEXT_PUBLIC_EMPRESA_COLOR`.
- `NEXT_PUBLIC_AUTOR_NOMBRE`, `NEXT_PUBLIC_AUTOR_ROL`, `NEXT_PUBLIC_AUTOR_CONTACTO`: Personalizan la ficha de créditos y soporte dentro de `/ayuda`.
- Reemplazando `public/logo.png`, `public/icon-192.png` y `public/icon-512.png`, el sistema queda completamente rebrandeado sin tocar lógica ni base de datos.
