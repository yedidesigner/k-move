import type { ReactNode } from "react";

function Pair({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <g transform="translate(40 0) scale(-1 1)">{children}</g>
    </>
  );
}

function Eyes({
  iris,
  light,
  brow,
  wing = false,
}: {
  iris: string;
  light: string;
  brow: string;
  wing?: boolean;
}) {
  return (
    <Pair>
      <path
        fill={brow}
        d={wing ? "M4 11V9h3V8h6v1h2v2h-3v-1H8v1z" : "M4 11V8h6v1h4v1h2v2h-4v-1H9v-1H6v1z"}
      />
      <path fill="#351c26" d="M3 18h1v-2h2v-2h8v1h2v2h1v10h-1v2H6v-1H4v-2H3z" />
      {wing && <path fill="#281320" d="M1 14h2v1h4v3H3v-1H1zM4 12h2v2h2v2H5v-2H4z" />}
      <path fill="#e5c9be" d="M5 19h1v-1h4v10H6v-2H5z" />
      <path fill="#fffaf1" d="M5 21h1v-1h4v7H6v-1H5z" />
      <path fill={iris} d="M9 18h6v2h1v7h-1v1H9z" />
      <path fill="#291221" d="M10 17h4v1h1v6h-5z" />
      <path fill={light} d="M10 26h2v1h2v-2h2v2h-1v1h-5z" />
      <path fill="white" d="M8 18h3v3H8zM14 24h1v1h-1z" />
    </Pair>
  );
}

function Smile() {
  return (
    <g>
      <path fill="#632334" d="M7 16h4v3h3v2h12v-2h3v-3h4v5h-2v2h-3v2H12v-2H9v-2H7z" />
      <path fill="#c95f56" d="M9 17h2v2h3v2h12v-2h3v-2h2v3h-2v2h-3v1H14v-1h-3v-2H9z" />
      <path fill="#ffab8d" d="M15 21h4v1h-4z" />
    </g>
  );
}

function OpenSmile({ teeth = false }: { teeth?: boolean }) {
  return (
    <g>
      <path fill="#55212c" d="M7 13h26v9h-2v3h-3v2H25v1H15v-1h-3v-2H9v-3H7z" />
      <path fill="#ac3743" d="M9 15h22v6h-2v3h-3v1h-2v1h-8v-1h-2v-1h-3v-3H9z" />
      {teeth ? (
        <>
          <path fill="#ecbeaf" d="M9 15h22v5h-2v3h-2v1h-3v2h-8v-2h-3v-1h-2v-3H9z" />
          <path fill="#fff9ed" d="M10 16h20v4h-2v2h-2v1h-3v1h-6v-1h-3v-1h-2v-2h-2z" />
          <path fill="#fff" d="M12 16h5v2h-5z" />
        </>
      ) : (
        <>
          <path fill="#e3505e" d="M11 18h18v6h-3v1h-2v1h-8v-1h-2v-1h-3z" />
          <path fill="#ff8d8b" d="M13 22h3v-1h8v1h3v2h-1v1h-2v1h-8v-1h-2v-1h-1z" />
          <path fill="#ffc1a8" d="M16 22h4v1h-4z" />
        </>
      )}
    </g>
  );
}

function ElfEars() {
  return (
    <Pair>
      <path fill="#4b2730" d="M1 11h9v1h4v1h3v2h2v13h-2v2h-4v-2h-2v-3H8v-2H6v-2H4v-3H2v-3H1z" />
      <path fill="#eea27e" d="M3 13h7v1h4v1h2v1h1v11h-1v1h-2v-2h-2v-2h-2v-2H8v-2H6v-3H4v-2H3z" />
      <path fill="#ffe7c7" d="M3 13h7v1h4v1h2v1h1v8h-2v-2h-4v-2H8v-2H6v-2H4v-1H3z" />
      <path fill="#a14c49" d="M7 16h4v1h4v1h2v3h-4v-1h-2v-1H9v-2H7z" />
      <path fill="#ff9886" d="M9 18h2v1h4v1h2v3h-2v-1h-2v-1h-2v-1H9z" />
      <path fill="#fff7db" d="M6 13h4v1H6zm4 1h3v1h-3z" />
    </Pair>
  );
}

