import "../styles/crowd.css";

export const fmtHour = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
export const fmtRange = (h) => `${fmtHour(h)} to ${fmtHour(h + 1)}`;

// Weekday x hour grid of expected check-ins. Darker = busier. Numbers are shown in the cells too,
// so the meaning never depends on colour alone.
export default function CrowdHeatmap({ data }) {
  const { hours, days, grid, levels } = data;
  const peak = Math.max(...grid.flat(), 0.1);
  const todayIdx = (new Date().getDay() + 6) % 7;

  return (
    <div className="crowd-wrap" role="region" aria-label="Expected gym crowd by day and hour" tabIndex={0}>
      <table className="crowd">
        <thead>
          <tr>
            <th />
            {hours.map((h) => (
              <th key={h}>{fmtHour(h).replace(" ", "")}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day, r) => (
            <tr key={day} className={r === todayIdx ? "today" : ""}>
              <th scope="row">{day.slice(0, 3)}</th>
              {grid[r].map((v, c) => (
                <td
                  key={c}
                  className={`lvl-${levels[r][c].toLowerCase()}`}
                  style={{ "--heat": Math.min(v / peak, 1) }}
                  title={`${day} ${fmtHour(hours[c])}: about ${v} ${v === 1 ? "person" : "people"} (${levels[r][c]})`}
                >
                  {v >= 0.1 ? v : ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="crowd-legend">
        Expected check-ins per hour. <span className="sw sw-quiet" /> Quiet <span className="sw sw-mod" /> Moderate{" "}
        <span className="sw sw-busy" /> Busy
      </p>
    </div>
  );
}