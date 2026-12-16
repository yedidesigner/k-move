import type { Player } from "./quest";

// Roof bounds in the original 2048 × 1152 illustration. Each entry also anchors its door.
export const homes = [
  [149, 106],
  [492, 105],
  [144, 329],
  [480, 329],
  [146, 555],
  [482, 553],
  [143, 779],
  [483, 779],
  [1375, 109],
  [1697, 211],
  [1371, 330],
  [1698, 434],
  [1369, 553],
  [1698, 656],
  [1370, 776],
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

// Preserve ink, tile relief and chimney. Only sample the small patch under the owner's roof.
export function tintRoof(
  canvas: HTMLCanvasElement,
  map: HTMLImageElement,
  index: number,
  color: number,
) {
  const ctx = canvas.getContext("2d");
  const home = homes[index],
    swatch = roofs[color];
  if (!ctx || !home || !swatch || !map.naturalWidth) return;
  ctx.clearRect(0, 0, 200, 139);
  if (!color) return;
  ctx.drawImage(map, home[0], home[1], 200, 139, 0, 0, 200, 139);
  const image = ctx.getImageData(0, 0, 200, 139);
  const d = image.data;
  const rgb = [1, 3, 5].map((i) => parseInt(swatch[1].slice(i, i + 2), 16));
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]!,
      g = d[i + 1]!,
      b = d[i + 2]!;
    const x = index < 8 ? (i / 4) % 200 : 199 - ((i / 4) % 200);
    const y = Math.floor(i / 800);
    const above = y < Math.max(87 - 1.5 * x, 4 + (x - 57) * 0.48, 46 + (x - 144) * 0.77);
    const below =
      y > Math.min(94 + 0.5 * x, Math.max(138 - 1.42 * (x - 89), 59 + 0.78 * (x - 144)));
    if (above || below || r - g < 32 || g - b < 7 || r < 120 || b < 48) {
      d[i + 3] = 0;
      continue;
    }
    for (let c = 0; c < 3; c++) d[i + c] = rgb[c]! * (g / 139);
  }
  ctx.putImageData(image, 0, 0);
}
