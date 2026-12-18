import type { RolUsuario } from "@/lib/permisos";

export type EscenaAyudaId =
  | "inventario"
  | "carrito"
  | "presupuesto"
  | "precios_pdf"
  | "etiquetas"
  | "solicitudes"
  | "reportes_profit"
  | "admin_blindaje";

export interface PasoTutorialRol {
  titulo: string;
  subtitulo: string;
  dialogo: string;
  escena: EscenaAyudaId;
  puntos: string[];
  rutaSugerida?: string;
  textoBotonRuta?: string;
}

export interface GuiaAbcItem {
  letra: string;
  titulo: string;
  resumen: string;
  roles: RolUsuario[];
  escena: EscenaAyudaId;
  dialogoGuia: string;
  pasos: { titulo: string; detalle: string }[];
  ruta: string;
}

export interface PreguntaFrecuenteItem {
  id: string;
  categoria:
    | "Inventario y QR"
    | "Movimientos y Offline"
    | "Presupuestos e Impuestos"
    | "Etiquetas e Impresión"
    | "Seguridad, Anulaciones y Respaldos";
  pregunta: string;
  respuesta: string;
}

export interface PilarSeguridadItem {
  titulo: string;
  nivel: string;
  descripcionSimple: string;
  ejemploPractico: string;
}