function Blush({ shade, mid, shine }: { shade: string; mid: string; shine: string }) {
  return (
    <g>
      {/* Open compact, mirror and powder pan */}
      <path
        fill="#3b2033"
        d="M10 3h13v1h3v2h2v3h1v10h-2v2h2v2h2v3h1v6h-2v2h-3v2H7v-1H4v-2H2v-8h1v-3h2v-2h2v-1H5v-3H4V9h1V6h2V4h3z"
      />
      <path fill="#b94a6d" d="M10 5h13v1h3v3h1v8h-2v2H9v-1H7v-3H6v-5h1V7h3z" />
      <path fill="#f9ad9e" d="M10 5h13v1h3v3h1v6h-2v2H8v-1H7v-3H6v-3h1V7h3z" />
      <path fill="#713b54" d="M11 7h11v1h2v2h1v5h-2v2H10v-2H8v-5h1V8h2z" />
      <path fill="#a5b4da" d="M11 9h11v1h1v5H10v-5h1z" />
      <path fill="#d3edff" d="M12 9h10v1h1v4H11v-3h1z" />
      <path
        fill="#fff"
        d="M16 9h3v1h-1v1h-1v1h-1v1h-1v1h-3v-1h1v-1h1v-1h1v-1h1zm5 1h1v1h-1v1h-1v1h-1v1h-1v-1h1v-1h1v-1h1z"
      />
      <path fill="#ffd780" d="M11 18h11v2H11z" />
      <path fill="#b64668" d="M7 22h19v2h2v2h2v5h-2v2h-3v1H8v-1H5v-2H4v-6h1v-2h2z" />
      <path fill="#ffb5b1" d="M9 21h15v1h2v2h2v2h1v3h-3v2H7v-1H5v-2H4v-3h1v-2h2v-1h2z" />
      <path fill="#8e3b50" d="M10 22h13v1h2v2h1v2h-2v2H9v-1H7v-3h1v-2h2z" />
      <path fill={shade} d="M11 23h11v1h2v1h1v2h-2v1H10v-1H8v-2h2v-1h1z" />
      <path fill={mid} d="M11 24h11v1h2v2H10v-2h1z" />
      <path fill={shine} d="M12 24h5v1h-5zm-2 1h2v1h-2z" />
      <path fill="#51243d" d="M13 30h7v4h-7z" />
      <path fill="#ffc453" d="M14 31h5v2h-5z" />
      <path fill="#fff4c4" d="M14 31h3v1h-3z" />
      {/* Small powder brush */}
      <path
        fill="#391d32"
        d="M30 8h5v1h2v2h2v7h-2v3h-1v4h-1v6h-1v5h-2v2h-5v-1h-1v-6h1v-6h1v-5h-1v-2h-1v-6h1v-2h3z"
      />
      <path fill={shade} d="M30 10h5v1h2v6h-2v2h-6v-2h-1v-5h2z" />
      <path fill={mid} d="M30 10h5v1h1v4h-2v1h-5v-2h-1v-2h2z" />
      <path fill={shine} d="M30 11h3v2h-2v1h-2v-2h1z" />
      <path fill="#ffb448" d="M30 20h5v2h-1v2h-5v-2h1z" />
      <path fill="#fff1a0" d="M30 20h2v3h-2z" />
      <path fill="#703652" d="M29 25h5v4h-1v4h-1v3h-4v-5h1z" />
      <path fill="#d27287" d="M29 26h2v4h-1v4h-2v-3h1z" />
    </g>
  );
}

