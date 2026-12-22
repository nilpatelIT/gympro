import { useEffect, useRef, useState } from "react";
import api, { errMsg } from "../../services/api";
import useNotice from "../../hooks/useNotice";
import "../../styles/meals.css";
import "../../styles/mealphoto.css";

const MEALS = ["Breakfast", "Lunch", "Snack", "Dinner"];
const MACROS = [["kcal", "Calories", ""], ["protein", "Protein", " g"], ["carbs", "Carbs", " g"], ["fats", "Fats", " g"]];
const sum = (items) => {
  const t = { kcal: 0, protein: 0, carbs: 0, fats: 0 };
  items.forEach((i) => Object.keys(t).forEach((k) => (t[k] += (i.perPortion[k] || 0) * i.portions)));
  return t;
};
const round = (n) => Math.round(n * 10) / 10;

// Shrinks the photo in the browser (max 1024 px, JPEG) so it uploads fast.
function downscale(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1024 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file is not a readable image.")); };
    img.src = url;
  });
}

export default function MealPhoto() {
  const [preview, setPreview] = useState(null);
  const [items, setItems] = useState(null);
  const [mealType, setMealType] = useState("Lunch");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [day, setDay] = useState(null);
  const [notice, showNotice] = useNotice();
  const fileRef = useRef(null);

  const loadDay = () => api.get("/me/meal-log").then((r) => setDay(r.data)).catch(() => {});
  useEffect(() => { loadDay(); }, []);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setItems(null);
    setBusy(true);
    try {
      const dataUrl = await downscale(file);
      setPreview(dataUrl);
      const res = await api.post("/me/meal-photo", { mimeType: "image/jpeg", data: dataUrl });
      if (!res.data.isFood) setError("I could not find any food in that photo. Try a closer, brighter shot of the plate.");
      else setItems(res.data.items);
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  };

  const setPortions = (idx, v) => setItems(items.map((it, i) => (i === idx ? { ...it, portions: Math.min(Math.max(Number(v) || 0, 0), 10) } : it)));
  const remove = (idx) => setItems(items.filter((_, i) => i !== idx));

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await api.post("/me/meal-log", { mealType, fromPhoto: true, items: items.filter((i) => i.portions > 0) });
      setItems(null);
      setPreview(null);
      showNotice("Meal logged.");
      loadDay();
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  };

  const delLog = async (id) => {
    try { await api.delete(`/me/meal-log/${id}`); loadDay(); } catch (err) { setError(errMsg(err)); }
  };

  const t = items ? sum(items) : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Meal photo</h1>
          <p>Take a photo of your plate. AI recognises the food and works out calories and macros, and you can correct it before saving</p>
        </div>
      </div>
      {notice && <div className="notice" role="status">{notice}</div>}
      {error && <div className="form-error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

      {day && (
        <section className="panel">
          <div className="panel-head"><h2>Today</h2></div>
          <div className="mp-day">
            {MACROS.map(([k, label, unit]) => {
              const target = day.targets?.[k === "kcal" ? "calories" : k];
              return (
                <div key={k}>
                  <strong>{Math.round(day.total[k])}{unit}</strong> <small>{label}{target ? ` of ${target}${unit}` : ""}</small>
                  {target > 0 && <div className="mp-bar"><i style={{ width: `${Math.min(100, (day.total[k] / target) * 100)}%` }} /></div>}
                </div>
              );
            })}
          </div>
          {day.logs.length === 0 && <p className="pg-note">Nothing logged yet today.</p>}
          {day.logs.map((l) => (
            <div className="mp-log" key={l._id}>
              <div><strong>{l.mealType}</strong><br /><small>{l.items.map((i) => i.name).join(", ")}</small></div>
              <div style={{ textAlign: "right" }}>{l.totals.kcal} kcal <button className="link-btn" onClick={() => delLog(l._id)}>Remove</button></div>
            </div>
          ))}
        </section>
      )}

      <section className="panel">
        <div className="panel-head"><h2>Add a meal</h2></div>
        <div className="mp-drop">
          {preview && <img src={preview} alt="Your meal" />}
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
          <div className="mp-actions">
            <button className="btn" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? "Working…" : preview ? "Use another photo" : "Take or choose a photo"}</button>
          </div>
        </div>

        {items && (
          <>
            <div style={{ overflowX: "auto", marginTop: 16 }}>
              <table className="mp-items">
                <thead><tr><th>Food</th><th>Portions</th><th>Calories</th><th>Source</th><th /></tr></thead>
                <tbody>
                  {items.map((i, idx) => (
                    <tr key={idx}>
                      <td>{i.name}<br /><small>1 portion = {i.unit}</small></td>
                      <td><input type="number" min="0" max="10" step="0.25" value={i.portions} onChange={(e) => setPortions(idx, e.target.value)} aria-label={`Portions of ${i.name}`} /></td>
                      <td>{Math.round(i.perPortion.kcal * i.portions)}</td>
                      <td>
                        <span className={`mp-tag ${i.source === "database" ? "db" : "est"}`}>{i.source === "database" ? "Food table" : "AI estimate"}</span>
                        {i.confidence < 0.5 && <><br /><small>Low confidence, please check</small></>}
                      </td>
                      <td><button className="link-btn" onClick={() => remove(idx)}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mp-total">
              {MACROS.map(([k, label, unit]) => <span key={k}>{label}: {round(t[k])}{unit}</span>)}
            </div>
            <div className="form-grid">
              <label className="field"><span>Meal</span>
                <select value={mealType} onChange={(e) => setMealType(e.target.value)}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select>
              </label>
            </div>
            <div className="dialog-foot">
              <button className="btn" onClick={save} disabled={busy || items.every((i) => i.portions <= 0)}>Save to today</button>
            </div>
            <p className="pg-note">Estimates from a photo are approximate. Adjust the portions to match what you actually ate. This is general guidance, not medical advice.</p>
          </>
        )}
      </section>
    </>
  );
}