# Manual de Usuario — Sistema de Inventario, Despachos y Presupuestos

Bienvenido a la guía práctica de uso del sistema. Aquí encontrarás cómo acceder desde tu computadora o teléfono, cómo operar cada módulo paso a paso y cómo resolver las dudas más frecuentes del día a día en el almacén.

---

## 1. Acceso, Registro e Interfaz

### Cómo crear tu cuenta e ingresar
1. Abre la dirección web del sistema (o abre la app instalada en tu teléfono).
2. Si ya tienes usuario, ingresa tu **Correo electrónico** y **Contraseña** en **Iniciar sesión**.
3. Si eres usuario nuevo:
   - Toca **Crear cuenta**, escribe tu nombre completo, correo y contraseña.
   - *(Seguridad)* El sistema te mostrará una pantalla de espera (**Acceso pendiente**) hasta que un **Administrador** apruebe tu cuenta y te asigne tu rol (`Almacenista` o `Consulta/Ventas`), tu sede asignada y los menús habilitados.

### Cambio de Apariencia (Modo Claro / Oscuro)
* **En computadora:** pulsa el botón **Claro / Oscuro / Auto** en la esquina superior derecha.
* **En teléfono:** toca el ícono de sol/luna arriba a la derecha o dentro de **Menú → Apariencia**.
* *(Nota: las vistas previas de impresión de etiquetas, calcomanías y presupuestos siempre se mantienen en papel blanco puro para no dañar la impresión).*

---

## 2. Instalación en Teléfonos y Computadoras

### Android (Archivo `.apk` o Chrome)
* **Con archivo `.apk`:** abre el archivo enviado por tu administrador en el teléfono, permite *«Instalar aplicaciones de esta fuente»* la primera vez e instala. Se abrirá a pantalla completa como app nativa y recibirá mejoras automáticamente.
* **Desde Google Chrome:** abre la URL HTTPS del sistema, abre el menú **`⋮`** (o pulsa el botón verde **«Instalar App»** dentro de **Menú**) y selecciona **«Instalar aplicación»**.

### iPhone / iPad (Safari)
1. Abre la URL HTTPS en **Safari**.
2. Pulsa el botón **Compartir** (cuadrado con flecha hacia arriba en la barra inferior).
3. Elige **«Agregar a pantalla de inicio»** y pulsa **Agregar**.

### Computadora Windows (Chrome o Edge)
1. Inicia sesión en la web.
2. Haz clic en el botón **«Instalar App»** arriba a la derecha (o en el ícono de computadora en la barra de direcciones).
3. Una vez abierta como ventana propia, haz clic derecho en el ícono de la barra de tareas y selecciona **Anclar a la barra de tareas**.

---

## 3. Modo Offline (Trabajo sin Internet)

El sistema guarda automáticamente una copia local de tu catálogo (artículos, ubicaciones, precios, clientes y almacenes):

* **Qué puedes hacer sin señal:**
  * Buscar repuestos por código, descripción, apodo o ubicación.
  * Escanear códigos **QR de estante** y ver la ficha rápida (ubicación, stock y precio).
  * Armar y guardar **Salidas o Entradas en el Carrito** (*se guardan en una cola local y descuentan visualmente el stock*).
* **Sincronización automática:** apenas el teléfono o PC recupere internet, verás un aviso azul en la parte superior y el sistema enviará tus movimientos guardados a la nube en orden.

---

## 4. Guía Módulo por Módulo

### 4.1 Inventario y Búsqueda Inteligente (`/`)
1. **Buscar:** escribe código, descripción, nombres alternos o ubicación en la barra superior. Los resultados aparecen **ordenados primero por los artículos que más salen**.
2. **Cambiar de Almacén o Vista:** usa el selector de almacenes (agrupados por sede) o cambia entre vista **Tabla** y vista **Catálogo (con fotos)**.
3. **Vistas y Filtros:** pulsa el botón **Vistas / Filtros** junto a *Administrar* para filtrar por marca/línea, estado de stock (`Con stock`, `Bajo`, `Agotado`, `Negativo`), rotación, foto o precio, y ordenar por frecuencia, volumen, stock o precio.
4. **Administrar artículos:** activa **Administrar** para editar rápido o **Archivar / Restaurar** artículos que ya no usas (como códigos de prueba o libres) sin perder su historial.
5. **Ver ficha completa (`/inventario/[id]`):** haz clic en cualquier artículo para ver ubicación exacta por almacén, stock por sede, imagen, historial de movimientos, botón de **Calcomanía QR** y edición completa.

