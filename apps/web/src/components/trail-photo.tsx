import Image from "next/image";
import type { ReactNode } from "react";
import { Mountain } from "lucide-react";
import { trailPhotoUrl, type TrailPhotoSource } from "@/lib/trail-photos";

/** A trail's photo filling its frame, or a canopy gradient, with optional overlays on top. */
export function TrailPhoto({
  trail,
  alt,
  sizes,
  priority,
  scrim,
  className = "",
  children,
}: {
  trail: TrailPhotoSource;
  alt: string;
  /** The image's rendered width, for the right download size. */
  sizes: string;
  priority?: boolean;
  /** Darken the bottom so white text on the photo stays readable. */
  scrim?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const src = trailPhotoUrl(trail);
  return (
    <div className={`relative overflow-hidden bg-primary ${className}`}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary-hover via-primary to-[#012d1d]">
          <Mountain className="size-12 text-primary-soft/60" aria-hidden />
        </div>
      )}
      {scrim && (
        <div
          className="absolute inset-0 bg-gradient-to-b from-transparent via-[#012d1d]/15 to-[#01140c]/85"
          aria-hidden
        />
      )}
      {children}
    </div>
  );
}
