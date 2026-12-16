import type { PetSpecies, RoomId } from "./engine";

export type PetLevel = 1 | 2 | 3;

export type PetVariant =
  | "cat-calico"
  | "cat-tabby"
  | "cat-ginger"
  | "dog-white"
  | "dog-golden"
  | "hamster"
  | "gecko"
  | "rabbit"
  | "hedgehog";

export type PetVariantSpec = {
  id: PetVariant;
  species: PetSpecies;
  label: string;
};

export const PET_VARIANTS_BY_SPECIES: Record<PetSpecies, PetVariantSpec[]> = {
  cat: [
    { id: "cat-calico", species: "cat", label: "삼색 고양이" },
    { id: "cat-tabby", species: "cat", label: "갈색 줄무늬 고양이" },
    { id: "cat-ginger", species: "cat", label: "치즈 고양이" },
  ],
  dog: [
    { id: "dog-white", species: "dog", label: "흰 강아지" },
    { id: "dog-golden", species: "dog", label: "갈색 강아지" },
  ],
  hamster: [{ id: "hamster", species: "hamster", label: "햄스터" }],
  gecko: [{ id: "gecko", species: "gecko", label: "게코도마뱀" }],
  rabbit: [{ id: "rabbit", species: "rabbit", label: "토끼" }],
  hedgehog: [{ id: "hedgehog", species: "hedgehog", label: "고슴도치" }],
};

export const ALL_PET_VARIANTS: PetVariantSpec[] = Object.values(PET_VARIANTS_BY_SPECIES).flat();

export function defaultVariantForSpecies(species: PetSpecies): PetVariant {
  if (species === "cat") return "cat-ginger";
  if (species === "dog") return "dog-golden";
  return species;
}

export function isValidVariantForSpecies(species: PetSpecies, variant: string): variant is PetVariant {
  return PET_VARIANTS_BY_SPECIES[species].some((v) => v.id === variant);
}

export function resolvePetVariant(
  species: PetSpecies | null,
  variant?: PetVariant | string | null,
): PetVariant | null {
  if (!species) return null;
  if (variant && isValidVariantForSpecies(species, variant)) return variant;
  return defaultVariantForSpecies(species);
}

export function petVariantLabel(
  species: PetSpecies | null,
  variant?: PetVariant | string | null,
): string {
  const resolved = resolvePetVariant(species, variant);
  if (!resolved) return "";
  return ALL_PET_VARIANTS.find((v) => v.id === resolved)?.label ?? resolved;
}

/**
 * Declarative v2 asset path resolvers under public/quest/v2/.
 * Replacing any PNG at the same filename immediately reflects in UI with zero code edits.
 */
export function petAssetSrc(variant: PetVariant | "owl", level: PetLevel = 1): string {
  const safeLevel: PetLevel = level === 2 || level === 3 ? level : 1;
  return `/quest/v2/pets/pet-${variant}-lv${safeLevel}.png`;
}

export function avatarAssetSrc(style: "bob" | "short"): string {
  return `/quest/v2/avatars/avatar-${style === "short" ? "short" : "bob"}.png`;
}

export function roomAssetSrc(roomId: RoomId): string {
  return roomId === "study_room"
    ? "/quest/v2/rooms/room-study.png"
    : "/quest/v2/rooms/room-basic.png";
}

export function bookCoverAssetSrc(): string {
  return "/quest/v2/books/book-cover-blank.png";
}

const ITEM_ASSET_MAP: Record<string, string> = {
  // Furniture (v2 canonical IDs + v1 legacy aliases)
  "bookshelf-5tier": "/quest/v2/furniture/bookshelf-5tier.png",
  "bed-basic": "/quest/v2/furniture/bed-basic.png",
  "desk-basic-set": "/quest/v2/furniture/desk-basic-set.png",

  // Reading King Kit (60-book reward)
  "kit-notebook": "/quest/v2/kit/kit-notebook.png",
  "kit-desk-premium-set": "/quest/v2/kit/kit-desk-premium-set.png",

  // Phase 1 v2 SHOP (6 items) + legacy v1 prop aliases
  "shop-mug": "/quest/v2/shop/shop-mug.png",
  "shop-plant": "/quest/v2/shop/shop-plant.png",
  "shop-nightstand": "/quest/v2/shop/shop-nightstand.png",
  "shop-pet-cushion": "/quest/v2/shop/shop-pet-cushion.png",
  "shop-sofa": "/quest/v2/shop/shop-sofa.png",
  "shop-desktop": "/quest/v2/shop/shop-desktop.png",
};