### 4.2 Escáner QR y Calcomanías de Estante
* **Escanear QR:** pulsa el botón **QR** (arriba o el botón central **Escanear** en la barra inferior del celular). Apunta la cámara al código QR del estante (o sube una foto/escribe con pistola USB). Al leerlo podrás elegir **Ver ficha / Stock** o **Agregar directo al Carrito**.
* **Imprimir calcomanías para estantes:** ve a **Etiquetas → pestaña `Estantes (QR)`**, agrega uno o varios artículos, elige el tamaño (`95×26`, `75×22` o `125×34 mm`) e imprime en hoja **A4** o **térmica** (incluye letra de ubicación grande, código en rojo, descripción legible a distancia y QR).

### 4.3 Movimientos y Despachos — Carrito (`/movimientos`)
1. Elige el tipo de movimiento: **Salida / Despacho**, **Entrada** o **Traslado**.
2. Selecciona el **Almacén Origen** (si tienes una sede asignada, solo verás tus almacenes operables; si es traslado, elige también **Almacén Destino**).
3. Para salidas/despachos, selecciona el **Cliente** y escribe el **N° Correlativo de Profit**.
4. Busca los artículos (o escanéalos con el botón QR dentro del carrito), ajusta cantidades y pulsa **Registrar movimiento**.
5. Todos los movimientos actualizan el stock al instante y quedan auditados en la pestaña **Bitácora** (quién lo hizo, fecha, cliente y correlativo).

### 4.4 Presupuestos y Lista de Precios PDF Profit (`/presupuestos`)

#### A. Actualizar precios e IVA desde PDF de Profit Plus (`/presupuestos/precios`)
1. Entra a **Presupuestos → Cargar precios (PDF / Excel)**.
2. Haz clic en el recuadro superior y selecciona el archivo **`.pdf`** del reporte **`LISTADO DE PRECIOS`** generado por Profit Plus *(también admite Excel/CSV)*.
3. El sistema lee automáticamente la **Tasa BCV**, los precios en **Bs.** y **USD**, agrupa las variantes `-F` dando prioridad al código fiscal y te muestra la vista previa.
4. Pulsa **Aplicar precios + Tasa BCV** para actualizar todo el catálogo y guardar la tasa vigente.
5. En la tabla inferior puedes usar el filtro **`IVA 16%`** y hacer clic en **`IVA 16%` / `Exento (E)`** en cualquier artículo para marcar o desmarcar cuáles llevan IVA.

#### B. Armar y exportar un presupuesto (`/presupuestos`)
1. Busca los artículos en **1 · Agregar artículos** (o usa **+ Ítem manual**). Cada artículo mostrará si es **`IVA 16%`** o **`Exento (E)`** (puedes alternarlo en cada fila si hace falta).
2. En **2 · Datos del cliente y condiciones**: elige un cliente del catálogo (autocompleta RIF y teléfono), confirma la **Moneda** (`USD` o `Bs.`), el **IVA (16% solo sobre gravados / 0%)**, marca **Aplicar IGTF (3%)** si el pago es en divisas y verifica la **Tasa BCV**.
3. En pantalla y en la vista previa verás desglosado:
   * Marca visual **`[IVA 16%]`** vs **`(E)`** junto a cada producto.
   * **Exento (E)** y **Base Imponible** (en USD y su equivalente en **Bs.**).
   * **IVA 16%** calculado únicamente sobre la Base Imponible (en USD y **Bs.**).
   * **IGTF 3%** (si fue activado) y **TOTAL** con referencia en Bolívares.
