import { createFileRoute } from '@tanstack/react-router'

import { PatientDashboard } from '../../features/dashboard/patient-dashboard'

export const Route = createFileRoute('/_protected/patient/')({ component: PatientDashboardPage })

function PatientDashboardPage() {
  return <PatientDashboard />
}