// Save files only store item IDs. A replacement can change format and filename
// without invalidating orientation calibration, legacy aliases or inventory keys.
const legacyArtKeys: Record<string,string> = {
  base_bookshelf: "bookshelf-5tier", second_bookshelf: "bookshelf-5tier",
  third_bookshelf: "bookshelf-5tier", kit_reading_note: "kit-notebook",
  kit_premium_desk: "kit-desk-premium-set", kit_toggle_lamp: "kit-lamp",
  prop_wood_mug: "shop-mug", prop_desk_plant: "shop-plant",
};
type ArtOverrides = Readonly<Record<string, { front: string; rear?: string; on?: string }>>;
const roomArt: ArtOverrides = {};
export function itemAssetSrc(itemId: string, state?: "on" | "off", art = roomArt): string | null {
  const key = legacyArtKeys[itemId] ?? itemId;
  const override = art[key];
  if (override) return (state === "on" ? override.on : undefined) ?? override.front;
  if (key === "kit-lamp") {
    return state === "on"
      ? "/quest/v2/kit/kit-lamp-on.png"
      : "/quest/v2/kit/kit-lamp-off.png";
  }
  return ITEM_ASSET_MAP[key] ?? null;
}

export const PET_LEVEL_LABELS: Record<PetLevel, string> = {
  1: "Lv.1 아기",
  2: "Lv.2 주니어",
  3: "Lv.3 성체",
};

// Measured down/up slopes and source facing. New art defaults to the room's 2:1 grid.
// Normalize the floor axes without tilting vertical edges or rotating labels.
type Axes = [down: number, up: number, mirrored?: boolean];
const frontAxes: Record<string, Axes> = {
  "bookshelf-5tier": [.42, .63], "bed-basic": [.53, .51, true],
  "desk-basic-set": [.32, .57], "kit-desk-premium-set": [.36, .50],
  "shop-sofa": [.52, .43, true], "shop-nightstand": [.30, .55],
  "shop-desktop": [.59, .33, true], "kit-notebook": [.85, .33, true],
};
const rearAxes: Record<string, Axes> = {
  "bookshelf-5tier": [.42, .63],
  "bed-basic": [.37, .69], "desk-basic-set": [.4, .61],
  "kit-desk-premium-set": [.39, .65], "shop-sofa": [.4, .72],
  "shop-nightstand": [.36, .65], "shop-desktop": [.37, .65],
  "kit-notebook": [.36, .85], "shop-plant": [.5, .5], "shop-mug": [.5, .5],
  "shop-pet-cushion": [.5, .5], "kit-lamp-off": [.5, .5],
};

export function roomSprite(itemId: string, rotation = 0, state?: "on" | "off", art = roomArt) {
  const front = itemAssetSrc(itemId, state, art);
  const canonical = legacyArtKeys[itemId] ?? itemId;
  const key = canonical === "kit-lamp" ? "kit-lamp-off" : canonical;
  const angle = rotation % 360;
  const override = art[canonical];
  const rear = angle >= 180 && (override ? Boolean(override.rear) : !!rearAxes[key]);
  const src = rear && front ? override?.rear ?? front.replace(/[^/]+$/, key + "-rear.png") : front;
  const [down, up, flip] = (rear ? rearAxes : frontAxes)[key] ?? [.5, .5];
  const sy = 1 / (down + up);
  const mirror = (angle % 180 === 90) !== !!flip;
  const transform = `matrix(${mirror ? -1 : 1}, ${.5 - down * sy}, 0, ${sy}, 0, 0)`;
  const filter = rear && state === "on" ? "drop-shadow(0 0 6px #ffc94a)" : undefined;
  return { src, transform, filter };
}

export const villageAssets = {
  map: "/quest/v2/village/map.webp",
  cottage: "/quest/v2/village/cottage.webp",
  academy: "/quest/v2/village/academy.webp",
  square: "/quest/v2/village/square.webp",
  library: "/quest/v2/village/library.webp",
  shop: "/quest/v2/village/shop.webp",
} as const;
