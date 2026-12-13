// The two poses share a baseline. Clip the sprite cell separately so the
// neighboring haircut never bleeds into a wide or circular avatar frame.
export function BasicAvatar({ shortHair }: { shortHair: boolean }) {
  const left = shortHair ? 884 : 334;
  return (
    <svg viewBox="0 0 532 736" aria-hidden="true" focusable="false">
      <svg viewBox={`${left} 64 532 736`} overflow="hidden">
        <image href="/quest/base-smile.webp" width="1774" height="887" />
      </svg>
    </svg>
  );
}
