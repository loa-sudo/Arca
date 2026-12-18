import type {
  AlmacenBasico,
  ArticuloBusqueda,
  EstadoStock,
} from "@/modules/inventario/types";
import type { ClienteRow } from "@/modules/clientes/types";
import type {
  TipoDocumentoMovimiento,
  TipoMovimiento,
} from "@/modules/movimientos/types";

const DB_NAME = "arca_offline_v1";
const DB_VERSION = 1;

export interface RegistrarMovimientoPayload {
  tipo: TipoMovimiento;
  tipo_documento?: TipoDocumentoMovimiento;
  almacen_origen_id: string;
  almacen_destino_id?: string | null;
  cliente_id?: string | null;
  correlativo_profit: string;
  nota: string;
  items: { articulo_id: string; cantidad: number }[];
}

export interface MovimientoOfflinePendiente {
  idLocal: string;
  creadoEn: string;
  payload: RegistrarMovimientoPayload;
  resumen: {
    tipo: TipoMovimiento;
    almacenCodigo: string;
    clienteNombre: string;
    totalItems: number;
    totalUnidades: number;
    itemsResumen: string[];
  };
  estado: "pendiente" | "error";
  ultimoError?: string;
}

export const ESPEJO_OFFLINE_VERSION = 2;

export interface MetaOffline {
  clave: "info";
  ultimoSyncIso: string | null;
  totalArticulos: number;
  totalClientes: number;
  tasaBcv?: number;
  fechaListaPrecios?: string;
  espejoVersion?: number;
}

function soporteIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function abrirDb(): Promise<IDBDatabase | null> {
  if (!soporteIndexedDb()) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("articulos")) {
          db.createObjectStore("articulos", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("clientes")) {
          db.createObjectStore("clientes", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("almacenes")) {
          db.createObjectStore("almacenes", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("cola_movimientos")) {
          db.createObjectStore("cola_movimientos", { keyPath: "idLocal" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "clave" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function txGetAll<T>(db: IDBDatabase, store: string): Promise<T[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result ?? []) as T[]);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function txGet<T>(db: IDBDatabase, store: string, key: string): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve((req.result ?? null) as T | null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function guardarEspejoOffline(datos: {
  articulos: ArticuloBusqueda[];
  clientes: ClienteRow[];
  almacenes: AlmacenBasico[];
  tasaBcv?: number;
  fechaListaPrecios?: string;
}): Promise<void> {
  const db = await abrirDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(
        ["articulos", "clientes", "almacenes", "meta"],
        "readwrite"
      );

      const sArt = tx.objectStore("articulos");
      sArt.clear();
      for (const a of datos.articulos) sArt.put(a);

      const sCli = tx.objectStore("clientes");
      sCli.clear();
      for (const c of datos.clientes) sCli.put(c);

      const sAlm = tx.objectStore("almacenes");
      sAlm.clear();
      for (const al of datos.almacenes) sAlm.put(al);

      const meta: MetaOffline = {
        clave: "info",
        ultimoSyncIso: new Date().toISOString(),
        totalArticulos: datos.articulos.length,
        totalClientes: datos.clientes.length,
        tasaBcv: Number(datos.tasaBcv) || 0,
        fechaListaPrecios: datos.fechaListaPrecios ?? "",
        espejoVersion: ESPEJO_OFFLINE_VERSION,
      };
      tx.objectStore("meta").put(meta);

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function obtenerMetaOffline(): Promise<MetaOffline> {
  const db = await abrirDb();
  if (!db) {
    return { clave: "info", ultimoSyncIso: null, totalArticulos: 0, totalClientes: 0 };
  }
  const meta = await txGet<MetaOffline>(db, "meta", "info");
  return (
    meta ?? { clave: "info", ultimoSyncIso: null, totalArticulos: 0, totalClientes: 0 }
  );
}

export async function obtenerClientesOffline(): Promise<ClienteRow[]> {
  const db = await abrirDb();
  if (!db) return [];
  return txGetAll<ClienteRow>(db, "clientes");
}

export async function obtenerAlmacenesOffline(): Promise<AlmacenBasico[]> {
  const db = await abrirDb();
  if (!db) return [];
  return txGetAll<AlmacenBasico>(db, "almacenes");
}

function normalizar(str: string | null | undefined): string {
  return (str ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function estadoParaStock(cantidad: number, minimo: number): EstadoStock {
  if (cantidad < 0) return "negativo";
  if (cantidad === 0) return "agotado";
  if (minimo > 0 && cantidad <= minimo) return "bajo";
  return "ok";
}

function bigramas(palabra: string): string[] {
  const res: string[] = [];
  for (let i = 0; i < palabra.length - 1; i++) {
    res.push(palabra.slice(i, i + 2));
  }
  return res;
}

function similitudDicePalabra(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bgA = bigramas(a);
  const bgB = bigramas(b);
  const usados = new Array<boolean>(bgB.length).fill(false);
  let interseccion = 0;
  for (const x of bgA) {
    for (let j = 0; j < bgB.length; j++) {
      if (!usados[j] && bgB[j] === x) {
        usados[j] = true;
        interseccion++;
        break;
      }
    }
  }
  return (2 * interseccion) / (bgA.length + bgB.length);
}

function coincidePalabraDifusa(token: string, palabrasDoc: string[]): boolean {
  if (/[0-9]/.test(token) || token.length < 4) return false;
  for (const p of palabrasDoc) {
    if (p.length < 3) continue;
    if (similitudDicePalabra(token, p) >= 0.55) return true;
  }
  return false;
}

interface PuntajeBusquedaOffline {
  art: ArticuloBusqueda;
  esCodigoExacto: number;
  tokensCoincidentes: number;
  tokensNumExactos: number;
  tokensExactos: number;
  tokensBordeOCodigo: number;
}

export async function buscarArticulosOffline(params: {
  termino?: string;
  almacenId?: string;
  estado?: string;
  orden?: string;
  categoria?: string;
  rotacion?: string;
  foto?: string;
  precio?: string;
  limite?: number;
}): Promise<ArticuloBusqueda[]> {
  const db = await abrirDb();
  if (!db) return [];

  const todos = await txGetAll<ArticuloBusqueda>(db, "articulos");
  const q = normalizar(params.termino);
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const almId = params.almacenId && params.almacenId !== "todos" ? params.almacenId : null;
  const estadoFiltro = params.estado ?? "todos";
  const cat = normalizar(params.categoria);

  const recalculados = todos.map((a) => {
    if (!almId || !Array.isArray(a.almacenes)) return a;
    const match = a.almacenes.find((s) => s.almacen_id === almId);
    const cant = Number(match?.cantidad ?? 0);
    const min = Number(match?.stock_minimo ?? 0);
    return {
      ...a,
      stock_visible: cant,
      ubicacion_visible: match?.ubicacion ?? "",
      stock_minimo_visible: min,
      estado_stock: estadoParaStock(cant, min),
    };
  });

  const puntuados: PuntajeBusquedaOffline[] = [];

  for (const a of recalculados) {
    const activo = a.activo !== false;
    if (estadoFiltro === "archivados") {
      if (activo) continue;
    } else if (!activo) {
      continue;
    }

    if (estadoFiltro === "con_stock" && a.stock_visible <= 0) continue;
    if (estadoFiltro === "bajo" && a.estado_stock !== "bajo") continue;
    if (estadoFiltro === "agotado" && a.stock_visible !== 0) continue;
    if (estadoFiltro === "negativo" && a.stock_visible >= 0) continue;

    const codNorm = normalizar(a.codigo_base);
    if (cat) {
      const desc = normalizar(a.descripcion);
      const alt = normalizar(a.nombres_alternos);
      if (!codNorm.includes(cat) && !desc.includes(cat) && !alt.includes(cat)) {
        continue;
      }
    }

    const frec = Number(a.frecuencia_salidas ?? 0);
    if (params.rotacion === "con_salidas" && frec <= 0) continue;
    if (params.rotacion === "alta" && frec < 3) continue;
    if ((params.rotacion === "estancado" || params.rotacion === "sin_salidas") && frec > 0) {
      continue;
    }

    if (params.foto === "con_foto" && !a.imagen_url) continue;
    if (params.foto === "sin_foto" && !!a.imagen_url) continue;

    if (params.precio === "con_precio" && !(Number(a.precio_ref) > 0)) continue;
    if (params.precio === "sin_precio" && Number(a.precio_ref) > 0) continue;

    if (!q) {
      puntuados.push({
        art: a,
        esCodigoExacto: 0,
        tokensCoincidentes: 0,
        tokensNumExactos: 0,
        tokensExactos: 0,
        tokensBordeOCodigo: 0,
      });
      continue;
    }

    const texto = normalizar(
      `${a.codigo_base} ${a.descripcion} ${a.nombres_alternos} ${a.caracteristicas} ${a.observaciones} ${a.ubicacion_visible}`
    );
    const palabrasDoc = texto.split(/[^a-z0-9]+/).filter(Boolean);

    let tokensCoincidentes = 0;
    let tokensExactos = 0;
    let tokensNumExactos = 0;
    let tokensBordeOCodigo = 0;

    for (const tk of tokens) {
      const esExacto = texto.includes(tk);
      if (esExacto) {
        tokensCoincidentes++;
        tokensExactos++;
        if (/[0-9]/.test(tk)) tokensNumExactos++;
        if (
          codNorm === tk ||
          codNorm.startsWith(tk) ||
          codNorm.endsWith(tk) ||
          `${texto} `.includes(`${tk} `) ||
          texto.includes(`${tk})`) ||
          texto.includes(`${tk}-`) ||
          texto.includes(`${tk}/`) ||
          texto.includes(`${tk},`)
        ) {
          tokensBordeOCodigo++;
        }
      } else if (coincidePalabraDifusa(tk, palabrasDoc)) {
        tokensCoincidentes++;
      }
    }

    const coincideTodo = tokensCoincidentes === tokens.length;
    const coincideParcialRelevante =
      tokens.length >= 2 &&
      tokensCoincidentes >= tokens.length - 1 &&
      (tokensNumExactos > 0 || tokensExactos >= 1);

    if (!coincideTodo && !coincideParcialRelevante && !codNorm.includes(q)) {
      continue;
    }

    puntuados.push({
      art: a,
      esCodigoExacto: codNorm === q ? 1 : 0,
      tokensCoincidentes,
      tokensNumExactos,
      tokensExactos,
      tokensBordeOCodigo,
    });
  }

  const ord = params.orden ?? "frecuencia";
  puntuados.sort((x, y) => {
    if (q) {
      if (x.esCodigoExacto !== y.esCodigoExacto) {
        return y.esCodigoExacto - x.esCodigoExacto;
      }
      if (x.tokensCoincidentes !== y.tokensCoincidentes) {
        return y.tokensCoincidentes - x.tokensCoincidentes;
      }
      if (x.tokensNumExactos !== y.tokensNumExactos) {
        return y.tokensNumExactos - x.tokensNumExactos;
      }
      if (x.tokensExactos !== y.tokensExactos) {
        return y.tokensExactos - x.tokensExactos;
      }
      if (x.tokensBordeOCodigo !== y.tokensBordeOCodigo) {
        return y.tokensBordeOCodigo - x.tokensBordeOCodigo;
      }
    }

    const a = x.art;
    const b = y.art;
    switch (ord) {
      case "volumen":
        return Number(b.unidades_salidas ?? 0) - Number(a.unidades_salidas ?? 0);
      case "stock_desc":
        return b.stock_visible - a.stock_visible;
      case "stock_asc":
        return a.stock_visible - b.stock_visible;
      case "precio_desc":
        return Number(b.precio_ref ?? 0) - Number(a.precio_ref ?? 0);
      case "precio_asc":
        return Number(a.precio_ref ?? 0) - Number(b.precio_ref ?? 0);
      case "codigo":
        return a.codigo_base.localeCompare(b.codigo_base);
      default: {
        const diffFrec =
          Number(b.frecuencia_salidas ?? 0) - Number(a.frecuencia_salidas ?? 0);
        if (diffFrec !== 0) return diffFrec;
        const diffVol =
          Number(b.unidades_salidas ?? 0) - Number(a.unidades_salidas ?? 0);
        if (diffVol !== 0) return diffVol;
        return a.codigo_base.localeCompare(b.codigo_base);
      }
    }
  });

  return puntuados.slice(0, params.limite ?? 500).map((p) => p.art);
}

export async function buscarArticuloOfflinePorQr(params: {
  articuloId?: string;
  codigo?: string;
}): Promise<ArticuloBusqueda | null> {
  const db = await abrirDb();
  if (!db) return null;

  if (params.articuloId) {
    const porId = await txGet<ArticuloBusqueda>(db, "articulos", params.articuloId);
    if (porId) return porId;
  }

  if (params.codigo) {
    const cod = normalizar(params.codigo);
    const todos = await txGetAll<ArticuloBusqueda>(db, "articulos");
    const exacto = todos.find((a) => normalizar(a.codigo_base) === cod);
    if (exacto) return exacto;
  }

  return null;
}

export async function encolarMovimientoOffline(
  item: MovimientoOfflinePendiente
): Promise<void> {
  const db = await abrirDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction("cola_movimientos", "readwrite");
      tx.objectStore("cola_movimientos").put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listarColaMovimientosOffline(): Promise<
  MovimientoOfflinePendiente[]
> {
  const db = await abrirDb();
  if (!db) return [];
  const lista = await txGetAll<MovimientoOfflinePendiente>(db, "cola_movimientos");
  return lista.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
}

export async function eliminarMovimientoOffline(idLocal: string): Promise<void> {
  const db = await abrirDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction("cola_movimientos", "readwrite");
      tx.objectStore("cola_movimientos").delete(idLocal);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function marcarErrorMovimientoOffline(
  idLocal: string,
  errorMsg: string
): Promise<void> {
  const db = await abrirDb();
  if (!db) return;
  const existente = await txGet<MovimientoOfflinePendiente>(
    db,
    "cola_movimientos",
    idLocal
  );
  if (!existente) return;

  await encolarMovimientoOffline({
    ...existente,
    estado: "error",
    ultimoError: errorMsg,
  });
}

/**
 * Actualiza optimistamente el stock en la copia local tras guardar un movimiento en cola offline.
 */
export async function ajustarStockLocalOffline(
  payload: RegistrarMovimientoPayload
): Promise<void> {
  const db = await abrirDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction("articulos", "readwrite");
      const store = tx.objectStore("articulos");

      for (const it of payload.items) {
        const req = store.get(it.articulo_id);
        req.onsuccess = () => {
          const art = req.result as ArticuloBusqueda | undefined;
          if (!art) return;

          const deltaOrigen =
            payload.tipo === "entrada"
              ? Math.abs(it.cantidad)
              : payload.tipo === "salida" || payload.tipo === "traslado"
              ? -Math.abs(it.cantidad)
              : it.cantidad;

          const almacenesAct = (art.almacenes ?? []).map((al) => {
            if (al.almacen_id === payload.almacen_origen_id) {
              return { ...al, cantidad: al.cantidad + deltaOrigen };
            }
            if (
              payload.tipo === "traslado" &&
              payload.almacen_destino_id &&
              al.almacen_id === payload.almacen_destino_id
            ) {
              return { ...al, cantidad: al.cantidad + Math.abs(it.cantidad) };
            }
            return al;
          });

          const nuevoTotal =
            payload.tipo === "traslado"
              ? art.stock_total
              : art.stock_total + deltaOrigen;
          const nuevoVis =
            payload.tipo === "traslado"
              ? art.stock_visible
              : art.stock_visible + deltaOrigen;

          store.put({
            ...art,
            stock_total: nuevoTotal,
            stock_visible: nuevoVis,
            estado_stock: estadoParaStock(nuevoVis, art.stock_minimo_visible),
            almacenes: almacenesAct,
          });
        };
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
