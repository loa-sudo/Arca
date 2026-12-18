/**
 * Generador de confirmación sonora (beep tipo lector POS) mediante Web Audio API.
 * Funciona 100% offline sin archivos MP3 ni peticiones de red.
 */

let audioCtxCompartido: AudioContext | null = null;

function obtenerAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtxCompartido) {
    try {
      audioCtxCompartido = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtxCompartido;
}

export function desbloquearAudioEscaneo(): void {
  const ctx = obtenerAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
}

export function reproducirBeepEscaneo(): void {
  const ctx = obtenerAudioContext();
  if (!ctx) return;

  const emitir = () => {
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(1046.5, t0);
      osc.frequency.setValueAtTime(1396.9, t0 + 0.055);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.28, t0 + 0.012);
      gain.gain.setValueAtTime(0.26, t0 + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.125);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t0);
      osc.stop(t0 + 0.13);
    } catch {
      // Silencioso si el dispositivo bloquea salida de audio
    }
  };

  if (ctx.state === "suspended") {
    void ctx
      .resume()
      .then(emitir)
      .catch(() => undefined);
    return;
  }
  emitir();
}