export const PASOS_TUTORIAL_POR_ROL: Record<RolUsuario, PasoTutorialRol[]> = {
  consulta: [
    {
      titulo: "Bienvenido: Tu buscador inteligente de repuestos",
      subtitulo: "Paso 1 · Inventario, fotos y ubicación exacta",
      dialogo:
        "¡Hola! Con tu perfil de Consulta / Ventas puedes encontrar cualquier artículo al instante por código, apodo, medida o ubicación en estante.",
      escena: "inventario",
      puntos: [
        "Los resultados aparecen ordenados primero por los repuestos que más se venden.",
        "Usa el botón Escanear QR con la cámara de tu teléfono para abrir una ficha al instante.",
        "Consulta las existencias separadas por cada almacén y sede sin riesgo de modificar stock.",
      ],
      rutaSugerida: "/",
      textoBotonRuta: "Ir a Inventario",
    },
    {
      titulo: "Arma presupuestos profesionales en segundos",
      subtitulo: "Paso 2 · USD / Bs., IVA 16% automático e IGTF 3%",
      dialogo:
        "En Presupuestos solo eliges el cliente, agregas artículos y el sistema separa automáticamente los productos Exentos (E) de los Gravados con IVA 16% (G).",
      escena: "presupuesto",
      puntos: [
        "Si el cliente paga en divisas, activa la casilla IGTF (3%) con un toque.",
        "Consulta la Base Imponible y el IVA automáticamente en Bolívares según la tasa BCV.",
        "Descarga la cotización como Imagen HD para WhatsApp, PDF formal o Excel.",
      ],
      rutaSugerida: "/presupuestos",
      textoBotonRuta: "Ver Presupuestos",
    },
    {
      titulo: "Carartera de clientes y reportes gerenciales",
      subtitulo: "Paso 3 · Consulta rápida y transparencia",
      dialogo:
        "Revisa tus clientes registrados y las gráficas ejecutivas del período asignado para tomar decisiones rápidas al atender mostrador o teléfono.",
      escena: "reportes_profit",
      puntos: [
        "En Clientes puedes verificar RIF, teléfonos y dirección de envío al instante.",
        "En Reportes puedes filtrar por fechas y descargar resúmenes en PDF o Excel.",
      ],
      rutaSugerida: "/clientes",
      textoBotonRuta: "Ir a Clientes",
    },
    {
      titulo: "Centro de Ayuda siempre a mano",
      subtitulo: "Paso 4 · Repite este recorrido cuando lo necesites",
      dialogo:
        "En la parte superior derecha tienes el botón Ayuda (?) con guías paso a paso ilustradas, preguntas frecuentes y detalles de seguridad.",
      escena: "inventario",
      puntos: [
        "Puedes cambiar entre Modo Claro, Oscuro o Automático desde el botón de tema.",
        "Si instalas la app en tu teléfono, también funciona como consulta rápida en almacén.",
      ],
      rutaSugerida: "/ayuda",
      textoBotonRuta: "Abrir Ayuda",
    },
  ],
  almacenista: [
    {
      titulo: "Bienvenido: Ubicación en estantes y escáner QR",
      subtitulo: "Paso 1 · Encuentra piezas rápido en tu sede",
      dialogo:
        "¡Hola! Tu rol de Almacenista te permite buscar por ubicación física, actualizar fotos/apodos de artículos y operar tu almacén con el escáner QR.",
      escena: "inventario",
      puntos: [
        "Toca el botón QR central en móvil (o superior en PC) para escanear calcomanías de estante.",
        "Los botones de filtro rápido te dejan ver stock bajo mínimo, agotados o negativos al instante.",
      ],
      rutaSugerida: "/",
      textoBotonRuta: "Ir a Inventario",
    },
    {
      titulo: "Despachos y Entradas con el Carrito (Online y Offline)",
      subtitulo: "Paso 2 · Tu día a día en almacén",
      dialogo:
        "En Movimientos agregas varios artículos como un carrito de compras, seleccionas si es Factura o Nota de Entrega con su correlativo Profit y confirmas.",
      escena: "carrito",
      puntos: [
        "El stock se actualiza al instante y registra quién hizo el movimiento y a qué cliente salió.",
        "Si se va el internet en el galpón, el movimiento se guarda seguro en tu equipo y se envía solo al volver la señal.",
      ],
      rutaSugerida: "/movimientos",
      textoBotonRuta: "Ir a Movimientos",
    },
    {
      titulo: "Etiquetas de Envío y Calcomanías QR de Estante",
      subtitulo: "Paso 3 · Listo para imprimir en térmica o A4",
      dialogo:
        "Desde un despacho recién hecho puedes generar la guía con un clic, elegir tamaño 4×6 térmico o copiar en espejo en hoja A4, y generar calcomanías con código QR para tus estantes.",
      escena: "etiquetas",
      puntos: [
        "Incluye código de barras Code128, QR de contacto y aviso de Frágil cuadrado.",
        "Imprime calcomanías de repuestos con la letra de pasillo en gran tamaño para lectura a distancia.",
      ],
      rutaSugerida: "/etiquetas",
      textoBotonRuta: "Ir a Etiquetas",
    },
    {
      titulo: "Solicitudes de Traslado y Ajustes / Conteo Semanal",
      subtitulo: "Paso 4 · Control ordenado entre almacenes",
      dialogo:
        "Cuando necesites trasladar mercancía entre almacenes o cambiar un componente por otro, crea una Solicitud con su comprobante PDF para que Gerencia la apruebe con correlativo Profit.",
      escena: "solicitudes",
      puntos: [
        "También cuentas con Conciliación Profit para detectar negativos fiscales sin -F.",
        "Descarga cada semana el Conteo Físico Semanal con los artículos movidos automáticamente listados.",
      ],
      rutaSugerida: "/solicitudes",
      textoBotonRuta: "Ir a Solicitudes",
    },
    {
      titulo: "Lista de Precios PDF Profit y Presupuestos",
      subtitulo: "Paso 5 · Cotizaciones exactas y Ayuda ABC",
      dialogo:
        "Puedes cargar el PDF de Lista de Precios de Profit para actualizar la Tasa BCV y precios al día, armar presupuestos con IVA/IGTF y consultar el botón Ayuda (?) cuando tengas dudas.",
      escena: "precios_pdf",
      puntos: [
        "Los códigos terminados en -F se agrupan automáticamente sin duplicar artículos.",
        "Cada acción queda respaldada en la bitácora para tu tranquilidad y transparencia.",
      ],
      rutaSugerida: "/ayuda",
      textoBotonRuta: "Ver Centro de Ayuda",
    },
  ],
  admin: [
    {
      titulo: "Control total de tu ecosistema de almacenes",
      subtitulo: "Paso 1 · Inventario multisucursal, búsqueda y QR",
      dialogo:
        "¡Bienvenido, Administrador! Supervisas todas las sedes y almacenes en tiempo real: stock, precios, fichas técnicas, fotos y conciliación fiscal contra Profit Plus.",
      escena: "inventario",
      puntos: [
        "Opera cualquier sede sin restricciones y edita códigos base o existencias directas desde la ficha.",
        "Visualiza las alertas automáticas de saldos fiscales negativos (sin -F) en Conciliación Profit.",
      ],
      rutaSugerida: "/",
      textoBotonRuta: "Ir a Inventario",
    },
    {
      titulo: "Movimientos, conversión N/E → Factura y Anulación Contable",
      subtitulo: "Paso 2 · Flexibilidad con candado de auditoría",
      dialogo:
        "Solo tú como Administrador puedes convertir una Nota de Entrega en Factura fiscal (sin alterar el stock) o anular un movimiento con reversión automática de inventario.",
      escena: "carrito",
      puntos: [
        "Al convertir N/E → Factura se conserva visible la referencia original (Antes: Nota de Entrega #...).",
        "Al anular no se borra el registro: queda marcado como ANULADO, revierte stock y sale de estadísticas.",
      ],
      rutaSugerida: "/movimientos",
      textoBotonRuta: "Ir a Movimientos",
    },
    {
      titulo: "Bitácora de Auditoría Inalterable y Gestión de Usuarios",
      subtitulo: "Paso 3 · Transparencia garantizada a nivel de base de datos",
      dialogo:
        "En Auditoría ves todo lo que ocurre en el sistema con comparador Antes vs. Después. Nadie —ni siquiera un Administrador— puede modificar o borrar esa bitácora.",
      escena: "admin_blindaje",
      puntos: [
        "Aprueba usuarios nuevos, asigna su sede, rol y menús visibles desde /usuarios.",
        "Exporta reportes de auditoría en PDF o Excel en segundos para gerencia o contabilidad.",
      ],
      rutaSugerida: "/auditoria",
      textoBotonRuta: "Abrir Auditoría",
    },
    {
      titulo: "Precios Profit PDF, IVA 16% / IGTF 3% y Presupuestos",
      subtitulo: "Paso 4 · Control fiscal automatizado",
      dialogo:
        "Sube el PDF de Profit Plus en Precios para actualizar la Tasa BCV y marcar qué artículos llevan IVA 16% (G) vs Exento (E), reflejando automáticamente Base Imponible en Bolívares.",
      escena: "precios_pdf",
      puntos: [
        "Activa IGTF 3% por cotización y exporta en imagen HD, PDF o Excel.",
        "Cada cambio de precio o marca de IVA queda registrado en Auditoría Inalterable.",
      ],
      rutaSugerida: "/presupuestos/precios",
      textoBotonRuta: "Ir a Precios",
    },
    {
      titulo: "Aprobación de Solicitudes, Reportes y Conteo Semanal",
      subtitulo: "Paso 5 · Cierre gerencial sin descuadres",
      dialogo:
        "Aprueba solicitudes de traslado/ajuste exigiendo correlativo Profit, analiza el Panel Gerencial interactivo y descarga la planilla automática de Conteo Físico Semanal.",
      escena: "reportes_profit",
      puntos: [
        "Gráficas interactivas por rango de fecha y Excel de 5 hojas con AutoFilter listo para analizar.",
        "Los movimientos anulados se excluyen automáticamente de los rankings y reportes.",
      ],
      rutaSugerida: "/reportes",
      textoBotonRuta: "Ir a Reportes",
    },
    {
      titulo: "Respaldos Integrales con Huella SHA-256 y Fotos ZIP",
      subtitulo: "Paso 6 · Portabilidad total y recuperación segura",
      dialogo:
        "En Importar y Respaldos puedes descargar todo el sistema o por secciones en JSON verificado (SHA-256) y Excel, además del paquete ZIP con todas las fotos del catálogo.",
      escena: "admin_blindaje",
      puntos: [
        "El sistema te avisará discretamente si pasan más de 7 días sin descargar un respaldo completo.",
        "Si necesitas restaurar o migrar, la Fusión Segura verifica integridad sin destruir historial.",
      ],
      rutaSugerida: "/inventario/importar#respaldos",
      textoBotonRuta: "Ir a Respaldos",
    },
  ],
};

