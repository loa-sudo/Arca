"use client";

import { useState } from "react";
import { Package } from "lucide-react";

interface ArticuloImagenProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  iconClassName?: string;
  emptyLabel?: string;
}

export function ArticuloImagen({
  src,
  alt,
  className = "w-full h-full object-cover",
  iconClassName = "w-5 h-5 text-zinc-400",
  emptyLabel,
}: ArticuloImagenProps) {
  const [falloUrl, setFalloUrl] = useState<string | null>(null);

  const valida = Boolean(src && src.trim() && falloUrl !== src);

  if (!valida) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400 gap-1">
        <Package className={iconClassName} />
        {emptyLabel && <span className="text-xs">{emptyLabel}</span>}
      </div>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src!}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFalloUrl(src ?? null)}
      className={className}
    />
  );
}
