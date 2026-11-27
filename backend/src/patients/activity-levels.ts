export const ACTIVITY_LEVELS = [
  'Sedentary',
  'Lightly active',
  'Moderately active',
  'Very active',
  'Extra active',
] as const

export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number]
