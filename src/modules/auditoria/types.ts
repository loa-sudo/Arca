export interface EventoAuditoriaRow {
  id: string;
  fecha: string;
  usuario_id: string | null;
  usuario_nombre: string;
  usuario_rol: string;
  modulo: string;
  accion: string;
  entidad_tipo: string;
  entidad_id: string | null;
  entidad_ref: string;
  resumen: string;
  motivo: string;
  datos_anteriores: Record<string, unknown> | null;
  datos_nuevos: Record<string, unknown> | null;
}

export const ETIQUETAS_MODULO: Record<string, string> = {
  movimientos: "Movimientos",
  inventario: "Inventario",
  presupuestos: "Precios / IVA",
  solicitudes: "Solicitudes",
  usuarios: "Usuarios y Roles",
  clientes: "Clientes",
  etiquetas: "Etiquetas",
  sistema: "Sistema",
};

export const ETIQUETAS_ACCION: Record<string, string> = {
  crear_movimiento: "Nuevo movimiento",
  cambiar_documento: "Cambio doc. / Facturación",
  anular_movimiento: "Anulación contable",
  crear_articulo: "Alta de artículo",
  editar_articulo: "Edición de artículo",
  archivar_articulo: "Archivado de artículo",
  reactivar_articulo: "Reactivación de artículo",
  cambiar_precio_iva: "Cambio precio / IVA",
  aprobar_solicitud: "Aprobación de solicitud",
  rechazar_solicitud: "Rechazo de solicitud",
  aprobar_usuario: "Aprobación de cuenta",
  suspender_usuario: "Suspensión de usuario",
  cambiar_rol_usuario: "Cambio de rol",
  editar_permisos_usuario: "Permisos / Sede",
};

export function etiquetaModulo(mod: string): string {
  return ETIQUETAS_MODULO[mod] ?? mod;
}

export function etiquetaAccion(acc: string): string {
  return ETIQUETAS_ACCION[acc] ?? acc.replace(/_/g, " ");
}
