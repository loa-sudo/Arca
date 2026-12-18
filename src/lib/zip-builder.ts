/**
 * Empaquetador ZIP puro en TypeScript (sin dependencias externas).
 * Usa método STORE (0) con cálculo estándar CRC-32 compatible con Windows, macOS, Android y Linux.
 */

const CRC32_TABLA = (() => {
  const tabla = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tabla[i] = c >>> 0;
  }
  return tabla;
})();

function calcularCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLA[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ArchivoZipEntrada {
  nombre: string;
  datos: Uint8Array;
}

export function construirZipBlob(archivos: ArchivoZipEntrada[]): Blob {
  const encoder = new TextEncoder();
  const ahora = new Date();
  const dosFecha =
    ((Math.max(1980, ahora.getFullYear()) - 1980) << 9) |
    ((ahora.getMonth() + 1) << 5) |
    ahora.getDate();
  const dosHora =
    (ahora.getHours() << 11) |
    (ahora.getMinutes() << 5) |
    Math.floor(ahora.getSeconds() / 2);

  const locales: Uint8Array[] = [];
  const centrales: Uint8Array[] = [];
  let offset = 0;

  for (const item of archivos) {
    const nombreBytes = encoder.encode(item.nombre);
    const data = item.datos;
    const crc = calcularCrc32(data);

    // Local file header (30 bytes + nombre)
    const localHeader = new Uint8Array(30 + nombreBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression: STORE
    lv.setUint16(10, dosHora, true);
    lv.setUint16(12, dosFecha, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nombreBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nombreBytes, 30);

    // Central directory header (46 bytes + nombre)
    const centralHeader = new Uint8Array(46 + nombreBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosHora, true);
    cv.setUint16(14, dosFecha, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nombreBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nombreBytes, 46);

    locales.push(localHeader, data);
    centrales.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  let tamanoCentral = 0;
  for (const c of centrales) tamanoCentral += c.length;

  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, archivos.length, true);
  ev.setUint16(10, archivos.length, true);
  ev.setUint32(12, tamanoCentral, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const partes: ArrayBuffer[] = [...locales, ...centrales, endRecord].map((u) => {
    const copia = new ArrayBuffer(u.byteLength);
    new Uint8Array(copia).set(u);
    return copia;
  });

  return new Blob(partes, { type: "application/zip" });
}
