import type { ReactNode } from "react";
import { petAssetSrc } from "../lib/v2-assets";

export function Frontispiece({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="qr-opening">
      <div className="qr-emblem" aria-hidden>
        <span>
          <img src={petAssetSrc("owl")} alt="" />
        </span>
      </div>
      <h2>{title}</h2>
      {subtitle && <p className="qr-lede">{subtitle}</p>}
      <div className="qr-rule" aria-hidden />
      <div className="qr-prose">{children}</div>
    </div>
  );
}
