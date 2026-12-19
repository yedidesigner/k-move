import { useEffect, useState } from "react";

type FallbackKind =
  | "bookshelf"
  | "bed"
  | "desk"
  | "desk-premium"
  | "mug"
  | "plant"
  | "nightstand"
  | "cushion"
  | "sofa"
  | "desktop"
  | "notebook"
  | "lamp-off"
  | "lamp-on"
  | "avatar-bob"
  | "avatar-short"
  | "book"
  | "generic";

function inferKind(src: string, hint?: string): FallbackKind {
  const key = (hint || src).toLowerCase();
  if (key.includes("bookshelf") || key.includes("shelf")) return "bookshelf";
  if (key.includes("bed")) return "bed";
  if (key.includes("desk-premium") || key.includes("premium_desk")) return "desk-premium";
  if (key.includes("desktop")) return "desktop";
  if (key.includes("desk")) return "desk";
  if (key.includes("mug")) return "mug";
  if (key.includes("plant")) return "plant";
  if (key.includes("nightstand")) return "nightstand";
  if (key.includes("cushion")) return "cushion";
  if (key.includes("sofa")) return "sofa";
  if (key.includes("note")) return "notebook";
  if (key.includes("lamp-on") || key.includes("lamp:on")) return "lamp-on";
  if (key.includes("lamp")) return "lamp-off";
  if (key.includes("avatar-short")) return "avatar-short";
  if (key.includes("avatar")) return "avatar-bob";
  if (key.includes("book")) return "book";
  return "generic";
}

/**
 * Flat-illustrated v2 SVG fallback matching ART_DIRECTION_V2.md (#4A3528 outline, warm wood/cream/pastel).
 * Automatically bypassed the instant a real PNG exists at the declarative public/quest/v2/ path.
 */