export const GUIAS_ABC: GuiaAbcItem[] = [
  {
    letra: "A",
    titulo: "Ubicación Inteligente y Escáner QR",
    resumen:
      "Encuentra cualquier repuesto por código, apodo o estante, priorizando los de mayor rotación.",
    roles: ["consulta", "almacenista", "admin"],
    escena: "inventario",
    dialogoGuia:
      "¿El cliente te da solo un apodo o una medida? Escríbela tal como te la dicen: el buscador tolera errores de escritura y muestra arriba los productos que más salen.",
    pasos: [
      {
        titulo: "Escribe o filtra por sede y vistas",
        detalle:
          "Usa el buscador principal o abre el botón Vistas y Filtros para filtrar por marca, rotación, foto o artículos en alerta.",
      },
      {
        titulo: "Escanea QR de estante desde PC o móvil",
        detalle:
          "Pulsa Escanear QR: elige Modo Ficha para ver ubicación/stock/precio o Modo Carrito para ir sumando repuestos al despacho sin teclear.",
      },
      {
        titulo: "Revisa el desglose por almacén y ficha",
        detalle:
          "Toca cualquier artículo para ver su fotografía en grande, nombres alternos, existencia en cada almacén e historial reciente.",
      },
    ],
    ruta: "/",
  },
  {
    letra: "B",
    titulo: "Carrito de Movimientos y Modo Offline",
    resumen:
      "Registra salidas, entradas, traslados y ajustes de múltiples artículos en una sola operación atómica.",
    roles: ["almacenista", "admin"],
    escena: "carrito",
    dialogoGuia:
      "Funciona igual que un carrito de compras: agregas todas las piezas, verificas cómo quedará el stock después del movimiento, pones el documento Profit y confirmas.",
    pasos: [
      {
        titulo: "Elige el tipo de movimiento y los artículos",
        detalle:
          "Selecciona Salida, Entrada, Traslado o Ajuste. Busca los artículos (o escanéalos con QR) y ajusta las cantidades.",
      },
      {
        titulo: "Asigna Tipo de Documento y Correlativo Profit",
        detalle:
          "Indica si despachas con Factura, Nota de Entrega, Traslado o Ajuste, escribe el número Profit y vincula el cliente.",
      },
      {
        titulo: "Confirma aunque no haya señal (Cola Offline)",
        detalle:
          "Si no tienes internet, el despacho se guarda en tu dispositivo con respaldo local y se sincroniza automáticamente cuando vuelva la conexión.",
      },
    ],
    ruta: "/movimientos",
  },
  {
    letra: "C",
    titulo: "Presupuestos con IVA 16%, Exento (E) e IGTF 3%",
    resumen:
      "Cotizaciones profesionales en USD o Bs. con desglose fiscal exacto y exportación en imagen, PDF o Excel.",
    roles: ["consulta", "almacenista", "admin"],
    escena: "presupuesto",
    dialogoGuia:
      "Olvídate de calcular impuestos a mano: cada artículo sabe si es Exento (E) o Gravado con IVA 16% (G), y el sistema muestra la Base Imponible en USD y en Bolívares al instante.",
    pasos: [
      {
        titulo: "Agrega artículos o ítems manuales",
        detalle:
          "Al añadir un repuesto se carga su precio actual y su etiqueta fiscal (E) o (G), modificables en esa cotización si hace falta.",
      },
      {
        titulo: "Configura moneda, tasa BCV, descuento e IGTF 3%",
        detalle:
          "Si el presupuesto lleva pago en divisas, activa la casilla Aplicar IGTF (3%) y revisa el desglose Exento / Base Imponible Bs. / IVA.",
      },
      {
        titulo: "Exporta para el cliente en 1 clic",
        detalle:
          "Descarga en PNG HD (ideal para enviar por WhatsApp), PDF corporativo o Excel (.xlsx), y guarda el historial en la nube.",
      },
    ],
    ruta: "/presupuestos",
  },
  {
    letra: "D",
    titulo: "Carga de Lista de Precios Profit (PDF y Excel)",
    resumen:
      "Actualiza masivamente precios, tasa BCV y marca de IVA 16% directamente desde el reporte de Profit Plus.",
    roles: ["almacenista", "admin"],
    escena: "precios_pdf",
    dialogoGuia:
      "Sube el PDF oficial de LISTA DE PRECIOS de Profit Plus tal como sale del sistema: nosotros leemos la tasa BCV del encabezado, convertimos Bs. a USD y unimos las líneas con -F.",
    pasos: [
      {
        titulo: "Sube el PDF de Profit o tu Excel de precios",
        detalle:
          "En Presupuestos → Gestionar Precios, carga el archivo PDF o .xlsx y revisa la vista previa con tasa detectada y precios unitarios.",
      },
      {
        titulo: "Revisa códigos nuevos y marcas de IVA",
        detalle:
          "Activa o desactiva la etiqueta IVA 16% (G) en los artículos gravados o créalos automáticamente si son nuevos.",
      },
      {
        titulo: "Aplica los cambios con 1 clic",
        detalle:
          "Todos los precios y la Tasa BCV de referencia quedan actualizados para presupuestos, inventario y respaldo.",
      },
    ],
    ruta: "/presupuestos/precios",
  },
  {
    letra: "E",
    titulo: "Etiquetas de Envío y Calcomanías QR de Estante",
    resumen:
      "Imprime guías de despacho con código de barras/QR y calcomanías identificadoras para tus estantes.",
    roles: ["almacenista", "admin"],
    escena: "etiquetas",
    dialogoGuia:
      "Puedes generar una guía en 10 segundos directo desde un movimiento de salida, elegir impresión térmica 4×6 o copia doble en espejo sobre hoja A4, y pegar QR en cada estante.",
    pasos: [
      {
        titulo: "Prellena desde un despacho o cliente",
        detalle:
          "Selecciona el remitente de tu sede, tipo de envío (EvR, CoD, EnG, CaS), agencia y datos del destinatario.",
      },
      {
        titulo: "Verifica la vista previa real y elige formato",
        detalle:
          "Escoge entre 16:9, 4:3, 1:1 o Térmica 4×6, y activa Imprimir en espejo si vas a usar papel tamaño carta/A4.",
      },
      {
        titulo: "Genera calcomanías QR de estante",
        detalle:
          "En la pestaña Calcomanías de Estante selecciona los artículos y descarga tus etiquetas con código, ubicación destacada y QR escaneable.",
      },
    ],
    ruta: "/etiquetas",
  },
  {
    letra: "F",
    titulo: "Solicitudes de Traslado y Ajustes / Cambios",
    resumen:
      "Documenta movimientos entre almacenes y cambios de componentes con aprobación obligatoria y correlativo Profit.",
    roles: ["almacenista", "admin"],
    escena: "solicitudes",
    dialogoGuia:
      "Cuando una venta lleva una variante o un kit distinto al despacho original, o trasladas entre almacenes, aquí queda claro qué entra, qué sale y quién lo autoriza.",
    pasos: [
      {
        titulo: "Crea la solicitud indicando origen y destino",
        detalle:
          "Elige Traslado entre almacenes o Ajuste / Cambio de artículo (mostrando claramente qué sale y qué entra, por defecto desde el almacén principal).",
      },
      {
        titulo: "Descarga el comprobante PDF de respaldo",
        detalle:
          "Genera la planilla imprimible para control físico mientras espera autorización.",
      },
      {
        titulo: "Aprobación Gerencial (Solo Administrador)",
        detalle:
          "El Administrador aprueba ingresando el correlativo Profit obligatorio, lo que aplica el stock atómicamente y registra la traza en Auditoría.",
      },
    ],
    ruta: "/solicitudes",
  },
  {
    letra: "G",
    titulo: "Reportes, Conteo Semanal y Conciliación Profit (-F)",
    resumen:
      "Gráficas interactivas, exportación Excel multi-hoja, planilla de conteo semanal y detección de negativos fiscales.",
    roles: ["consulta", "almacenista", "admin"],
    escena: "reportes_profit",
    dialogoGuia:
      "El Panel de Control resume rotación y agotados visualmente, el Conteo Semanal te prepara la hoja de los artículos movidos en la semana y Profit 2K8 te avisa si algo está en negativo sin el -F.",
    pasos: [
      {
        titulo: "Analiza la gráfica de pastel y rankings",
        detalle:
          "Filtra por rango de fechas o almacén; los despachos anulados se excluyen automáticamente para no distorsionar ventas.",
      },
      {
        titulo: "Descarga el Conteo Físico Semanal y Reportes",
        detalle:
          "Exporta el PDF ejecutivo resumido, el libro Excel de 5 hojas con AutoFilter o la planilla de Conteo Físico Semanal.",
      },
      {
        titulo: "Cruza PDF/Excel en Conciliación Profit 2K8",
        detalle:
          "Sube el reporte de Stock por Almacén de Profit: si algún ítem fiscal (sin -F) está en negativo, aparecerá la alerta roja automática.",
      },
    ],
    ruta: "/reportes",
  },
  {
    letra: "H",
    titulo: "Administración: N/E→Factura, Anulaciones, Auditoría y Respaldos",
    resumen:
      "Herramientas exclusivas de Administrador con bitácora inalterable en PostgreSQL y portabilidad con huella SHA-256.",
    roles: ["admin"],
    escena: "admin_blindaje",
    dialogoGuia:
      "Todas las decisiones sensibles —convertir una Nota de Entrega a Factura, anular una salida o respaldar toda la empresa— dejan una huella imposible de borrar o alterar.",
    pasos: [
      {
        titulo: "Convierte Notas de Entrega a Factura o anula movimientos",
        detalle:
          "En Movimientos → Bitácora, despliega un movimiento activo para cambiar documento/correlativo sin tocar stock, o anular devolviendo el inventario.",
      },
      {
        titulo: "Consulta la Auditoría Inalterable y Usuarios",
        detalle:
          "En /auditoria revisa el comparador Antes vs. Después (exportable a Excel/PDF). En /usuarios aprueba cuentas, asigna sedes y menús.",
      },
      {
        titulo: "Descarga o restaura Respaldos Integrales",
        detalle:
          "En Importar → Respaldos exporta todo o por secciones (.json SHA-256 / Excel multi-hoja / Fotos .zip) y restaura con Fusión Segura.",
      },
    ],
    ruta: "/auditoria",
  },
];

