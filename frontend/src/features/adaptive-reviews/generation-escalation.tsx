import type { GenerationAttempt } from './adaptive-reviews-api'

export function GenerationEscalation({ reason, attempts }: { reason: string; attempts?: GenerationAttempt[] }) {
  return (
    <div role="alert" className="space-y-3 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-medium">Plan generation escalated</p>
      <p>{reason}</p>
      {attempts?.length ? (
        <ol className="space-y-3">
          {attempts.map((attempt) => {
            const summary = attempt.validationSummary
            const failures = [
              ...(summary?.globalChecks ?? []).filter((check) => check.status !== 'pass').map((check) => check.message),
              ...(summary?.days ?? []).flatMap((day) =>
                day.checks
                  .filter((check) => check.status !== 'pass')
                  .map((check) => `Day ${day.dayNumber}: ${check.message}`),
              ),
            ]
            return (
              <li key={attempt.attempt} className="rounded-lg border border-amber-200 p-3">
                <p className="font-medium">Attempt {attempt.attempt}</p>
                <p className="mt-1 whitespace-pre-wrap break-words">{attempt.reason}</p>
                {failures.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {failures.map((message, index) => (
                      <li key={index}>{message}</li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ol>
      ) : (
        <p>No individual attempt details were returned.</p>
      )}
      <p>The proposal remains pending. No replacement plan was activated.</p>
    </div>
  )
}