4. Pulsa **Guardar** para conservarlo en el **Historial** y exporta con un clic en **Imagen (PNG)** (ideal para WhatsApp), **PDF** o **Excel**.

### 4.5 Clientes (`/clientes`)
* Consulta el directorio compartido entre presupuestos, despachos y etiquetas, crea nuevos clientes o impórtalos masivamente desde Excel.

### 4.6 Solicitudes de Traslado y Ajuste (`/solicitudes`)
1. **Crear solicitud:** elige **Traslado** (muestra ruta clara `DESDE → AL` entre almacenes) o **Ajuste / Cambio de Producto** (indica claramente qué **ENTRA** y qué **SALE** para cambios de igual valor o variaciones de kit), agrega los artículos y motivo, y guarda.
2. **Comprobante PDF:** descarga la planilla firmable lista para entregar en almacén.
3. **Aprobar / Rechazar (solo Administrador):** al aprobar una solicitud, el sistema exige obligatoriamente el **Correlativo asignado por Profit** y aplica los cambios de inventario en una sola operación segura.

### 4.7 Reportes Gerenciales y Conteo Físico Semanal (`/reportes`)
* **Pestaña Panel Gerencial:** consulta KPIs principales, la **gráfica de pastel interactiva** y evolución temporal según rango de fechas y almacén. Exporta a **PDF ejecutivo (2 páginas con gráficas)** o **Excel completo (5 hojas con AutoFilter nativo)**.
* **Pestaña Conteo Físico Semanal:** lista automáticamente todos los artículos con movimientos en el período, solicitudes pendientes o stock negativo. Permite llenar el **Conteo Físico**, compararlo contra **Control interno** y **Profit**, añadir observaciones y descargar la planilla en **PDF** o **Excel**.

### 4.8 Conciliación Profit Plus 2K8 (`/conciliacion`)
1. Selecciona el almacén y sube el reporte **PDF** (o Excel) de **Stock por Almacén** de Profit Plus.
2. El sistema compara código por código y te muestra diferencias exactas.
3. Si detecta existencias negativas en la columna fiscal (**sin `-F`**), despliega automáticamente la **alerta roja de saldos fiscales negativos** con el detalle de artículos por corregir.

### 4.9 Etiquetas de Envío (`/etiquetas`)
1. Selecciona el remitente (se preselecciona según tu sede), tipo de envío (`EvR`, `CoD`, `EnG`, `CaS`), agencia y destinatario (autocompletable desde Clientes o directo desde un Movimiento en `/movimientos`).
2. Revisa la **vista previa real** en tiempo real y elige el tamaño (`16:9`, `4:3`, `1:1` o **Térmica `4×6`**).
3. Pulsa **Guardar e Imprimir** para abrir la vista previa PDF con menú de impresión directa:
   * En tamaño hoja (**A4**) puedes activar **Imprimir en espejo / copia gemela (2× por hoja)**.
   * También puedes copiar el resumen para WhatsApp, imprimir por lotes o gestionar la **Papelera** de etiquetas anuladas.

### 4.10 Usuarios, Roles y Sedes (`/usuarios` — Solo Administrador)
* **Aprobar cuentas pendientes:** activa o suspende usuarios recién registrados.
* **Roles y Sedes:** asigna `Administrador`, `Almacenista` o `Consulta / Ventas` y define si el almacenista opera solo en **Sede 1**, **Sede 2** o **Ambas sedes**.
* **Menús permitidos:** activa o desactiva módulos específicos para cada usuario.
* **Sedes y Almacenes:** crea nuevos almacenes o actívalos/desactívalos sin tocar base de datos.

