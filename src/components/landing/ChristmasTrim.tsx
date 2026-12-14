import christmasTreeAsset from "@/assets/christmas-tree-real.webp.asset.json";
import christmasHatAsset from "@/assets/christmas-hat-real.webp.asset.json";
import christmasGiftsAsset from "@/assets/christmas-gifts-real.webp.asset.json";

/** Drawn accents stay retired; photographic gifts have their own seasonal switch. */
const HOME_CHRISTMAS_ENABLED = false;
const CHRISTMAS_GIFTS_ENABLED = true;
const CHRISTMAS_TREE_ENABLED = true;

/** Decorative only; leaves navigation and product interactions unobstructed. */
export function SantaHat() {
  return (
    <span aria-hidden="true" className="christmas-hat" data-testid="christmas-hat">
      <img src={christmasHatAsset.url} alt="" width={400} height={294} decoding="async" draggable={false} />
    </span>
  );
}

export function ChristmasTree() {
  if (!CHRISTMAS_TREE_ENABLED) return null;
  return (
    <span aria-hidden="true" className="christmas-tree" data-testid="christmas-tree">
      <img src={christmasTreeAsset.url} alt="" width={313} height={600} loading="lazy" decoding="async" draggable={false} />
    </span>
  );
}

export function ChristmasHeroDecor() {
  if (!CHRISTMAS_GIFTS_ENABLED) return null;
  return (
    <div aria-hidden="true" className="christmas-hero-decor" data-testid="christmas-gifts">
      <img className="christmas-hero-gifts" src={christmasGiftsAsset.url} alt="" width={395} height={300} decoding="async" draggable={false} />
    </div>
  );
}

export function ChristmasNewsSnow() {
  if (!HOME_CHRISTMAS_ENABLED) return null;
  return (
    <span aria-hidden="true" className="christmas-news-snow">
      {["top", "bottom"].map((corner) => (
        <svg key={corner} className={`christmas-flake christmas-flake-${corner}`} viewBox="0 0 20 20" fill="none" focusable="false">
          <path d="M10 2V18M3 6L17 14M3 14L17 6M8 3L10 5L12 3M8 17L10 15L12 17M3 8L6 8L6 5M14 15L14 12L17 12M3 12L6 12L6 15M14 5L14 8L17 8" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}