function V2FallbackSvg({ kind, label }: { kind: FallbackKind; label: string }) {
  const stroke = "#4A3528";
  switch (kind) {
    case "bookshelf":
      return (
        <svg viewBox="0 0 120 120" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="60" cy="108" rx="42" ry="8" fill="#4A3528" opacity="0.14" />
          <rect x="20" y="14" width="80" height="92" rx="8" fill="#D6A87C" stroke={stroke} strokeWidth="3.5" />
          <rect x="27" y="21" width="66" height="78" rx="4" fill="#9E6F49" stroke={stroke} strokeWidth="2.5" />
          {[36, 52, 68, 84].map((y) => (
            <line key={y} x1="27" y1={y} x2="93" y2={y} stroke={stroke} strokeWidth="3" />
          ))}
          <rect x="32" y="24" width="10" height="11" rx="2" fill="#F2A69A" stroke={stroke} strokeWidth="1.8" />
          <rect x="44" y="24" width="10" height="11" rx="2" fill="#A6C9F4" stroke={stroke} strokeWidth="1.8" />
          <rect x="56" y="24" width="11" height="11" rx="2" fill="#F5D782" stroke={stroke} strokeWidth="1.8" />
          <rect x="33" y="40" width="12" height="11" rx="2" fill="#9DD8C4" stroke={stroke} strokeWidth="1.8" />
          <rect x="48" y="40" width="11" height="11" rx="2" fill="#C9B8ED" stroke={stroke} strokeWidth="1.8" />
          <rect x="64" y="56" width="12" height="11" rx="2" fill="#F2A69A" stroke={stroke} strokeWidth="1.8" />
          <rect x="78" y="56" width="10" height="11" rx="2" fill="#F5D782" stroke={stroke} strokeWidth="1.8" />
          <rect x="34" y="72" width="14" height="11" rx="2" fill="#A6C9F4" stroke={stroke} strokeWidth="1.8" />
        </svg>
      );
    case "bed":
      return (
        <svg viewBox="0 0 120 120" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="60" cy="102" rx="48" ry="10" fill="#4A3528" opacity="0.14" />
          <polygon points="16,58 60,34 104,58 60,82" fill="#D6A87C" stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <polygon points="16,58 60,82 60,96 16,72" fill="#9E6F49" stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <polygon points="60,82 104,58 104,72 60,96" fill="#B8875E" stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <polygon points="22,55 60,35 98,55 60,75" fill="#FFFDF9" stroke={stroke} strokeWidth="2.8" strokeLinejoin="round" />
          <polygon points="36,62 60,49 94,66 66,80" fill="#A6C9F4" stroke={stroke} strokeWidth="2.8" strokeLinejoin="round" />
          <ellipse cx="44" cy="48" rx="13" ry="7" fill="#F5D782" stroke={stroke} strokeWidth="2.5" />
        </svg>
      );
    case "desk":
    case "desk-premium": {
      const top = kind === "desk-premium" ? "#9E6F49" : "#D6A87C";
      const side = kind === "desk-premium" ? "#7C5232" : "#B8875E";
      return (
        <svg viewBox="0 0 120 120" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="60" cy="100" rx="44" ry="9" fill="#4A3528" opacity="0.14" />
          <line x1="26" y1="62" x2="26" y2="94" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
          <line x1="94" y1="62" x2="94" y2="94" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
          <line x1="60" y1="76" x2="60" y2="100" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
          <polygon points="16,52 60,30 104,52 60,74" fill={top} stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <polygon points="16,52 60,74 60,83 16,61" fill={side} stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <polygon points="60,74 104,52 104,61 60,83" fill={top} stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <circle cx="62" cy="88" r="11" fill="#FBF7F0" stroke={stroke} strokeWidth="3" />
        </svg>
      );
    }
    case "mug":
      return (
        <svg viewBox="0 0 100 100" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="48" cy="82" rx="22" ry="6" fill="#4A3528" opacity="0.15" />
          <path d="M68 44 h8 a10 10 0 0 1 0 20 h-8" fill="none" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
          <rect x="26" y="34" width="42" height="44" rx="10" fill="#FFFDF9" stroke={stroke} strokeWidth="3.5" />
          <ellipse cx="47" cy="36" rx="20" ry="7" fill="#9E6F49" stroke={stroke} strokeWidth="3" />
          <path d="M38 24 c0-5 5-5 5-10 M52 24 c0-5 5-5 5-10" fill="none" stroke="#D6A87C" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "plant":
      return (
        <svg viewBox="0 0 100 100" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="50" cy="88" rx="24" ry="6" fill="#4A3528" opacity="0.14" />
          <path d="M32 58 L68 58 L62 86 L38 86 Z" fill="#D6A87C" stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <rect x="28" y="52" width="44" height="10" rx="4" fill="#E6BE95" stroke={stroke} strokeWidth="3.2" />
          <path d="M50 52 C32 46 24 28 38 18 C46 26 50 36 50 52 Z" fill="#9DD8C4" stroke={stroke} strokeWidth="3" />
          <path d="M50 52 C68 46 76 28 62 18 C54 26 50 36 50 52 Z" fill="#7BC4AB" stroke={stroke} strokeWidth="3" />
          <path d="M50 52 C44 34 45 16 50 10 C56 16 56 34 50 52 Z" fill="#9DD8C4" stroke={stroke} strokeWidth="3" />
        </svg>
      );
    case "nightstand":
      return (
        <svg viewBox="0 0 100 100" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="50" cy="88" rx="28" ry="6" fill="#4A3528" opacity="0.14" />
          <rect x="22" y="28" width="56" height="54" rx="8" fill="#D6A87C" stroke={stroke} strokeWidth="3.5" />
          <rect x="28" y="38" width="44" height="16" rx="4" fill="#E6BE95" stroke={stroke} strokeWidth="2.5" />
          <rect x="28" y="58" width="44" height="16" rx="4" fill="#E6BE95" stroke={stroke} strokeWidth="2.5" />
          <circle cx="50" cy="46" r="3" fill={stroke} />
          <circle cx="50" cy="66" r="3" fill={stroke} />
        </svg>
      );
    case "cushion":
      return (
        <svg viewBox="0 0 100 100" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="50" cy="76" rx="34" ry="12" fill="#4A3528" opacity="0.14" />
          <ellipse cx="50" cy="62" rx="34" ry="20" fill="#F2A69A" stroke={stroke} strokeWidth="3.5" />
          <ellipse cx="50" cy="58" rx="22" ry="12" fill="#FBF7F0" stroke={stroke} strokeWidth="2.5" />
        </svg>
      );
    case "sofa":
      return (
        <svg viewBox="0 0 120 100" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="60" cy="86" rx="46" ry="8" fill="#4A3528" opacity="0.14" />
          <rect x="18" y="26" width="84" height="36" rx="12" fill="#A6C9F4" stroke={stroke} strokeWidth="3.5" />
          <rect x="12" y="42" width="18" height="36" rx="8" fill="#8BB5EB" stroke={stroke} strokeWidth="3.5" />
          <rect x="90" y="42" width="18" height="36" rx="8" fill="#8BB5EB" stroke={stroke} strokeWidth="3.5" />
          <rect x="26" y="48" width="68" height="30" rx="8" fill="#C4DCF8" stroke={stroke} strokeWidth="3.2" />
          <line x1="60" y1="48" x2="60" y2="78" stroke={stroke} strokeWidth="2.4" />
        </svg>
      );
    case "desktop":
      return (
        <svg viewBox="0 0 100 100" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="50" cy="86" rx="24" ry="5" fill="#4A3528" opacity="0.14" />
          <rect x="16" y="20" width="68" height="46" rx="8" fill="#FFFDF9" stroke={stroke} strokeWidth="3.5" />
          <rect x="22" y="26" width="56" height="34" rx="4" fill="#A6C9F4" stroke={stroke} strokeWidth="2.5" />
          <path d="M42 66 L58 66 L62 82 L38 82 Z" fill="#D8C7B4" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <rect x="30" y="80" width="40" height="6" rx="3" fill="#FFFDF9" stroke={stroke} strokeWidth="2.8" />
        </svg>
      );
    case "notebook":
      return (
        <svg viewBox="0 0 100 100" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="50" cy="82" rx="28" ry="6" fill="#4A3528" opacity="0.14" />
          <rect x="24" y="24" width="52" height="56" rx="6" fill="#F5D782" stroke={stroke} strokeWidth="3.5" />
          <line x1="34" y1="24" x2="34" y2="80" stroke={stroke} strokeWidth="3" />
          <line x1="42" y1="40" x2="66" y2="40" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
          <line x1="42" y1="52" x2="62" y2="52" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case "lamp-on":
    case "lamp-off": {
      const lit = kind === "lamp-on";
      return (
        <svg viewBox="0 0 100 100" className="v2-asset-svg" role="img" aria-label={label}>
          {lit && <circle cx="50" cy="40" r="34" fill="#F5D782" opacity="0.32" />}
          <ellipse cx="50" cy="86" rx="20" ry="6" fill="#4A3528" opacity="0.15" />
          <rect x="34" y="78" width="32" height="8" rx="4" fill="#9E6F49" stroke={stroke} strokeWidth="3" />
          <line x1="50" y1="48" x2="50" y2="78" stroke={stroke} strokeWidth="4.5" />
          <path d="M28 50 L36 24 L64 24 L72 50 Z" fill={lit ? "#F5D782" : "#EDE6DA"} stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
        </svg>
      );
    }
    case "avatar-bob":
    case "avatar-short": {
      const isShort = kind === "avatar-short";
      return (
        <svg viewBox="0 0 100 120" className="v2-asset-svg" role="img" aria-label={label}>
          <ellipse cx="50" cy="108" rx="22" ry="6" fill="#4A3528" opacity="0.15" />
          {!isShort && <path d="M26 42 C24 62 28 74 34 74 L66 74 C72 74 76 62 74 42 Z" fill="#5A3D2E" stroke={stroke} strokeWidth="3" />}
          <rect x="34" y="72" width="32" height="28" rx="10" fill="#A6C9F4" stroke={stroke} strokeWidth="3.2" />
          <circle cx="50" cy="46" r="22" fill="#FBE5D2" stroke={stroke} strokeWidth="3.2" />
          <path
            d={isShort ? "M28 42 C30 20 70 20 72 42 C64 34 36 34 28 42 Z" : "M26 46 C28 18 72 18 74 46 C64 36 36 36 26 46 Z"}
            fill="#5A3D2E"
            stroke={stroke}
            strokeWidth="3"
          />
          <circle cx="42" cy="48" r="2.6" fill={stroke} />
          <circle cx="58" cy="48" r="2.6" fill={stroke} />
          <path d="M46 56 Q50 60 54 56" fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    }
    default:
      return (
        <svg viewBox="0 0 100 100" className="v2-asset-svg" role="img" aria-label={label}>
          <rect x="18" y="18" width="64" height="64" rx="14" fill="#FBF7F0" stroke={stroke} strokeWidth="3" />
          <circle cx="50" cy="50" r="14" fill="#F5D782" stroke={stroke} strokeWidth="3" />
        </svg>
      );
  }
}

/**
 * Declarative v2 asset renderer.
 * Always tries loading the real PNG at `src` (public/quest/v2/...); if not yet delivered,
 * renders a matching v2.0 flat-illustrated SVG fallback seamlessly.
 */
export function V2AssetImage({
  src,
  alt,
  fallbackHint,
  className = "",
}: {
  src: string | null;
  alt: string;
  fallbackHint?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return <V2FallbackSvg kind={inferKind(src ?? "", fallbackHint)} label={alt} />;
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className || "v2-asset-img"}
      onError={() => setFailed(true)}
    />
  );
}