export const PREGUNTAS_FRECUENTES: PreguntaFrecuenteItem[] = [
  {
    id: "faq-1",
    categoria: "Movimientos y Offline",
    pregunta: "¿Qué pasa si registro una salida y se va el internet en el almacén?",
    respuesta:
      "No pierdes nada. El sistema guarda el movimiento en una cola local segura dentro de tu navegador o app (IndexedDB), actualiza tu vista local para que sigas despachando y, en cuanto vuelve la señal, lo envía automáticamente a la nube (o puedes pulsar 'Sincronizar ahora').",
  },
  {
    id: "faq-2",
    categoria: "Seguridad, Anulaciones y Respaldos",
    pregunta:
      "Despaché con una Nota de Entrega y ahora el cliente pidió Factura, ¿tengo que anular y volver a cargar todo?",
    respuesta:
      "No. Un Administrador solo debe abrir Movimientos → Bitácora, desplegar ese despacho y pulsar 'Convertir a Factura / Editar Doc.'. El sistema cambia el tipo de documento y el correlativo Profit sin tocar el stock físico, conserva visible la referencia previa ('Antes: Nota de Entrega #...') y lo graba en la Auditoría Inalterable.",
  },
  {
    id: "faq-3",
    categoria: "Seguridad, Anulaciones y Respaldos",
    pregunta:
      "¿Qué sucede cuando un Administrador anula un movimiento completo?",
    respuesta:
      "El registro nunca se elimina ni se desaparece: queda marcado en rojo como ANULADO con la fecha, el nombre del Administrador y el motivo obligatorio. Al mismo tiempo, las cantidades regresan automáticamente a su almacén original, el despacho deja de contar en las estadísticas de ventas y, si tenía guías de envío vinculadas, el sistema te lo advierte antes de confirmar.",
  },
  {
    id: "faq-4",
    categoria: "Seguridad, Anulaciones y Respaldos",
    pregunta:
      "Si en una factura salieron 3 repuestos y el cliente devuelve solo 1, ¿debo anular toda la factura?",
    respuesta:
      "No conviene anular el documento completo porque descuadraría el resto de los ítems. Para devoluciones parciales de 1 solo artículo de un despacho, registra una Entrada o una Solicitud de Ajuste indicando en el motivo el número de documento original.",
  },
  {
    id: "faq-5",
    categoria: "Seguridad, Anulaciones y Respaldos",
    pregunta: "¿Alguien (incluso un Administrador) puede borrar o editar la Bitácora de Auditoría?",
    respuesta:
      "Imposible desde la aplicación y bloqueado a nivel de base de datos. La tabla de auditoría en PostgreSQL tiene permisos de solo lectura para Administradores y disparadores (triggers) internos que rechazan automáticamente cualquier intento de UPDATE o DELETE.",
  },
  {
    id: "faq-6",
    categoria: "Presupuestos e Impuestos",
    pregunta:
      "¿Por qué algunos artículos suman IVA 16% (G) y otros aparecen como Exentos (E)?",
    respuesta:
      "Cada artículo tiene su marca fiscal configurada en el catálogo (por ejemplo, ciertos rodamientos y repuestos gravados llevan la marca IVA 16%). Al armar un presupuesto, el sistema separa automáticamente lo Exento de la Base Imponible, aplica el 16% únicamente sobre la Base Imponible y la muestra tanto en USD como en Bolívares según la Tasa BCV.",
  },
  {
    id: "faq-7",
    categoria: "Presupuestos e Impuestos",
    pregunta: "¿Cómo actualizo la Tasa BCV y los precios sin editar uno por uno?",
    respuesta:
      "Ve a Presupuestos → Gestionar Precios y sube el PDF de 'LISTADO DE PRECIOS' generado por Profit Plus (o una hoja Excel). El sistema lee automáticamente la tasa BCV del documento, detecta los precios de cada código (agrupando los códigos con -F) y actualiza todo el catálogo en segundos.",
  },
  {
    id: "faq-8",
    categoria: "Etiquetas e Impresión",
    pregunta:
      "¿Por qué al imprimir etiquetas en térmica o A4 en espejo se ajusta el diseño automáticamente?",
    respuesta:
      "El módulo genera el PDF vectorial a la medida exacta seleccionada (16:9, 4:3, 1:1 o Térmica 4×6). En tamaño hoja A4 puedes activar la opción 'Imprimir en espejo' para sacar dos copias idénticas por hoja y aprovechar mejor el papel.",
  },
  {
    id: "faq-9",
    categoria: "Inventario y QR",
    pregunta: "¿Cómo funciona el buscador inteligente y cómo sé qué se vende más?",
    respuesta:
      "El buscador indexa código, descripción, nombres alternos (apodos), características y ubicación física tolerando errores ortográficos. Por defecto ordena primero los artículos con mayor frecuencia de salidas activas.",
  },
  {
    id: "faq-10",
    categoria: "Inventario y QR",
    pregunta: "¿Puedo usar una pistola lectora USB en PC o solo la cámara del celular?",
    respuesta:
      "Ambas opciones funcionan. En teléfonos y tablets abre el escáner con la cámara desde el botón QR; en computadora puedes usar la cámara o simplemente escanear con una pistola lectora USB/Bluetooth en el cuadro de lectura rápida.",
  },
  {
    id: "faq-11",
    categoria: "Seguridad, Anulaciones y Respaldos",
    pregunta:
      "¿Cuál es la diferencia entre exportar respaldo en JSON y en Excel?",
    respuesta:
      "El Paquete Integral (.json) conserva 100% la estructura exacta e incluye una huella digital SHA-256 que verifica que ningún dato fue alterado o dañado antes de restaurarlo. El Excel (.xlsx) genera un libro multi-hoja legible y filtrable ideal para auditorías humanas, reportes o edición controlada.",
  },
  {
    id: "faq-12",
    categoria: "Seguridad, Anulaciones y Respaldos",
    pregunta: "¿Los respaldos incluyen las fotografías de los artículos?",
    respuesta:
      "Los respaldos de datos guardan los enlaces de todas las fotografías. Adicionalmente, en Importar → Respaldos tienes el botón 'Descargar Fotos (.zip)' para bajar en un solo comprimido todas las imágenes reales nombradas con el código de cada repuesto.",
  },
  {
    id: "faq-13",
    categoria: "Seguridad, Anulaciones y Respaldos",
    pregunta: "¿Si restauro un respaldo de respaldo anterior pierdo mis movimientos nuevos?",
    respuesta:
      "No. La restauración utiliza Fusión Segura (Upsert): inserta lo que falte y actualiza los registros incluidos en el paquete seleccionado sin borrar movimientos ni destruir la bitácora de auditoría existente.",
  },
  {
    id: "faq-14",
    categoria: "Inventario y QR",
    pregunta: "¿Qué significa la alerta roja de 'negativos fiscales (sin -F)' en Conciliación Profit?",
    respuesta:
      "Cuando Profit Plus reporta en negativo un artículo en su código fiscal normal (el que NO termina en '-F'), el sistema despliega una alerta automática prioritaria aunque esté oculta cuando todo está en orden, para ayudarte a detectar y regularizar desfases fiscales a tiempo.",
  },
];

