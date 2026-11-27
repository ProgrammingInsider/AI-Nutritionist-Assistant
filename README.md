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

## Demo login

| Role         | Email                   | Password   |
| ------------ | ----------------------- | ---------- |
| Nutritionist | `dietitian@example.com` | `pass1234` |

The account is created on startup when `SEED_DEMO_USERS=true`.

## Scripts

```powershell
npm run lint     # check code
npm run format   # format code
npm test         # run backend tests
```
