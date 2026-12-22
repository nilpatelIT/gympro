import { useState } from "react";

// "Idli with sambar" -> "idli-with-sambar". Filenames in client/public/food/ follow this rule.
export const foodSlug = (name) =>
  String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// "Poha (1 plate, 150 g) + 1½ × Dal (1 bowl)" -> ["Poha", "Dal"]
export const foodNames = (items = "") =>
  String(items)
    .split(" + ")
    .map((p) => p.replace(/^[\d½¼¾.\s]*×\s*/, "").replace(/\s*\(.*$/, "").trim())
    .filter(Boolean);

// Photo of one food. Without a photo file it shows a coloured tile with the first letter.
export default function FoodThumb({ name, size = 56 }) {
  const [missing, setMissing] = useState(false);
  const box = { width: size, height: size };

  if (missing) {
    return (
      <span className="food-thumb food-fallback" style={box} title={name} aria-hidden="true">
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <span className="food-thumb" style={box} title={name} aria-hidden="true">
      <img src={`/food/${foodSlug(name)}.jpg`} alt="" loading="lazy" onError={() => setMissing(true)} />
    </span>
  );
}