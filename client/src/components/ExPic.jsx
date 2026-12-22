import { useState } from "react";

// Start and end photo of an exercise that fade into each other (same look as ExerciseThumb, but takes image URLs).
// Falls back to a dumbbell icon when there is no photo or it fails to load.
export default function ExPic({ imgs = [], size = 64 }) {
  const [missing, setMissing] = useState(false);
  const [noSecond, setNoSecond] = useState(false);
  const box = { width: size, height: size };

  if (!imgs.length || missing) {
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
      <img src={imgs[0]} alt="" loading="lazy" onError={() => setMissing(true)} />
      {imgs[1] && !noSecond && <img className="ex-alt" src={imgs[1]} alt="" loading="lazy" onError={() => setNoSecond(true)} />}
    </span>
  );
}