function Lipstick() {
  return (
    <g>
      <path fill="#3d192b" d="M15 3h4v1h1v11h2v6h1v15H6V21h1v-6h2V8h2V6h2V4h2z" />
      <path fill="#a32d46" d="M15 5h3v10h-7V9h1V7h3z" />
      <path fill="#e85566" d="M15 5h3v3h-1v2h-1v5h-5V9h1V7h3z" />
      <path fill="#ffaca2" d="M15 5h3v1h-1v1h-2v2h-2v1h-2V9h1V7h3zm-3 6h1v3h-1z" />
      <path fill="#bc5c35" d="M9 17h11v5H9zM8 24h13v2H8z" />
      <path fill="#ffb745" d="M10 17h8v5h-8zM8 24h10v2H8z" />
      <path fill="#fff2a4" d="M11 17h3v5h-3zm-1 7h3v2h-3z" />
      <path fill="#63334c" d="M8 28h13v6H8z" />
      <path fill="#ad5263" d="M9 28h3v6H9zM14 28h1v6h-1z" />
      <path fill="#3d192b" d="M24 13h2v-1h8v1h2v22H24z" />
      <path fill="#74314a" d="M26 14h8v19h-8z" />
      <path fill="#bf5362" d="M26 14h6v17h-6z" />
      <path fill="#ff9fa0" d="M27 15h2v10h-2zm0 11h2v2h-2z" />
      <path fill="#ffc362" d="M26 30h8v2h-8z" />
      <path fill="#fffba8" d="M27 30h2v2h-2z" />
    </g>
  );
}

function Tint() {
  return (
    <g>
      <path fill="#402039" d="M10 13h10v4h2v2h2v15h-2v2H8v-2H6V19h2v-2h2z" />
      <path fill="#ffd6c6" d="M12 15h6v3h2v2h2v12h-2v2H10v-2H8V20h2v-2h2z" />
      <path fill="#ad3048" d="M9 21h12v11h-2v1h-8v-1H9z" />
      <path fill="#fb6665" d="M9 21h10v8h-1v2h-7v-1H9z" />
      <path fill="#ff9989" d="M10 22h7v2h-7z" />
      <path fill="#fff0d4" d="M10 19h3v2h-3zm0 3h2v5h-2zm0 6h2v2h-2z" />
      <path fill="#ffd25f" d="M14 26h1v-2h2v2h2v2h-2v2h-2v-2h-2v-2z" />
      <path fill="#fff7be" d="M15 26h2v2h-2z" />
      <path fill="#402039" d="M24 3h10v1h2v13h-4v9h1v6h-1v2h-2v1h-3v-1h-1v-7h1V17h-5V5h2z" />
      <path fill="#8b384c" d="M24 5h10v10H24z" />
      <path fill="#dc505b" d="M24 5h7v8h-7z" />
      <path fill="#ff9f8a" d="M25 6h2v6h-2z" />
      <path fill="#ffbf51" d="M24 13h10v2H24z" />
      <path fill="#fff1b4" d="M25 13h3v2h-3z" />
      <path fill="#ffd5b0" d="M29 17h1v9h-1z" />
      <path fill="#df3e4b" d="M28 27h3v4h-1v2h-2z" />
      <path fill="#ff8574" d="M28 27h1v4h-1z" />
    </g>
  );
}

const faces = [
  <Eyes iris="#572e2c" light="#ae6240" brow="#672e26" />,
  <Eyes iris="#895032" light="#f6ac4e" brow="#b5682e" wing />,
  <Eyes iris="#4c3a68" light="#9b8fcb" brow="#3d3358" />,
  <Eyes iris="#792746" light="#e35c73" brow="#ad3c53" wing />,
  <Smile />,
  <OpenSmile />,
  <OpenSmile teeth />,
  <ElfEars />,
];
const makeup = [
  <Blush shade="#db6457" mid="#ff9274" shine="#ffcf9c" />,
  <Blush shade="#c73565" mid="#f46593" shine="#ffacc2" />,
  <Tint />,
  <Lipstick />,
];
export function DetailIcon({ kind, index }: { kind: "face" | "makeup"; index: number }) {
  const item = (kind === "face" ? faces : makeup)[index];
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox="0 0 40 40"
      shapeRendering="crispEdges"
    >
      {item}
    </svg>
  );
}
