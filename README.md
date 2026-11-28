# AI Nutritionist Assistant

A web app that helps nutritionists create meal plans and follow their patients' progress.

## Features

- Patient profiles with goals, allergies, budget and activity level
- Food import from USDA FoodData Central
- Meal plans generated with Gemini, with portions calculated by an optimization solver
- Every plan is validated and must be approved by the nutritionist
- Patients log meals and weight and see their daily plan
- Weekly progress review that suggests calorie changes for approval
- Notifications and email reminders

## Tech stack

- **Frontend:** React, Vite, TypeScript, TanStack Router and Query, Tailwind CSS
- **Backend:** NestJS, TypeScript, PostgreSQL, TypeORM, JWT
- **APIs:** Gemini, USDA FoodData Central, Resend

## Getting started

```powershell
# Backend (http://localhost:4000, API docs at /api/docs)
cd backend
Copy-Item .env.example .env   # add your database URL and API keys
npm install
npm run migration:run
npm run start:dev

# Frontend (http://localhost:3000)
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

## Live demo

- **App:** https://ai-nutritionist-assistant.vercel.app
- **API docs:** https://ai-nutritionist-assistant.vercel.app/api/docs

The backend runs on Render's free plan. UptimeRobot checks it every 5 minutes so it stays awake.

## Demo login

| Role         | Email                      | Password      | What to look at                                      |
| ------------ | -------------------------- | ------------- | ---------------------------------------------------- |
| Nutritionist | `dietitian@example.com`    | `pass1234`    | Dashboard, patients, plans, adaptive reviews         |
| Patient      | `amanuelabera46@gmail.com` | `pass1234`    | Main patient account: plan, meal and weight logging  |
| Patient      | `sara@example.com`         | `patient1234` | 3 weeks of logs; a pending 1,750 → 1,600 kcal review |
| Patient      | `meron@example.com`        | `patient1234` | 5 days of logs; the review defers (too little data)  |
| Patient      | `daniel@example.com`       | `patient1234` | Peanut allergy, no plan yet: generate one live       |

The `@example.com` patients and their data are synthetic.

## Demo data

```powershell
cd backend
npm run seed:demo   # uses DATABASE_URL from backend/.env
```

The seed goes through the real services, so its plans pass the same solver, validation and approval steps as plans
created in the UI. It creates the nutritionist, 26 foods, the three patients above, their meal and weight logs, and
then runs the adaptive review. It is safe to run again: records that already exist are left unchanged.

## Deployment

| Part     | Host   | Notes                                                              |
| -------- | ------ | ------------------------------------------------------------------ |
| Frontend | Vercel | Root directory `frontend`, `VITE_API_URL=/api`                     |
| Backend  | Render | Free web service, defined in `render.yaml`                         |
| Database | Neon   | Free Postgres; set `DATABASE_URL` with `?sslmode=require`          |

Vercel forwards `/api/*` to the Render backend (`frontend/vercel.json`), so the browser sees one site. This keeps the
refresh-token cookie working in every browser, including Safari, without cross-site cookies.

### Scheduled jobs

Monitoring, follow-ups, email delivery and the weekly adaptive review run as NestJS `@Cron` jobs inside the backend.
Render's free plan sleeps after 15 minutes without traffic, which would pause those jobs, so a free
[UptimeRobot](https://uptimerobot.com) monitor calls `/api/health` every 5 minutes to keep the service awake.

The SRS proposed Cloud Run with Cloud Scheduler. Cloud Run scales to zero, so in-process cron jobs would not run there.
Moving to Render lets the same jobs run unchanged. The jobs use database locks and duplicate-prevention keys, so
moving to an external scheduler later only requires an authenticated endpoint that calls the same services.

Job schedules are environment variables (`MONITORING_CRON`, `MONITORING_SUMMARY_CRON`, `EMAIL_WORKER_CRON`). They run
every minute locally and every 15–30 minutes in production, so the Neon database can pause between runs.
`SCHEDULER_ENABLED=false` turns all jobs off.

## Scripts

```powershell
npm run lint        # check code
npm run format      # format code
npm test            # run backend tests
npm run seed:demo   # create demo data (backend)
```
