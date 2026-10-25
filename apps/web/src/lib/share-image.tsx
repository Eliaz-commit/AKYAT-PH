import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { colors } from "@akyatph/ui-tokens";
import { trailPhotoUrl, type TrailPhotoSource } from "@/lib/trail-photos";

// The picture Facebook, Messenger, and other apps show when someone shares a link.

export const SHARE_SIZE = { width: 1200, height: 630 };

// Plus Jakarta Sans, the headline font, from assets/fonts (SIL OFL, see OFL.txt there).
// next/og's built-in font has no bold. Read once per server, not per image.
const fonts = Promise.all(
  (["600SemiBold", "800ExtraBold"] as const).map(async (name) => ({
    name: "Plus Jakarta Sans",
    data: await readFile(join(process.cwd(), "assets/fonts", `PlusJakartaSans_${name}.ttf`)),
    weight: (name === "600SemiBold" ? 600 : 800) as 600 | 800,
    style: "normal" as const,
  })),
);

/**
 * A trail's photo for the share image: a data URL for photos bundled in public/, the
 * storage URL for uploaded ones, or null to show plain canopy green.
 */
export async function sharePhoto(trail: TrailPhotoSource): Promise<string | null> {
  const src = trailPhotoUrl(trail);
  if (!src?.startsWith("/")) return src;
  try {
    const file = await readFile(join(process.cwd(), "public", src));
    return `data:image/jpeg;base64,${file.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Photo behind a dark fade, the AkyatPH mark at the top, and the title and facts below. */
export async function shareImage({
  photo,
  eyebrow,
  title,
  facts,
}: {
  photo: string | null;
  eyebrow: string;
  title: string;
  facts: string[];
}) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: colors.primary,
        color: "white",
        fontFamily: "Plus Jakarta Sans",
      }}
    >
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- next/og renders plain <img>.
        <img
          src={photo}
          alt=""
          width={SHARE_SIZE.width}
          height={SHARE_SIZE.height}
          style={{ position: "absolute", inset: 0, objectFit: "cover" }}
        />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          backgroundImage:
            "linear-gradient(180deg, rgba(1,20,12,0.35) 0%, rgba(1,45,29,0.25) 40%, rgba(1,20,12,0.9) 100%)",
        }}
      />
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          padding: "56px 64px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 56,
              height: 56,
              borderRadius: 14,
              backgroundColor: colors.primary,
              border: "2px solid rgba(255,255,255,0.25)",
            }}
          >
            <svg
              width="30"
              height="30"
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
            </svg>
          </div>
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.5 }}>AkyatPH</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              fontSize: 24,
              fontWeight: 800,
              letterSpacing: 3,
              textTransform: "uppercase",
              color: colors.primarySoft,
            }}
          >
            {eyebrow}
          </div>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5 }}>
            {title}
          </div>
          {facts.length > 0 && (
            <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
              {facts.map((f) => (
                <div
                  key={f}
                  style={{
                    display: "flex",
                    fontSize: 26,
                    fontWeight: 600,
                    padding: "8px 20px",
                    borderRadius: 999,
                    backgroundColor: "rgba(255,255,255,0.16)",
                    border: "1px solid rgba(255,255,255,0.28)",
                  }}
                >
                  {f}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    { ...SHARE_SIZE, fonts: await fonts },
  );
}
