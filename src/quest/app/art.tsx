import { BasicAvatar } from "./BasicAvatar";
import { tint, type Status, type Player } from "../lib/quest";
import type { ReactNode, CSSProperties } from "react";
const glyphs: Record<string, ReactNode> = {
  shop: (
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M2 1h12v2h1v2h1v4h-1v6H1V9H0V5h1V3h1zm1 2v2H2v2h2V5h1V3zm4 0v2H6v2h4V5H9V3zm4 0v2h1v2h2V5h-1V3zM3 9v4h5V9zm7 0v4h3V9z"
    />
  ),
  home: (
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M7 1h2v1h1v1h1v1h1v1h1v1h1v1h1v2h-2v6H9v-5H7v5H3V9H1V7h1V6h1V5h1V4h1V3h1V2h1zm0 3v1H6v1H5v1H4v1h1v5h1V9h4v4h1V8h1V7h-1V6h-1V5H9V4z"
    />
  ),
  folder: (
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M1 2h6v1h1v1h7v10H1zm2 2v2h10V5H7V4zm0 4v4h10V8z"
    />
  ),
  book: (
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M2 1h12v14H2v-2H1V3h1zm1 2v7h9V3zm0 9v1h9v-1zM5 5h5v1H5z"
    />
  ),
  sound: (
    <path
      fill="currentColor"
      d="M1 6h3V5h1V4h1V3h2v10H6v-1H5v-1H4v-1H1zM10 5h1v1h1v4h-1v1h-1zm2-3h1v1h1v2h1v6h-1v2h-1v1h-1v-2h1V4h-1z"
    />
  ),
  mute: (
    <path
      fill="currentColor"
      d="M1 6h3V5h1V4h1V3h2v10H6v-1H5v-1H4v-1H1zm9 0h1v1h1v1h1V7h1V6h1v2h-1v1h1v2h-1v-1h-1V9h-1v1h-1v1h-1V9h1V8h-1z"
    />
  ),
  grid: <path fill="currentColor" d="M1 1h6v6H1zm8 0h6v6H9zM1 9h6v6H1zm8 0h6v6H9z" />,
  list: (
    <path
      fill="currentColor"
      d="M1 2h3v3H1zm5 0h9v3H6zM1 7h3v3H1zm5 0h9v3H6zM1 12h3v3H1zm5 0h9v3H6z"
    />
  ),
  sparkle: (
    <>
      <path fill="#30334b" d="M7 0h2v4h2v2h2v1h3v2h-3v1h-2v2H9v4H7v-4H5v-2H3V9H0V7h3V6h2V4h2z" />
      <path fill="#ffce2e" d="M7 4h2v2h1v1h2v2h-2v1H9v2H7v-2H6V9H4V7h2V6h1z" />
      <path fill="#fff6a5" d="M7 6h2v2H7z" />
    </>
  ),
  trophy: (
    <>
      <path fill="#322d44" d="M2 1h12v2h2v5h-2v1h-2v1h-2v2h2v1h1v2H3v-2h1v-1h2v-2H4V9H2V8H0V3h2z" />
      <path
        fill="#ffac22"
        d="M3 2h10v4h-1v2h-2v1H9v4h2v1H5v-1h2V9H6V8H4V6H3zM1 4h1v2h1v1H1zm13 0h1v3h-2V6h1z"
      />
      <path fill="#ffe452" d="M3 2h10v1h-2v3h-1v2H6V7H5V6H4V3H3z" />
      <path fill="#ffffdf" d="M4 2h7v1H4zm1 2h1v2H5z" />
    </>
  ),
  flag: (
    <>
      <path fill="#202940" d="M2 0h3v1h5v1h5v8h-6V9H5v6H2z" />
      <path fill="#f34e48" d="M4 2h5v1h5v5H9V7H4z" />
      <path fill="#ffada2" d="M5 2h4v1H5z" />
      <path fill="#ffc445" d="M3 1h1v13H3z" />
    </>
  ),
  players: (
    <>
      <path
        fill="#252d46"
        d="M3 1h5v1h1v1h1V2h3v1h1v1h1v4h-1v1h-1v1h2v1h1v4H0v-4h1v-1h2V9H2V8H1V3h1V2h1z"
      />
      <path fill="#51cc93" d="M10 4h3v1h1v2h-1v1h-3zm0 6h3v1h1v1h1v2h-4v-3h-1z" />
      <path fill="#4f97ff" d="M3 3h5v1h1v3H8v1H3V7H2V4h1zm0 7h5v1h1v1h1v2H1v-2h1v-1h1z" />
      <path fill="#adcfff" d="M3 3h4v1H4v1H3zm0 8h4v1H3z" />
      <path fill="#b5f6cf" d="M10 4h2v1h-2z" />
    </>
  ),
  hero: (
    <>
      <path fill="#222944" d="M1 3h5V2h1V1h2v1h1v1h5v8h-1v1h-1v1h-2v1H9v1H7v-1H5v-1H3v-1H2v-1H1z" />
      <path fill="#447dec" d="M2 4h5V3h2v1h5v6h-1v1h-1v1h-2v1H9v1H7v-1H6v-1H4v-1H3v-1H2z" />
      <path fill="#75bcfc" d="M2 4h5V3h1v10H6v-1H4v-1H3v-1H2z" />
      <path fill="#ffef94" d="M7 4h2v2h2v1h1v1h-2v2H9V9H7v1H6V8H4V7h1V6h2z" />
    </>
  ),
};
export function Icon({ name, size = 20, cn = "" }: { name: string; size?: number; cn?: string }) {
  return (
    <svg
      className={"pixel-icon " + cn}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden
    >
      {glyphs[name]}
    </svg>
  );
}
export function Sprite({ player, small = false }: { player: Player | undefined; small?: boolean }) {
  return (
    <span
      className={"sprite " + (small ? "small" : "")}
      data-hair={player?.shortHair ? "short" : "bob"}
      aria-hidden
    >
      <BasicAvatar shortHair={player?.shortHair === true} />
    </span>
  );
}
export function Meter({
  value,
  variant = "blue",
  big = false,
}: {
  value: number;
  variant?: string;
  big?: boolean;
}) {
  return (
    <span
      className={"meter " + variant + (big ? " big" : "")}
      role="progressbar"
      aria-label="진행률"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      style={{ "--progress": value + "%" } as CSSProperties}
    >
      <i />
    </span>
  );
}

export function Badge({ status }: { status: Status }) {
  return <span className={"status " + tint(status)}>{status}</span>;
}
