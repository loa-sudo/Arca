"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setMode: (m: ThemeMode) => void;
  cycleMode: () => void;
}

const STORAGE_KEY = "stockpro_theme";
const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolverTema(mode: ThemeMode): ResolvedTheme {
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "light";
}

function aplicarClaseDom(resolved: ResolvedTheme) {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  if (resolved === "dark") {
    html.classList.add("dark");
    html.style.colorScheme = "dark";
  } else {
    html.classList.remove("dark");
    html.style.colorScheme = "light";
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("light");

  const setMode = useCallback((nuevo: ThemeMode) => {
    setModeState(nuevo);
    const res = resolverTema(nuevo);
    setResolvedTheme(res);
    aplicarClaseDom(res);
    try {
      window.localStorage.setItem(STORAGE_KEY, nuevo);
    } catch {
      // ignore storage errors
    }
  }, []);

  const cycleMode = useCallback(() => {
    const orden: ThemeMode[] = ["light", "dark", "system"];
    const next = orden[(orden.indexOf(mode) + 1) % orden.length];
    setMode(next);
  }, [mode, setMode]);

  useEffect(() => {
    const init = () => {
      let guardado: ThemeMode = "system";
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw === "light" || raw === "dark" || raw === "system") {
          guardado = raw;
        }
      } catch {
        // ignore
      }
      setModeState(guardado);
      const res = resolverTema(guardado);
      setResolvedTheme(res);
      aplicarClaseDom(res);
    };

    const t = setTimeout(init, 0);

    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onChange = () => {
      let current: ThemeMode = "system";
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw === "light" || raw === "dark" || raw === "system") current = raw;
      } catch {
        // ignore
      }
      if (current === "system") {
        const res = resolverTema("system");
        setResolvedTheme(res);
        aplicarClaseDom(res);
      }
    };

    mq?.addEventListener?.("change", onChange);
    return () => {
      clearTimeout(t);
      mq?.removeEventListener?.("change", onChange);
    };
  }, []);

  return (
    <ThemeContext.Provider value={{ mode, resolvedTheme, setMode, cycleMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

const FALLBACK_THEME: ThemeContextValue = {
  mode: "system",
  resolvedTheme: "light",
  setMode: () => {},
  cycleMode: () => {},
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext) ?? FALLBACK_THEME;
}
