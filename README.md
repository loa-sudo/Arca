# Arca — Sistema en la Nube de Inventario, Despachos y Presupuestos (White-Label)

Plataforma web + PWA instalable (y empaquetable en `.apk` Android mediante TWA) construida con **Next.js 16**, **TypeScript**, **Tailwind CSS v4** y **Supabase (PostgreSQL + RLS)**.

## Módulos incluidos

1. **Ubicación y Búsqueda Inteligente**: Ordenada por frecuencia de salidas, búsqueda con `pg_trgm` y `unaccent`, catálogo visual, apodos, galería de fotos, archivado y panel de vistas/filtros.
2. **Movimientos y Despachos (Carrito Atómico)**: Entradas, salidas y traslados transaccionales con correlativos ERP, clientes compartidos y bitácora auditada.
3. **Presupuestos, Lista de Precios PDF y Régimen Fiscal**:
   - Carga masiva de precios desde el **PDF `LISTADO DE PRECIOS` de Profit Plus** (extrae automáticamente la Tasa BCV y agrupa códigos `-F`) o desde **Excel/CSV**.
   - Marcado por artículo entre **Gravado (IVA 16%)** y **Exento (E)**.
   - Desglose automático de **Exento (E)**, **Base Imponible** (en USD y Bs.), **IVA 16%** (USD y Bs.), **IGTF 3%** opcional y exportación en **PNG, PDF y Excel**.
4. **Solicitudes de Traslado y Ajuste**: Flujo de solicitud → aprobación gerencial con correlativo obligatorio y planilla PDF firmable.
5. **Reportes Gerenciales y Conteo Físico Semanal**: Gráficas interactivas, exportación ejecutiva PDF/Excel (5 hojas con AutoFilter) y planilla automática de conteo físico semanal.
6. **Conciliación ERP (Profit Plus 2K8)**: Lectura directa de PDF o Excel y alerta automática de saldos negativos fiscales.
7. **Etiquetas de Envío y Calcomanías QR de Estante**: Generador en pantalla + impresión térmica (`4×6` / espejo A4) + escáner QR móvil integrado.
8. **Multi-Sede y Seguridad RLS**: Sedes configurables (`S01` / `S02`), aprobación de usuarios nuevos, permisos por módulo, modo oscuro y modo offline con cola de sincronización (`IndexedDB` + Service Worker).
9. **Control Documental (`N/E → Factura`), Anulación Contable y Auditoría Inalterable**: Conversión documental sin alterar stock, anulación atómica con reversión de inventario y bitácora protegida contra `UPDATE`/`DELETE` a nivel de PostgreSQL (`/auditoria`).
10. **Portabilidad, Respaldos SHA-256, Centro de Ayuda ABC y Tutorial Guiado por Rol**: Exportación/fusión segura por secciones o sistema completo en `.json` (`SHA-256`) y Excel multi-hoja + `.zip` de fotografías, recordatorio automático cada 7 días, Centro de Ayuda `/ayuda` (ABC paso a paso, FAQ, informe simplificado de seguridad y créditos) y recorrido de bienvenida adaptado por rol.

---

## Instalación rápida

### 1. Clonar e instalar dependencias

```bash
npm install
```

### 2. Configurar variables de entorno

Copia `.env.example` a `.env.local` y coloca tus credenciales de Supabase y el nombre/RIF/teléfono de tu empresa:

```bash
cp .env.example .env.local
```

### 3. Crear base de datos en Supabase

Ejecuta en orden cronológico las migraciones dentro de `supabase/migrations/` desde el SQL Editor o usando Supabase CLI:

```bash
npx supabase db push
```

> El **primer usuario** que se registre en `/login` recibirá automáticamente el rol `admin` y quedará activo. Los usuarios posteriores quedan en espera (`/pendiente`) hasta que un administrador apruebe su acceso y asigne su rol en `/usuarios`.

### 4. Reemplazar el logo (opcional)

Sustituye los archivos `public/logo.png`, `public/icon-192.png` y `public/icon-512.png` por el logotipo de tu empresa.

### 5. Ejecutar en desarrollo o desplegar en Vercel

```bash
npm run dev
```

Para producción, conecta este repositorio en **Vercel**, configura las variables de entorno de `.env.example` en *Settings → Environment Variables* y despliega.

---

## Subir a tu repositorio de GitHub

```bash
git remote add origin https://github.com/TU_USUARIO/TU_REPOSITORIO.git
git push -u origin main
```
