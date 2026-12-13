function Book() {
  return (
    <g>
      <path fill="#341925" d="M8 3h22v2h2v25h-2v2h-2v4H7v-1H5V9h1V5h2z" />
      <path fill="#90152e" d="M9 5h21v25h-2v2H8V7h1z" />
      <path fill="#c84c54" d="M9 5h20v1H9zM7 8h2v2H7z" />
      <path fill="#bd7e63" d="M9 7h20v22h-2v2h-1V11H8V9h1z" />
      <path fill="#fff2cf" d="M10 7h19v1h-1v1H27v1H9V8h1zM28 10h1v17h-1z" />
      <path fill="#fffef2" d="M10 7h13v1H10zM9 8h6v1H9z" />
      <path fill="#431825" d="M6 10h22v24H6z" />
      <path fill="#90152e" d="M7 12h19v22H7z" />
      <path fill="#c3203a" d="M8 12h17v20H8z" />
      <path fill="#ec4652" d="M8 12h17v1H8zM8 14h1v16H8zM12 13h12v2H12z" />
      <path fill="#ff9878" d="M8 12h6v1H8zM8 14h1v3H8z" />
      <path fill="#a41533" d="M10 13h2v20h-2zM12 30h12v2H12z" />
      <path fill="#fb9e44" d="M7 16h4v2H7zM7 28h4v2H7z" />
      <path fill="#ffe8a4" d="M8 16h2v1H8zM8 28h2v1H8z" />
    </g>
  );
}

function Ribbon() {
  return (
    <g>
      {[false, true].map((right) => (
        <g key={String(right)} transform={right ? "translate(40 0) scale(-1 1)" : undefined}>
          <path
            fill="#502731"
            d="M16 18h6v8h-3v4h-2v4h-2v3h-3v-3h-2v-2H5v-3h3v-2h2v-2h2v-2h2v-3h2z"
          />
          <path fill="#b85624" d="M17 20h3v4h-3v5h-2v4h-2v-2h-2v-1H9v-1h3v-3h2v-2h2v-2h1z" />
          <path fill="#ffb42e" d="M17 22h2v2h-2v3h-2v4h-2v-1h-3v-1h2v-3h2v-2h2v-2z" />
          <path fill="#ffe873" d="M14 25h2v2h-2v2h-2v-2h2z" />
          <path fill="#48212b" d="M5 6h7v1h3v2h3v2h3v11h-4v1h-3v2h-4v1H5v-2H3V8h2z" />
          <path fill="#ad5022" d="M5 8h7v1h2v2h3v1h2v8h-3v1h-3v2H9v1H5z" />
          <path fill="#f99b1d" d="M5 8h6v1h3v2h2v1h1v4h-5v2h4v2h-3v1h-3v1H5z" />
          <path fill="#ffcc3b" d="M5 8h6v1h2v2h2v2h-4v-1H7v2h2v1h3v1H8v2h5v1h-2v1H7v1H5z" />
          <path fill="#ffec80" d="M6 9h4v1h2v1H8v1H6zm0 9h2v2H6z" />
          <path fill="#fff7bc" d="M6 9h3v1H6z" />
        </g>
      ))}
      <path fill="#55212a" d="M17 11h6v1h2v9h-2v2h-6v-2h-2v-9h2z" />
      <path fill="#cc6526" d="M18 13h5v7h-1v1h-4v-1h-1v-6h1z" />
      <path fill="#ffbc26" d="M18 13h4v6h-5v-5h1z" />
      <path fill="#fff38b" d="M18 14h3v1h-2v2h-1z" />
    </g>
  );
}

