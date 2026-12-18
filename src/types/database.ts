export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      almacenes: {
        Row: {
          activo: boolean
          codigo: string
          creado_en: string
          id: string
          nombre: string
          sede: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo: string
          creado_en?: string
          id?: string
          nombre: string
          sede?: string
        }
        Update: {
          activo?: boolean
          codigo?: string
          creado_en?: string
          id?: string
          nombre?: string
          sede?: string
        }
        Relationships: []
      }
      articulos: {
        Row: {
          activo: boolean
          actualizado_en: string
          aplica_iva: boolean
          caracteristicas: string
          codigo_base: string
          creado_en: string
          descripcion: string
          id: string
          imagen_url: string | null
          nombres_alternos: string
          observaciones: string
          precio_ref: number
          texto_busqueda: string
          unidad: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          actualizado_en?: string
          aplica_iva?: boolean
          caracteristicas?: string
          codigo_base: string
          creado_en?: string
          descripcion: string
          id?: string
          imagen_url?: string | null
          nombres_alternos?: string
          observaciones?: string
          precio_ref?: number
          texto_busqueda?: string
          unidad?: string
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          aplica_iva?: boolean
          caracteristicas?: string
          codigo_base?: string
          creado_en?: string
          descripcion?: string
          id?: string
          imagen_url?: string | null
          nombres_alternos?: string
          observaciones?: string
          precio_ref?: number
          texto_busqueda?: string
          unidad?: string
        }
        Relationships: []
      }
      auditoria_eventos: {
        Row: {
          accion: string
          datos_anteriores: Json | null
          datos_nuevos: Json | null
          entidad_id: string | null
          entidad_ref: string
          entidad_tipo: string
          fecha: string
          id: string
          modulo: string
          motivo: string
          resumen: string
          usuario_id: string | null
          usuario_nombre: string
          usuario_rol: string
        }
        ComputedFields: never
        Insert: {
          accion: string
          datos_anteriores?: Json | null
          datos_nuevos?: Json | null
          entidad_id?: string | null
          entidad_ref?: string
          entidad_tipo?: string
          fecha?: string
          id?: string
          modulo: string
          motivo?: string
          resumen?: string
          usuario_id?: string | null
          usuario_nombre?: string
          usuario_rol?: string
        }
        Update: {
          accion?: string
          datos_anteriores?: Json | null
          datos_nuevos?: Json | null
          entidad_id?: string | null
          entidad_ref?: string
          entidad_tipo?: string
          fecha?: string
          id?: string
          modulo?: string
          motivo?: string
          resumen?: string
          usuario_id?: string | null
          usuario_nombre?: string
          usuario_rol?: string
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_eventos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          activo: boolean
          actualizado_en: string
          ciudad: string
          creado_en: string
          direccion: string
          id: string
          nombre: string
          rif_cedula: string
          telefono: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          actualizado_en?: string
          ciudad?: string
          creado_en?: string
          direccion?: string
          id?: string
          nombre: string
          rif_cedula?: string
          telefono?: string
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          ciudad?: string
          creado_en?: string
          direccion?: string
          id?: string
          nombre?: string
          rif_cedula?: string
          telefono?: string
        }
        Relationships: []
      }
      conciliaciones_profit: {
        Row: {
          almacen_id: string | null
          archivo_nombre: string
          creado_en: string
          fecha_reporte: string
          id: string
          negativos_fiscales: NonNullable<Json>
          resumen: NonNullable<Json>
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          almacen_id?: string | null
          archivo_nombre: string
          creado_en?: string
          fecha_reporte?: string
          id?: string
          negativos_fiscales?: NonNullable<Json>
          resumen?: NonNullable<Json>
          usuario_id: string
        }
        Update: {
          almacen_id?: string | null
          archivo_nombre?: string
          creado_en?: string
          fecha_reporte?: string
          id?: string
          negativos_fiscales?: NonNullable<Json>
          resumen?: NonNullable<Json>
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conciliaciones_profit_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conciliaciones_profit_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracion_fiscal: {
        Row: {
          actualizado_en: string
          fecha_lista_precios: string
          id: number
          tasa_bcv: number
          ultimo_respaldo_en: string | null
          ultimo_respaldo_por: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          fecha_lista_precios?: string
          id?: number
          tasa_bcv?: number
          ultimo_respaldo_en?: string | null
          ultimo_respaldo_por?: string
        }
        Update: {
          actualizado_en?: string
          fecha_lista_precios?: string
          id?: number
          tasa_bcv?: number
          ultimo_respaldo_en?: string | null
          ultimo_respaldo_por?: string
        }
        Relationships: []
      }
      etiquetas_envio: {
        Row: {
          actualizado_en: string
          agencia: string
          bultos: number
          cliente_id: string | null
          correlativo: number
          creado_en: string
          dest_cedula: string
          dest_ciudad: string
          dest_direccion: string
          dest_nombre: string
          dest_telefono: string
          eliminado: boolean
          estado: string
          fecha: string
          formato: string
          fragil: boolean
          id: string
          lado_arriba: boolean
          mostrar_barcode: boolean
          mostrar_qr: boolean
          movimiento_id: string | null
          nota: string
          pedido: string
          peso: string
          qr_url: string
          rem_direccion: string
          rem_nombre: string
          rem_rif: string
          rem_telefono: string
          tipo_codigo: string
          tipo_envio: string
          tracking: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          agencia?: string
          bultos?: number
          cliente_id?: string | null
          correlativo: number
          creado_en?: string
          dest_cedula?: string
          dest_ciudad?: string
          dest_direccion?: string
          dest_nombre: string
          dest_telefono?: string
          eliminado?: boolean
          estado?: string
          fecha?: string
          formato?: string
          fragil?: boolean
          id?: string
          lado_arriba?: boolean
          mostrar_barcode?: boolean
          mostrar_qr?: boolean
          movimiento_id?: string | null
          nota?: string
          pedido?: string
          peso?: string
          qr_url?: string
          rem_direccion?: string
          rem_nombre?: string
          rem_rif?: string
          rem_telefono?: string
          tipo_codigo?: string
          tipo_envio?: string
          tracking: string
          usuario_id?: string | null
        }
        Update: {
          actualizado_en?: string
          agencia?: string
          bultos?: number
          cliente_id?: string | null
          correlativo?: number
          creado_en?: string
          dest_cedula?: string
          dest_ciudad?: string
          dest_direccion?: string
          dest_nombre?: string
          dest_telefono?: string
          eliminado?: boolean
          estado?: string
          fecha?: string
          formato?: string
          fragil?: boolean
          id?: string
          lado_arriba?: boolean
          mostrar_barcode?: boolean
          mostrar_qr?: boolean
          movimiento_id?: string | null
          nota?: string
          pedido?: string
          peso?: string
          qr_url?: string
          rem_direccion?: string
          rem_nombre?: string
          rem_rif?: string
          rem_telefono?: string
          tipo_codigo?: string
          tipo_envio?: string
          tracking?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "etiquetas_envio_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "etiquetas_envio_movimiento_id_fkey"
            columns: ["movimiento_id"]
            isOneToOne: false
            referencedRelation: "movimientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "etiquetas_envio_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      movimientos: {
        Row: {
          almacen_destino_id: string | null
          almacen_origen_id: string | null
          anulado_en: string | null
          anulado_por: string | null
          cliente_id: string | null
          correlativo_profit: string
          documento_anterior: string
          estado: string
          fecha: string
          id: string
          id_externo: string | null
          motivo_anulacion: string
          nota: string
          tipo: string
          tipo_documento: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          almacen_destino_id?: string | null
          almacen_origen_id?: string | null
          anulado_en?: string | null
          anulado_por?: string | null
          cliente_id?: string | null
          correlativo_profit?: string
          documento_anterior?: string
          estado?: string
          fecha?: string
          id?: string
          id_externo?: string | null
          motivo_anulacion?: string
          nota?: string
          tipo: string
          tipo_documento?: string
          usuario_id: string
        }
        Update: {
          almacen_destino_id?: string | null
          almacen_origen_id?: string | null
          anulado_en?: string | null
          anulado_por?: string | null
          cliente_id?: string | null
          correlativo_profit?: string
          documento_anterior?: string
          estado?: string
          fecha?: string
          id?: string
          id_externo?: string | null
          motivo_anulacion?: string
          nota?: string
          tipo?: string
          tipo_documento?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimientos_almacen_destino_id_fkey"
            columns: ["almacen_destino_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_almacen_origen_id_fkey"
            columns: ["almacen_origen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_anulado_por_fkey"
            columns: ["anulado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      movimientos_detalle: {
        Row: {
          articulo_id: string
          cantidad: number
          id: string
          id_externo: string | null
          movimiento_id: string
          stock_anterior: number
          stock_nuevo: number
        }
        ComputedFields: never
        Insert: {
          articulo_id: string
          cantidad: number
          id?: string
          id_externo?: string | null
          movimiento_id: string
          stock_anterior: number
          stock_nuevo: number
        }
        Update: {
          articulo_id?: string
          cantidad?: number
          id?: string
          id_externo?: string | null
          movimiento_id?: string
          stock_anterior?: number
          stock_nuevo?: number
        }
        Relationships: [
          {
            foreignKeyName: "movimientos_detalle_articulo_id_fkey"
            columns: ["articulo_id"]
            isOneToOne: false
            referencedRelation: "articulos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_detalle_movimiento_id_fkey"
            columns: ["movimiento_id"]
            isOneToOne: false
            referencedRelation: "movimientos"
            referencedColumns: ["id"]
          },
        ]
      }
      perfiles: {
        Row: {
          activo: boolean
          actualizado_en: string
          creado_en: string
          email: string
          id: string
          modulos_permitidos: string[] | null
          nombre: string
          rol: string
          sede_asignada: string
          tutorial_completado: boolean
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          actualizado_en?: string
          creado_en?: string
          email?: string
          id: string
          modulos_permitidos?: string[] | null
          nombre?: string
          rol?: string
          sede_asignada?: string
          tutorial_completado?: boolean
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          creado_en?: string
          email?: string
          id?: string
          modulos_permitidos?: string[] | null
          nombre?: string
          rol?: string
          sede_asignada?: string
          tutorial_completado?: boolean
        }
        Relationships: []
      }
      perfiles_remitente: {
        Row: {
          activo: boolean
          actualizado_en: string
          creado_en: string
          direccion: string
          es_default: boolean
          etiqueta: string
          id: string
          nombre: string
          qr_url: string
          rif: string
          sede: string
          telefono: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          actualizado_en?: string
          creado_en?: string
          direccion?: string
          es_default?: boolean
          etiqueta: string
          id?: string
          nombre: string
          qr_url?: string
          rif?: string
          sede?: string
          telefono?: string
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          creado_en?: string
          direccion?: string
          es_default?: boolean
          etiqueta?: string
          id?: string
          nombre?: string
          qr_url?: string
          rif?: string
          sede?: string
          telefono?: string
        }
        Relationships: []
      }
      presupuestos: {
        Row: {
          actualizado_en: string
          aplicar_igtf: boolean
          base_imponible: number
          cliente_id: string | null
          cliente_nombre: string
          cliente_rif: string
          cliente_telefono: string
          condiciones: string
          creado_en: string
          descuento_monto: number
          descuento_porcentaje: number
          id: string
          igtf_monto: number
          igtf_porcentaje: number
          iva_monto: number
          iva_porcentaje: number
          moneda: string
          monto_exento: number
          numero: string
          subtotal: number
          tasa_cambio: number
          total: number
          usuario_id: string
          validez_dias: number
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          aplicar_igtf?: boolean
          base_imponible?: number
          cliente_id?: string | null
          cliente_nombre?: string
          cliente_rif?: string
          cliente_telefono?: string
          condiciones?: string
          creado_en?: string
          descuento_monto?: number
          descuento_porcentaje?: number
          id?: string
          igtf_monto?: number
          igtf_porcentaje?: number
          iva_monto?: number
          iva_porcentaje?: number
          moneda?: string
          monto_exento?: number
          numero: string
          subtotal?: number
          tasa_cambio?: number
          total?: number
          usuario_id: string
          validez_dias?: number
        }
        Update: {
          actualizado_en?: string
          aplicar_igtf?: boolean
          base_imponible?: number
          cliente_id?: string | null
          cliente_nombre?: string
          cliente_rif?: string
          cliente_telefono?: string
          condiciones?: string
          creado_en?: string
          descuento_monto?: number
          descuento_porcentaje?: number
          id?: string
          igtf_monto?: number
          igtf_porcentaje?: number
          iva_monto?: number
          iva_porcentaje?: number
          moneda?: string
          monto_exento?: number
          numero?: string
          subtotal?: number
          tasa_cambio?: number
          total?: number
          usuario_id?: string
          validez_dias?: number
        }
        Relationships: [
          {
            foreignKeyName: "presupuestos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presupuestos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      presupuestos_detalle: {
        Row: {
          aplica_iva: boolean
          articulo_id: string | null
          cantidad: number
          codigo: string
          descripcion: string
          id: string
          orden: number
          precio_unitario: number
          presupuesto_id: string
          subtotal: number
          unidad: string
        }
        ComputedFields: never
        Insert: {
          aplica_iva?: boolean
          articulo_id?: string | null
          cantidad: number
          codigo?: string
          descripcion: string
          id?: string
          orden?: number
          precio_unitario?: number
          presupuesto_id: string
          subtotal?: number
          unidad?: string
        }
        Update: {
          aplica_iva?: boolean
          articulo_id?: string | null
          cantidad?: number
          codigo?: string
          descripcion?: string
          id?: string
          orden?: number
          precio_unitario?: number
          presupuesto_id?: string
          subtotal?: number
          unidad?: string
        }
        Relationships: [
          {
            foreignKeyName: "presupuestos_detalle_articulo_id_fkey"
            columns: ["articulo_id"]
            isOneToOne: false
            referencedRelation: "articulos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presupuestos_detalle_presupuesto_id_fkey"
            columns: ["presupuesto_id"]
            isOneToOne: false
            referencedRelation: "presupuestos"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitudes: {
        Row: {
          almacen_destino_id: string | null
          almacen_origen_id: string | null
          aprobado_por: string | null
          cliente_referencia: string
          correlativo: string
          correlativo_profit: string
          documento_origen: string
          estado: string
          fecha: string
          id: string
          motivo: string
          resuelto_en: string | null
          solicitado_por: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          almacen_destino_id?: string | null
          almacen_origen_id?: string | null
          aprobado_por?: string | null
          cliente_referencia?: string
          correlativo: string
          correlativo_profit?: string
          documento_origen?: string
          estado?: string
          fecha?: string
          id?: string
          motivo: string
          resuelto_en?: string | null
          solicitado_por: string
          tipo: string
        }
        Update: {
          almacen_destino_id?: string | null
          almacen_origen_id?: string | null
          aprobado_por?: string | null
          cliente_referencia?: string
          correlativo?: string
          correlativo_profit?: string
          documento_origen?: string
          estado?: string
          fecha?: string
          id?: string
          motivo?: string
          resuelto_en?: string | null
          solicitado_por?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "solicitudes_almacen_destino_id_fkey"
            columns: ["almacen_destino_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_almacen_origen_id_fkey"
            columns: ["almacen_origen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_aprobado_por_fkey"
            columns: ["aprobado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_solicitado_por_fkey"
            columns: ["solicitado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitudes_detalle: {
        Row: {
          articulo_id: string
          cantidad: number
          id: string
          solicitud_id: string
        }
        ComputedFields: never
        Insert: {
          articulo_id: string
          cantidad: number
          id?: string
          solicitud_id: string
        }
        Update: {
          articulo_id?: string
          cantidad?: number
          id?: string
          solicitud_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solicitudes_detalle_articulo_id_fkey"
            columns: ["articulo_id"]
            isOneToOne: false
            referencedRelation: "articulos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitudes_detalle_solicitud_id_fkey"
            columns: ["solicitud_id"]
            isOneToOne: false
            referencedRelation: "solicitudes"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_almacen: {
        Row: {
          actualizado_en: string
          almacen_id: string
          articulo_id: string
          cantidad: number
          id: string
          stock_minimo: number
          ubicacion: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          almacen_id: string
          articulo_id: string
          cantidad?: number
          id?: string
          stock_minimo?: number
          ubicacion?: string
        }
        Update: {
          actualizado_en?: string
          almacen_id?: string
          articulo_id?: string
          cantidad?: number
          id?: string
          stock_minimo?: number
          ubicacion?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_almacen_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_almacen_articulo_id_fkey"
            columns: ["articulo_id"]
            isOneToOne: false
            referencedRelation: "articulos"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      actualizar_precios_lote: {
        Args: { p_crear_faltantes?: boolean; p_items: Json }
        Returns: Json
      }
      anular_movimiento_admin: {
        Args: { p_motivo: string; p_movimiento_id: string }
        Returns: Json
      }
      aprobar_y_aplicar_solicitud: {
        Args: { p_correlativo_profit: string; p_solicitud_id: string }
        Returns: Json
      }
      buscar_articulos: {
        Args: {
          p_almacen_id?: string
          p_categoria?: string
          p_estado?: string
          p_foto?: string
          p_limite?: number
          p_orden?: string
          p_precio?: string
          p_rotacion?: string
          p_termino?: string
        }
        Returns: {
          activo: boolean
          almacenes: Json
          caracteristicas: string
          codigo_base: string
          descripcion: string
          estado_stock: string
          frecuencia_salidas: number
          id: string
          imagen_url: string
          nombres_alternos: string
          observaciones: string
          precio_ref: number
          relevancia: number
          stock_minimo_visible: number
          stock_total: number
          stock_visible: number
          ubicacion_visible: string
          unidad: string
          unidades_salidas: number
        }[]
      }
      cambiar_documento_movimiento: {
        Args: {
          p_motivo: string
          p_movimiento_id: string
          p_nuevo_correlativo: string
          p_nuevo_tipo_documento: string
        }
        Returns: Json
      }
      crear_etiqueta_envio: {
        Args: {
          p_agencia?: string
          p_bultos?: number
          p_cliente_id?: string
          p_dest_cedula?: string
          p_dest_ciudad?: string
          p_dest_direccion?: string
          p_dest_nombre?: string
          p_dest_telefono?: string
          p_fecha?: string
          p_formato?: string
          p_fragil?: boolean
          p_lado_arriba?: boolean
          p_mostrar_barcode?: boolean
          p_mostrar_qr?: boolean
          p_movimiento_id?: string
          p_nota?: string
          p_pedido?: string
          p_peso?: string
          p_qr_url?: string
          p_rem_direccion?: string
          p_rem_nombre?: string
          p_rem_rif?: string
          p_rem_telefono?: string
          p_tipo_envio?: string
        }
        Returns: {
          actualizado_en: string
          agencia: string
          bultos: number
          cliente_id: string | null
          correlativo: number
          creado_en: string
          dest_cedula: string
          dest_ciudad: string
          dest_direccion: string
          dest_nombre: string
          dest_telefono: string
          eliminado: boolean
          estado: string
          fecha: string
          formato: string
          fragil: boolean
          id: string
          lado_arriba: boolean
          mostrar_barcode: boolean
          mostrar_qr: boolean
          movimiento_id: string | null
          nota: string
          pedido: string
          peso: string
          qr_url: string
          rem_direccion: string
          rem_nombre: string
          rem_rif: string
          rem_telefono: string
          tipo_codigo: string
          tipo_envio: string
          tracking: string
          usuario_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "etiquetas_envio"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      importar_catalogo_lote: {
        Args: {
          p_actualizar_stock?: boolean
          p_almacen_id: string
          p_items: Json
        }
        Returns: Json
      }
      importar_libro_historico: {
        Args: {
          p_actualizar_stock?: boolean
          p_almacenes?: Json
          p_articulos?: Json
          p_movimientos?: Json
        }
        Returns: Json
      }
      marcar_tutorial_usuario: {
        Args: { p_completado?: boolean }
        Returns: undefined
      }
      obtener_conteo_semanal: {
        Args: {
          p_almacen_id?: string
          p_desde?: string
          p_hasta?: string
          p_incluir_negativos?: boolean
          p_sede?: string
        }
        Returns: {
          articulo_id: string
          codigo_base: string
          control_interno: number
          descripcion: string
          es_negativo: boolean
          motivo_inclusion: string
          movimientos_semana: number
          pendientes_detalle: string
          tiene_pendiente: boolean
          ubicacion: string
          unidad: string
          unidades_entradas: number
          unidades_salidas: number
        }[]
      }
      obtener_estadisticas_inventario: {
        Args: { p_almacen_id?: string; p_desde?: string; p_hasta?: string }
        Returns: Json
      }
      registrar_evento_respaldo: {
        Args: {
          p_accion: string
          p_formato: string
          p_hash_sha256?: string
          p_secciones: string[]
          p_total_registros: number
        }
        Returns: Json
      }
      registrar_movimiento_carrito: {
        Args: {
          p_almacen_destino_id?: string
          p_almacen_origen_id: string
          p_cliente_id?: string
          p_correlativo_profit?: string
          p_items?: Json
          p_nota?: string
          p_tipo: string
        }
        Returns: Json
      }
      registrar_movimiento_carrito_v2: {
        Args: {
          p_almacen_destino_id?: string
          p_almacen_origen_id: string
          p_cliente_id?: string
          p_correlativo_profit?: string
          p_items?: Json
          p_nota?: string
          p_tipo: string
          p_tipo_documento?: string
        }
        Returns: Json
      }
      restaurar_respaldo_integral: { Args: { p_payload: Json }; Returns: Json }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
