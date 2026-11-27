import { createFileRoute } from '@tanstack/react-router'

import { NutritionistDashboard } from '../../features/dashboard/nutritionist-dashboard'

export const Route = createFileRoute('/_protected/nutritionist/')({ component: NutritionistDashboardPage })

function NutritionistDashboardPage() {
  return <NutritionistDashboard />
}
