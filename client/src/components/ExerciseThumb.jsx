import { useState } from "react";

// "Plank (seconds)" -> "plank", "Pull-ups" -> "pull-ups". Must match the download script.
export const exerciseSlug = (name) =>
  String(name || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Start and end photo of an exercise that fade into each other. Falls back to a dumbbell icon when there is no photo
// (for example a custom exercise a trainer typed). The exercise name is always written next to it, so the image is decorative.
export default function ExerciseThumb({ name, size = 64 }) {
  const slug = exerciseSlug(name);
  const [missing, setMissing] = useState(false);
  const [noSecond, setNoSecond] = useState(false);
  const box = { width: size, height: size };

  if (!slug || missing) {
    return (
      <span className="ex-thumb ex-fallback" style={box} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
        </svg>
      </span>
    );
  }

  return (
    <span className="ex-thumb" style={box} aria-hidden="true">
      <img src={`/exercises/${slug}-0.jpg`} alt="" loading="lazy" onError={() => setMissing(true)} />
      {!noSecond && <img className="ex-alt" src={`/exercises/${slug}-1.jpg`} alt="" loading="lazy" onError={() => setNoSecond(true)} />}
    </span>
  );
}