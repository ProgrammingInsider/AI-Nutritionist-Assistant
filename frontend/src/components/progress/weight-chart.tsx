import type { WeightEntry } from '../../features/patients/patient-progress-api'

export function WeightChart({ entries }: { entries: WeightEntry[] }) {
  const values = entries.map((entry) => entry.weightKg)
  const min = Math.min(...values) - 0.5
  const max = Math.max(...values) + 0.5
  const time = (date: string) => Date.parse(`${date}T00:00:00Z`)
  const first = time(entries[0].recordedDate)
  const last = time(entries[entries.length - 1].recordedDate)
  const points = entries.map((entry) => ({
    entry,
    x: last === first ? 330 : 65 + ((time(entry.recordedDate) - first) / (last - first)) * 535,
    y: 180 - ((entry.weightKg - min) / (max - min)) * 150,
  }))
  return (
    <div className="rounded-lg bg-white p-5">
      <svg
        viewBox="0 0 640 225"
        className="w-full"
        role="img"
        aria-label={`Recorded weight from ${entries[0].recordedDate} to ${entries[entries.length - 1].recordedDate}. Values range from ${Math.min(...values)} to ${Math.max(...values)} kilograms.`}
      >
        {[0, 1, 2].map((index) => {
          const y = 30 + index * 75
          return (
            <g key={index}>
              <line x1="65" y1={y} x2="600" y2={y} stroke="#e2e8f0" />
              <text x="55" y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">
                {(max - (index * (max - min)) / 2).toFixed(1)}
              </text>
            </g>
          )
        })}
        <text x="16" y="15" fontSize="11" fill="#64748b">
          kg
        </text>
        <polyline
          points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
          fill="none"
          stroke="#0f766e"
          strokeWidth="2"
        />
        {points.map(({ entry, x, y }) => (
          <circle key={entry.id} cx={x} cy={y} r="4" fill="#0f766e">
            <title>
              {entry.recordedDate}: {entry.weightKg} kg
            </title>
          </circle>
        ))}
        <text x="65" y="212" fontSize="11" fill="#64748b">
          {entries[0].recordedDate}
        </text>
        <text x="600" y="212" textAnchor="end" fontSize="11" fill="#64748b">
          {entries.length > 1 ? entries[entries.length - 1].recordedDate : ''}
        </text>
      </svg>
      <p className="text-xs text-slate-500">
        {entries.length === 1
          ? 'One entry recorded; more entries are needed to show a trend.'
          : 'Lines connect recorded weights; the table contains the exact values.'}
      </p>
    </div>
  )
}