export const PILARES_SEGURIDAD: PilarSeguridadItem[] = [
  {
    titulo: "1 · Acceso cerrado con aprobación manual",
    nivel: "Control de Entrada",
    descripcionSimple:
      "Aunque alguien cree una cuenta nueva con su correo, no puede ver ni un solo dato hasta que un Administrador apruebe manualmente su usuario desde el panel de Usuarios y Roles.",
    ejemploPractico:
      "Cuentas pendientes o suspendidas quedan retenidas en la sala de espera sin acceso a inventario, precios ni clientes.",
  },
  {
    titulo: "2 · Permisos estrictos en base de datos (RLS por rol y sede)",
    nivel: "Separación de Funciones",
    descripcionSimple:
      "La seguridad no depende solo de ocultar botones en pantalla: PostgreSQL verifica en cada consulta qué rol tienes (Admin, Almacenista o Consulta) y en qué sede puedes escribir movimientos.",
    ejemploPractico:
      "Un usuario de Consulta nunca puede alterar stock ni precios, y un Almacenista asignado a una sede no puede despachar mercancía de la otra sede.",
  },
  {
    titulo: "3 · Operaciones atómicas que evitan descuadres",
    nivel: "Integridad de Stock",
    descripcionSimple:
      "Cada despacho del carrito y cada anulación bloquea momentáneamente los renglones exactos mientras actualiza el inventario. O se guardan todos los artículos juntos, o no se aplica ninguno a medias.",
    ejemploPractico:
      "Si dos usuarios despachan la última pieza al mismo milisegundo, el sistema ordena la operación y registra el antes/después real de cada movimiento.",
  },
  {
    titulo: "4 · Bitácora de Auditoría físicamente inalterable",
    nivel: "Transparencia Total",
    descripcionSimple:
      "Cada movimiento, cambio N/E → Factura, anulación, cambio de precio/IVA, aprobación o cambio de permisos se guarda en una tabla especial protegida contra edición o borrado en PostgreSQL.",
    ejemploPractico:
      "Ni siquiera un usuario Administrador puede modificar ni eliminar una línea de auditoría histórica.",
  },
  {
    titulo: "5 · Respaldos portables con huella digital SHA-256",
    nivel: "Continuidad y Respaldo",
    descripcionSimple:
      "Tus paquetes de respaldo JSON llevan una firma criptográfica única. Antes de restaurar, el sistema comprueba la huella para confirmar que el archivo es auténtico y no está corrupto.",
    ejemploPractico:
      "Cada 7 días el sistema recuerda discretamente al Administrador descargar una copia completa + ZIP de fotografías.",
  },
  {
    titulo: "6 · Conexión cifrada y sesiones verificadas",
    nivel: "Cifrado y Nube",
    descripcionSimple:
      "Todo el tráfico viaja cifrado por HTTPS/TLS, las contraseñas jamás se almacenan en texto plano y cada solicitud verifica un token de sesión firmado en el servidor antes de responder.",
    ejemploPractico:
      "Si cierras sesión o un Administrador suspende un equipo perdido, el acceso se revoca inmediatamente.",
  },
];
