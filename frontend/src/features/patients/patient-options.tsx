export const ACTIVITY_LEVELS = [
  { value: 'Sedentary', hint: 'little or no exercise' },
  { value: 'Lightly active', hint: 'light exercise 1–3 days/week' },
  { value: 'Moderately active', hint: 'moderate exercise 3–5 days/week' },
  { value: 'Very active', hint: 'hard exercise 6–7 days/week' },
  { value: 'Extra active', hint: 'very hard exercise or a physical job' },
] as const

const SEX_OPTIONS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
] as const

const legacySexLabels: Record<string, string> = { other: 'Other', prefer_not_to_say: 'Prefer not to say' }

function legacyOption(current: string | null | undefined, values: readonly string[], label?: string) {
  return current && !values.includes(current) ? <option value={current}>{label ?? current}</option> : null
}

export function SexSelect({ className, defaultValue = '' }: { className: string; defaultValue?: string | null }) {
  return (
    <select name="sex" className={className} defaultValue={defaultValue ?? ''}>
      <option value="">Not specified</option>
      {SEX_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
      {legacyOption(
        defaultValue,
        SEX_OPTIONS.map((option) => option.value),
        defaultValue ? legacySexLabels[defaultValue] : undefined,
      )}
    </select>
  )
}

export function ActivityLevelSelect({
  className,
  defaultValue = '',
}: {
  className: string
  defaultValue?: string | null
}) {
  return (
    <select name="activityLevel" className={className} defaultValue={defaultValue ?? ''}>
      <option value="">Not specified</option>
      {ACTIVITY_LEVELS.map((level) => (
        <option key={level.value} value={level.value}>
          {level.value} — {level.hint}
        </option>
      ))}
      {legacyOption(
        defaultValue,
        ACTIVITY_LEVELS.map((level) => level.value),
      )}
    </select>
  )
}
