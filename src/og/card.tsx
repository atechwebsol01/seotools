import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// Share cards (1200x630) for links pasted into chats and social apps.
// They are rendered at build time, so the font files are only read then.

export const OG_SIZE = { width: 1200, height: 630 };

const dir = join(process.cwd(), "src/og");
const font = (file: string) => readFile(join(dir, "fonts", file));

export async function ogCard({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  const [grotesk, inter, interBold, mark] = await Promise.all([
    font("space-grotesk-700.woff"),
    font("inter-400.woff"),
    font("inter-600.woff"),
    readFile(join(process.cwd(), "src/app/icon.svg")),
  ]);
  const markUri = `data:image/svg+xml;base64,${mark.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#05060f",
          backgroundImage:
            "radial-gradient(circle at 88% 8%, rgba(124,92,255,0.38), transparent 42%), radial-gradient(circle at 4% 104%, rgba(34,211,238,0.24), transparent 40%)",
          color: "#eef0ff",
          fontFamily: "Inter",
        }}
      >
        <div style={{ height: 10, width: "100%", backgroundImage: "linear-gradient(90deg, #22d3ee, #3d47ff, #7c5cff)" }} />
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "56px 72px 60px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={markUri} width={68} height={68} alt="" />
            <div style={{ fontFamily: "Space Grotesk", fontSize: 36, fontWeight: 700, letterSpacing: -0.5 }}>ATECH SEO Tools</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
            <div style={{ fontSize: 26, fontWeight: 600, color: "#22d3ee", letterSpacing: 3, textTransform: "uppercase" }}>{eyebrow}</div>
            <div
              style={{
                fontFamily: "Space Grotesk",
                fontSize: title.length > 30 ? 66 : 78,
                fontWeight: 700,
                lineHeight: 1.04,
                letterSpacing: -1.5,
                marginTop: 18,
                maxWidth: 1040,
              }}
            >
              {title}
            </div>
            <div style={{ fontSize: 32, color: "#c3c8e6", marginTop: 22, maxWidth: 1000, lineHeight: 1.3 }}>{sub}</div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 26, color: "#9aa3c7" }}>
            <div style={{ fontWeight: 600 }}>seotools.atechwebsolutions.com</div>
            <div style={{ display: "flex", gap: 14 }}>
              {["Free", "No sign-up", "No ads"].map((t) => (
                <div
                  key={t}
                  style={{ padding: "8px 18px", borderRadius: 999, border: "1.5px solid rgba(110,125,255,0.45)", color: "#eef0ff", fontSize: 24 }}
                >
                  {t}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Space Grotesk", data: grotesk, weight: 700, style: "normal" },
        { name: "Inter", data: inter, weight: 400, style: "normal" },
        { name: "Inter", data: interBold, weight: 600, style: "normal" },
      ],
    },
  );
}
