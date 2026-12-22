import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useLibrary, MUSCLES, MUSCLE_LABEL, LEVEL_ORDER, mainLabel } from "../../data/exercises";
import ExPic from "../../components/ExPic";
import "../../styles/exerciselib.css";

const SORTS = {
  az: ["Name A to Z", (a, b) => a.name.localeCompare(b.name)],
  za: ["Name Z to A", (a, b) => b.name.localeCompare(a.name)],
  easy: ["Easiest first", (a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || a.name.localeCompare(b.name)],
  hard: ["Hardest first", (a, b) => LEVEL_ORDER[b.level] - LEVEL_ORDER[a.level] || a.name.localeCompare(b.name)],
  muscle: ["Muscle group", (a, b) => mainLabel(a).localeCompare(mainLabel(b)) || a.name.localeCompare(b.name)],
};

// Exercise library for trainers and members: search, filter by muscle / equipment / level / type, sort, open any exercise.
export default function ExerciseList() {
  const base = useLocation().pathname.split("/").slice(0, 3).join("/"); // /member/exercises or /trainer/exercises
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState("");
  const [equipment, setEquipment] = useState("");
  const [level, setLevel] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("az");
  const [limit, setLimit] = useState(48);
  const { items, loading } = useLibrary();
  const equipmentList = useMemo(() => [...new Set(items.map((e) => e.equipment))].sort(), [items]);
  const categoryList = useMemo(() => [...new Set(items.map((e) => e.category))].sort(), [items]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter(
      (e) =>
        (!s || e.name.toLowerCase().includes(s) || e.equipment.toLowerCase().includes(s) || [...e.main, ...e.helping].some((m) => MUSCLE_LABEL[m].toLowerCase().includes(s))) &&
        (!muscle || e.main.includes(muscle) || e.helping.includes(muscle)) &&
        (!equipment || e.equipment === equipment) &&
        (!level || e.level === level) &&
        (!category || e.category === category)
    ).sort(SORTS[sort][1]);
  }, [items, q, muscle, equipment, level, category, sort]);
  useEffect(() => setLimit(48), [q, muscle, equipment, level, category, sort]);

  const filtered = q || muscle || equipment || level || category;
  const clear = () => { setQ(""); setMuscle(""); setEquipment(""); setLevel(""); setCategory(""); };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Exercise library</h1>
          <p>Photos, how to do each one, and which muscles it works</p>
        </div>
      </div>

      <div className="xl-bar">
        <input type="search" className="xl-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, muscle or equipment" aria-label="Search exercises" />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Type">
          <option value="">All types</option>
          {categoryList.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={equipment} onChange={(e) => setEquipment(e.target.value)} aria-label="Equipment">
          <option value="">All equipment</option>
          {equipmentList.map((x) => <option key={x}>{x}</option>)}
        </select>
        <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Level">
          <option value="">All levels</option>
          {Object.keys(LEVEL_ORDER).map((l) => <option key={l}>{l}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
          {Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>Sort: {label}</option>)}
        </select>
      </div>

      <div className="xl-chips" role="group" aria-label="Muscle group">
        <button type="button" className={muscle ? "" : "on"} onClick={() => setMuscle("")}>All muscles</button>
        {MUSCLES.map((m) => (
          <button key={m} type="button" className={muscle === m ? "on" : ""} aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? "" : m)}>
            {MUSCLE_LABEL[m]}
          </button>
        ))}
      </div>

      <p className="xl-count">
        Showing {Math.min(limit, rows.length)} of {rows.length} exercises{loading && " (loading more…)"}
        {filtered && <button type="button" className="link-btn" onClick={clear}>Clear filters</button>}
      </p>

      {rows.length === 0 && <div className="xl-empty">No exercise matches. Try a different search or clear the filters.</div>}

      <div className="xl-grid">
        {rows.slice(0, limit).map((e) => (
          <Link key={e.slug} to={`${base}/${e.slug}`} className="xl-card">
            <ExPic imgs={e.imgs} size={150} />
            <strong>{e.name}</strong>
            <span className="xl-meta">{mainLabel(e)}</span>
            <span className="xl-foot">
              <span className="xl-pill">{e.equipment}</span>
              <span className={`xl-pill lv-${e.level}`}>{e.level}</span>
            </span>
          </Link>
        ))}
      </div>
      {rows.length > limit && (
        <div className="xl-more">
          <button type="button" className="btn" onClick={() => setLimit(limit + 48)}>Show more ({rows.length - limit} left)</button>
        </div>
      )}
    </>
  );
}