### 4.11 Control Documental (`N/E → Factura`), Anulación Contable y Auditoría Inalterable (`/movimientos` y `/auditoria` — Solo Administrador)
* **Tipo de Documento al despachar:** en el paso 3 del Carrito selecciona si el respaldo es **Factura**, **Nota de Entrega**, **Traslado**, **Ajuste** u **Otro** junto al correlativo Profit.
* **Convertir Nota de Entrega a Factura (o corregir correlativo):** en la pestaña **Bitácora** de `/movimientos`, despliega el movimiento activo y pulsa **Convertir a Factura / Editar Doc.** Ingresa el nuevo tipo/correlativo y el motivo obligatorio. El stock **no** cambia y queda visible la referencia anterior (`Antes: Nota de Entrega #...`).
* **Anular un movimiento sin borrar historial:** despliega el movimiento activo y pulsa **Anular movimiento**. Verás el resumen exacto del stock a revertir y, si existe una guía de envío asociada, recibirás una advertencia destacada. Al confirmar con motivo obligatorio, el registro queda marcado como **ANULADO**, el stock vuelve automáticamente a su almacén y el movimiento deja de sumarse en las estadísticas de ventas. *(Para devoluciones parciales de 1 solo artículo de un pedido, registra una Entrada/Ajuste normal).*
* **Bitácora de Auditoría Inalterable (`/auditoria`):** accesible solo para Administradores desde el botón **Auditoría** en la cabecera. Registra automáticamente cada movimiento, conversión documental, anulación, cambio de precio/IVA, edición/archivado de artículos, aprobación de solicitudes y cambios de roles/usuarios. Ningún usuario —ni siquiera un Administrador— puede editar o borrar estos registros. Incluye filtros avanzados, comparador visual **Estado Anterior vs. Estado Nuevo** y exportación a **Excel** y **PDF**.

### 4.12 Respaldos Integrales, Fotos ZIP y Centro de Ayuda ABC (`/inventario/importar` y `/ayuda`)
* **Respaldos Integrales (Solo Administrador):** en `/inventario/importar` → sección **Portabilidad y Respaldos Integrales**, exporta todo el sistema o secciones puntuales en **Paquete JSON con huella SHA-256** (garantía criptográfica de integridad) o **Libro Excel Multi-Hoja (`.xlsx`)**, además del botón **Descargar Fotos (`.zip`)** para bajar las imágenes del catálogo nombradas por código. El sistema avisa discretamente si pasan más de **7 días** sin respaldo completo.
* **Restauración por Fusión Segura:** carga un respaldo `.json` o `.xlsx` para integrar datos faltantes o actualizar registros sin borrar historial ni alterar la Auditoría Inalterable.
* **Tutorial Inicial según tu Rol:** la primera vez que un usuario inicia sesión se abre automáticamente una guía amigable adaptada a su rol (**Consulta**, **Almacenista** o **Administrador**) con opción de **Saltar tutorial**.
* **Centro de Ayuda (`/ayuda`):** disponible para todos los usuarios en el botón **Ayuda** de la barra superior. Incluye **Tutorial ABC Paso a Paso** con vistas ilustradas, **Preguntas y Respuestas Frecuentes**, **Informe Simplificado de Seguridad** y **Créditos y Contacto**.

### 4.13 Modo Offline Integral, Sonido de Escáner y Cambio de Contraseña por Correo (`/actualizar-clave`)
* **Modo Offline 100% Operativo al Abrir:** al abrir la aplicación con internet se precarga automáticamente el catálogo completo de artículos (con stock por almacén, precios e IVA), clientes, almacenes, tasa BCV y las vistas de **Búsqueda (`/`)**, **Carrito (`/movimientos`)** y **Presupuestos (`/presupuestos`)**, quedando operativas aunque se corte la conexión.
* **Confirmación Sonora en Carrito:** al escanear un código QR en modo **Agregar al Carrito**, el sistema emite un *beep* instantáneo (sin requerir internet) para confirmar la lectura sin mirar la pantalla.
* **Impresión de Etiquetas por Sede Completa:** en `/etiquetas` → **Estantes (QR)** puedes filtrar por **Sede** (`Todas`, `S01`, `S02`) y pulsar **Agregar todos** para imprimir el lote completo de la sucursal sin topes artificiales.
* **Cambio y Recuperación de Contraseña por Correo:** desde `Iniciar sesión` (*¿Olvidaste o deseas cambiar tu clave?*) o desde el botón **Clave** en la barra superior / menú móvil, solicita un enlace de verificación a tu correo electrónico para establecer una nueva contraseña de forma segura.
