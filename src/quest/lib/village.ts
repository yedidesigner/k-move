import type { Player } from "./quest";

// Centres and widths in percentages of the 16:9 world. Slot order is stable across redesigns.
export const homeWidth = 8.9;
export const homes = [
  [15.2, 29],
  [25, 24],
  [14.5, 44.7],
  [24.3, 39.7],
  [14.6, 60.4],
  [24.4, 55.4],
  [15.3, 76.1],
  [25.1, 71.1],
  [75, 24],
  [84.8, 32],
  [75.7, 39.7],
  [85.5, 47.7],
  [75.6, 55.4],
  [85.4, 63.4],
  [74.9, 71.1],
] as const;

export const facilities = [
  ["academy", "디자인 아카데미", 50, 17.6, 24, 1],
  ["square", "분수 공원", 50, 48.5, 21.5, 2],
  ["library", "도서관", 39.4, 78.7, 18.5, 4],
  ["shop", "상점", 60.6, 78.7, 18, 3],
] as const;

export const roofs = [
  ["테라코타", "#C77859"],
  ["더스티 로즈", "#CE9293"],
  ["살구", "#E2A475"],
  ["꿀빛", "#D9B466"],
  ["세이지", "#91AA83"],
  ["포레스트", "#597E69"],
  ["하늘", "#8EB4CC"],
  ["데님", "#627F9D"],
  ["라벤더", "#A494BD"],
  ["코코아", "#96705C"],
  ["아이보리", "#E3D5B8"],
  ["차콜", "#63686B"],
] as const;

export function residents(players: Player[]) {
  const ordered = [...players].sort((a, b) => a.key.localeCompare(b.key));
  return homes.map((_, i) => ordered[i]);
}

export function roofPreference(scope: string, owner: string) {
  const key = "quest:village:roof:v1:" + scope + ":" + owner;
  const storage = () => (scope.startsWith("tab:") ? sessionStorage : localStorage);
  return {
    read() {
      try {
        const id = Number(storage().getItem(key));
        return roofs[id] ? id : 0;
      } catch {
        return 0;
      }
    },
    save(id: number) {
      if (!roofs[id]) return false;
      try {
        storage().setItem(key, String(id));
        return true;
      } catch {
        return false;
      }
    },
  };
}

// Mask in cottage.webp coordinates. Keep the chimney, cream gable, windows and flowers intact.
// This one silhouette is shared by both map orientations and by the palette preview.
export function tintRoof(canvas: HTMLCanvasElement, cottage: HTMLImageElement, color: number) {
  const swatch = roofs[color];
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !swatch || !cottage.naturalWidth) return;
  canvas.width = cottage.naturalWidth;
  canvas.height = cottage.naturalHeight;
  const mask = new Path2D(
    "M0 0H440V188L400 187 C355 185 337 90 305 90 C270 90 274 186 194 219 " +
      "Q142 246 119 215 Q88 163 48 191 L0 209Z " +
      "M78 0H169L158 38V60 Q133 77 120 96 L90 85V41L78 31Z",
  );
  ctx.clip(mask, "evenodd");
  ctx.drawImage(cottage, 0, 0);
  const patch = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = patch.data;
  const rgb = [1, 3, 5].map((i) => parseInt(swatch[1].slice(i, i + 2), 16));
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    const r = pixels[i]!,
      g = pixels[i + 1]!,
      b = pixels[i + 2]!;
    // Edge pixels of the dark outline and light plaster are left untouched.
    if (r - g < 24 || r < 88 || g - b > (r - g) * 0.83) {
      pixels[i + 3] = 0;
      continue;
    }
    const tone = (r * 0.35 + g * 0.65) / 168;
    for (let c = 0; c < 3; c++) {
      const base = rgb[c]!;
      pixels[i + c] = tone <= 1 ? base * tone : base + (255 - base) * (tone - 1) * 1.65;
    }
  }
  ctx.putImageData(patch, 0, 0);
}