function Hoop() {
  return (
    <g>
      <path
        fill="#48252b"
        fillRule="evenodd"
        d="M16 7h8v1h3v2h3v3h2v4h1v10h-1v3h-2v3h-3v2h-4v1h-6v-1h-4v-2h-3v-3H8v-3H7V17h1v-4h2v-3h3V8h3zM17 15h6v1h1v3h1v6h-1v2h-2v1h-4v-1h-2v-2h-1v-6h1v-3h1z"
      />
      <path
        fill="#b45520"
        fillRule="evenodd"
        d="M16 9h8v1h3v2h2v3h1v3h1v8h-1v3h-2v3h-2v1h-4v1h-4v-1h-4v-1h-2v-3h-2v-3H9v-8h1v-3h1v-3h2v-2h3zM17 13h6v1h2v2h1v2h1v8h-1v2h-2v2h-8v-2h-2v-2h-1v-8h1v-2h1v-2h2z"
      />
      <path
        fill="#ffb11e"
        fillRule="evenodd"
        d="M16 9h8v1h3v2h2v3h1v11h-1v2h-2v2h-2v2H15v-2h-2v-2h-2v-2H9v-8h1v-3h1v-3h2v-2h3zM17 13h6v1h2v2h1v2h1v8h-1v2h-2v2h-8v-2h-2v-2h-1v-8h1v-2h1v-2h2z"
      />
      <path
        fill="#ffe655"
        d="M13 11h4v2h-2v2h-2v5h-1v5h-2v-8h1v-4h2zM25 11h2v2h2v4h1v6h-2v-6h-1v-2h-2zM14 28h1v2h9v1H15v-1h-1z"
      />
      <path fill="#fffcd0" d="M12 14h2v3h-2zM10 18h2v4h-2zM27 14h1v2h-1zM17 30h4v1h-4z" />
      <path fill="#48252b" d="M17 3h6v2h2v6h-2v2h-6v-2h-2V5h2z" />
      <path fill="#d37522" d="M18 5h4v1h1v4h-1v1h-4v-1h-1V6h1z" />
      <path fill="#ffc82e" d="M18 5h4v4h-1v1h-3V9h-1V6h1z" />
      <path fill="#fff5af" d="M18 5h3v2h-2v1h-1z" />
    </g>
  );
}

function Satchel() {
  return (
    <g>
      <path
        fill="#361c25"
        fillRule="evenodd"
        d="M14 5h12v1h2v2h2v5h5v2h2v17h-2v2H5v-2H3V15h2v-2h5V8h2V6h2zM16 10h8v1h1v2H15v-2h1z"
      />
      <path fill="#af6032" d="M14 7h12v1h1v1h1v4h-2v-3h-2V9h-8v1h-2v3h-2V9h1V8h1z" />
      <path fill="#f8b452" d="M14 7h9v1h-9zM12 10h1v2h-1z" />
      <path fill="#603024" d="M5 16h30v15h-2v1H7v-1H5z" />
      <path fill="#93502e" d="M6 23h28v7h-1v1H7v-1H6z" />
      <path fill="#c4753d" d="M7 25h25v4H8v-1H7z" />
      <path fill="#401d22" d="M5 15h30v9h-3v1h-8v2h-8v-2H8v-1H5z" />
      <path fill="#ab5627" d="M6 15h28v7h-3v1H9v-1H6z" />
      <path fill="#ce7635" d="M6 15h26v5h-2v2H10v-1H8v-1H6z" />
      <path fill="#f09d4c" d="M7 15h24v2H9v2H7z" />
      <path fill="#ffca76" d="M8 15h8v1H8zM7 16h2v1H7z" />
      <path fill="#4c221f" d="M15 14h10v15h-2v2h-6v-2h-2z" />
      <path fill="#97502b" d="M17 15h6v13h-1v1h-4v-1h-1z" />
      <path fill="#c67d45" d="M17 15h2v12h-2z" />
      <path fill="#331a1e" d="M14 18h12v9H14z" />
      <path fill="#c87022" d="M15 19h10v7H15z" />
      <path fill="#ffc047" d="M15 19h10v6H15z" />
      <path fill="#fff197" d="M15 19h7v1h-7zM15 21h1v3h-1z" />
      <path fill="#642e1f" d="M17 21h6v2h-6z" />
      <path fill="#ffdf62" d="M19 22h2v3h-2z" />
    </g>
  );
}

const extras = [Book, Ribbon, Hoop, Satchel];
export function ExtraIcon({ index }: { index: number }) {
  const Extra = extras[index];
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 40 40"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      {Extra && <Extra />}
    </svg>
  );
}
