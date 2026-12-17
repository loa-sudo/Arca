export interface ClienteRow {
  id: string;
  rif_cedula: string;
  nombre: string;
  telefono: string;
  ciudad: string;
  direccion: string;
  activo: boolean;
  creado_en: string;
}

export interface ClienteInput {
  rif_cedula: string;
  nombre: string;
  telefono: string;
  ciudad: string;
  direccion: string;
}
