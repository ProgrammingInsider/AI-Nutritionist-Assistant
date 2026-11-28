import { MealType } from '../meal-plans/entities/meal-type.enum'
import { PatientSex } from '../patients/entities/patient-sex.enum'

// Synthetic demonstration data only. Nutrient values are approximate per 100 g figures based on
// USDA FoodData Central; prices are illustrative.

type DemoFood = {
  key: string
  name: string
  nutrients: [kcal: number, proteinG: number, carbohydratesG: number, fatG: number, fibreG: number]
  priceUsdPer100g: number
  tags: string[]
}

export const DEMO_FOOD_DESCRIPTION =
  'Demo food: approximate values per 100 g based on USDA FoodData Central. Price is illustrative.'

export const demoFoods: DemoFood[] = [
  {
    key: 'oats',
    name: 'Rolled oats',
    nutrients: [379, 13.2, 67.7, 6.5, 10.1],
    priceUsdPer100g: 0.35,
    tags: ['vegan', 'whole grain'],
  },
  {
    key: 'milk',
    name: 'Milk, 2% fat',
    nutrients: [50, 3.4, 4.9, 1.9, 0],
    priceUsdPer100g: 0.15,
    tags: ['vegetarian', 'dairy'],
  },
  {
    key: 'banana',
    name: 'Banana',
    nutrients: [89, 1.1, 22.8, 0.3, 2.6],
    priceUsdPer100g: 0.25,
    tags: ['vegan', 'fruit'],
  },
  { key: 'apple', name: 'Apple', nutrients: [52, 0.3, 13.8, 0.2, 2.4], priceUsdPer100g: 0.3, tags: ['vegan', 'fruit'] },
  {
    key: 'orange',
    name: 'Orange',
    nutrients: [47, 0.9, 11.8, 0.1, 2.4],
    priceUsdPer100g: 0.3,
    tags: ['vegan', 'fruit'],
  },
  {
    key: 'blueberries',
    name: 'Blueberries',
    nutrients: [57, 0.7, 14.5, 0.3, 2.4],
    priceUsdPer100g: 1.2,
    tags: ['vegan', 'fruit'],
  },
  {
    key: 'egg',
    name: 'Eggs, hard-boiled',
    nutrients: [155, 12.6, 1.1, 10.6, 0],
    priceUsdPer100g: 0.45,
    tags: ['vegetarian', 'egg'],
  },
  {
    key: 'bread',
    name: 'Whole-wheat bread',
    nutrients: [247, 13, 41, 3.4, 7],
    priceUsdPer100g: 0.4,
    tags: ['vegan', 'gluten', 'whole grain'],
  },
  { key: 'avocado', name: 'Avocado', nutrients: [160, 2, 8.5, 14.7, 6.7], priceUsdPer100g: 0.9, tags: ['vegan'] },
  {
    key: 'yogurt',
    name: 'Greek yogurt, plain, nonfat',
    nutrients: [59, 10.2, 3.6, 0.4, 0],
    priceUsdPer100g: 0.6,
    tags: ['vegetarian', 'dairy'],
  },
  {
    key: 'cottage',
    name: 'Cottage cheese, low-fat',
    nutrients: [72, 12.4, 2.7, 1, 0],
    priceUsdPer100g: 0.7,
    tags: ['vegetarian', 'dairy'],
  },
  {
    key: 'chicken',
    name: 'Chicken breast, roasted',
    nutrients: [165, 31, 0, 3.6, 0],
    priceUsdPer100g: 1.1,
    tags: ['poultry'],
  },
  { key: 'salmon', name: 'Salmon, baked', nutrients: [206, 22.1, 0, 12.4, 0], priceUsdPer100g: 2.2, tags: ['fish'] },
  {
    key: 'tofu',
    name: 'Tofu, firm',
    nutrients: [144, 17.3, 2.8, 8.7, 2.3],
    priceUsdPer100g: 0.5,
    tags: ['vegan', 'soy'],
  },
  {
    key: 'lentils',
    name: 'Lentils, cooked',
    nutrients: [116, 9, 20.1, 0.4, 7.9],
    priceUsdPer100g: 0.25,
    tags: ['vegan', 'legume'],
  },
  {
    key: 'chickpeas',
    name: 'Chickpeas, cooked',
    nutrients: [164, 8.9, 27.4, 2.6, 7.6],
    priceUsdPer100g: 0.3,
    tags: ['vegan', 'legume'],
  },
  {
    key: 'rice',
    name: 'Brown rice, cooked',
    nutrients: [123, 2.7, 25.6, 1, 1.6],
    priceUsdPer100g: 0.2,
    tags: ['vegan', 'whole grain'],
  },
  {
    key: 'quinoa',
    name: 'Quinoa, cooked',
    nutrients: [120, 4.4, 21.3, 1.9, 2.8],
    priceUsdPer100g: 0.8,
    tags: ['vegan', 'whole grain'],
  },
  {
    key: 'teff',
    name: 'Teff, cooked',
    nutrients: [101, 3.9, 19.9, 0.7, 2.8],
    priceUsdPer100g: 0.4,
    tags: ['vegan', 'ethiopian', 'whole grain'],
  },
  {
    key: 'pasta',
    name: 'Whole-wheat pasta, cooked',
    nutrients: [149, 5.8, 30, 1.7, 3.9],
    priceUsdPer100g: 0.2,
    tags: ['vegan', 'gluten'],
  },
  {
    key: 'sweetPotato',
    name: 'Sweet potato, baked',
    nutrients: [90, 2, 20.7, 0.2, 3.3],
    priceUsdPer100g: 0.3,
    tags: ['vegan', 'vegetable'],
  },
  {
    key: 'broccoli',
    name: 'Broccoli, steamed',
    nutrients: [35, 2.4, 7.2, 0.4, 3.3],
    priceUsdPer100g: 0.5,
    tags: ['vegan', 'vegetable'],
  },
  {
    key: 'spinach',
    name: 'Spinach',
    nutrients: [23, 2.9, 3.6, 0.4, 2.2],
    priceUsdPer100g: 0.6,
    tags: ['vegan', 'vegetable'],
  },
  {
    key: 'tomato',
    name: 'Tomato',
    nutrients: [18, 0.9, 3.9, 0.2, 1.2],
    priceUsdPer100g: 0.4,
    tags: ['vegan', 'vegetable'],
  },
  {
    key: 'almonds',
    name: 'Almonds',
    nutrients: [579, 21.2, 21.6, 49.9, 12.5],
    priceUsdPer100g: 1.8,
    tags: ['vegan', 'tree nut'],
  },
  {
    key: 'peanutButter',
    name: 'Peanut butter',
    nutrients: [588, 25, 20, 50, 6],
    priceUsdPer100g: 0.7,
    tags: ['vegan', 'peanut'],
  },
]

type DemoMeal = { mealType: MealType; title: string; foods: string[] }

const meal = (mealType: MealType, title: string, ...foods: string[]): DemoMeal => ({ mealType, title, foods })
const { Breakfast, Lunch, Dinner, Snack } = MealType

// A 7-day rotating menu. Portions are not set here: the solver calculates them from the targets.
export const demoWeekMenu: DemoMeal[][] = [
  [
    meal(Breakfast, 'Oats with milk and banana', 'oats', 'milk', 'banana'),
    meal(Lunch, 'Chicken, brown rice and broccoli', 'chicken', 'rice', 'broccoli'),
    meal(Dinner, 'Salmon with sweet potato and spinach', 'salmon', 'sweetPotato', 'spinach'),
    meal(Snack, 'Apple and almonds', 'apple', 'almonds'),
  ],
  [
    meal(Breakfast, 'Eggs on toast with avocado', 'egg', 'bread', 'avocado'),
    meal(Lunch, 'Lentils with rice and spinach', 'lentils', 'rice', 'spinach'),
    meal(Dinner, 'Chicken with quinoa and broccoli', 'chicken', 'quinoa', 'broccoli'),
    meal(Snack, 'Greek yogurt with blueberries', 'yogurt', 'blueberries'),
  ],
  [
    meal(Breakfast, 'Yogurt oat bowl with blueberries', 'yogurt', 'oats', 'blueberries'),
    meal(Lunch, 'Chickpea quinoa salad', 'chickpeas', 'quinoa', 'tomato'),
    meal(Dinner, 'Salmon with rice and broccoli', 'salmon', 'rice', 'broccoli'),
    meal(Snack, 'Banana and almonds', 'banana', 'almonds'),
  ],
  [
    meal(Breakfast, 'Eggs on toast with tomato', 'egg', 'bread', 'tomato'),
    meal(Lunch, 'Chicken with sweet potato and spinach', 'chicken', 'sweetPotato', 'spinach'),
    meal(Dinner, 'Tofu stir-fry with rice', 'tofu', 'rice', 'broccoli'),
    meal(Snack, 'Cottage cheese and apple', 'cottage', 'apple'),
  ],
  [
    meal(Breakfast, 'Oats with milk and blueberries', 'oats', 'milk', 'blueberries'),
    meal(Lunch, 'Lentil stew with teff', 'lentils', 'teff', 'tomato'),
    meal(Dinner, 'Chicken pasta with spinach', 'chicken', 'pasta', 'spinach'),
    meal(Snack, 'Orange and almonds', 'orange', 'almonds'),
  ],
  [
    meal(Breakfast, 'Cottage cheese toast with banana', 'cottage', 'bread', 'banana'),
    meal(Lunch, 'Tofu quinoa bowl', 'tofu', 'quinoa', 'broccoli'),
    meal(Dinner, 'Salmon with sweet potato and tomato', 'salmon', 'sweetPotato', 'tomato'),
    meal(Snack, 'Greek yogurt and apple', 'yogurt', 'apple'),
  ],
  [
    meal(Breakfast, 'Eggs on toast with avocado', 'egg', 'bread', 'avocado'),
    meal(Lunch, 'Chicken with teff and spinach', 'chicken', 'teff', 'spinach'),
    meal(Dinner, 'Chickpea pasta with tomato', 'chickpeas', 'pasta', 'tomato'),
    meal(Snack, 'Banana and almonds', 'banana', 'almonds'),
  ],
]

export type DemoTargets = {
  dailyEnergyKcal: number
  dailyProteinG: number
  dailyFibreG: number
  dailyBudget: number
  currency: 'USD'
}

type DemoPatient = {
  email: string
  displayName: string
  assessment: {
    heightCm: number
    currentWeightKg: number
    dateOfBirth: string
    sex: PatientSex
    goals: string[]
    activityLevel: string
    healthNotes: string
    allergies: string[]
    prohibitedFoods: string[]
    dietaryRestrictions: string[]
    preferences: string[]
    weeklyBudget: number
    mealsPerDay: number
  }
  // Omitted for a patient who has no plan yet, so a plan can be generated live in the demo.
  plan?: { targets: DemoTargets; startedDaysAgo: number }
}

export const demoPatients: DemoPatient[] = [
  {
    // Three weeks of complete logs with a flat weight trend: the adaptive review proposes 1,750 -> 1,600 kcal.
    email: 'sara@example.com',
    displayName: 'Sara Tesfaye',
    assessment: {
      heightCm: 165,
      currentWeightKg: 72.4,
      dateOfBirth: '1991-04-12',
      sex: PatientSex.Female,
      goals: ['Weight loss'],
      activityLevel: 'Lightly active',
      healthNotes: 'Synthetic demo patient. Office worker, walks three times a week.',
      allergies: [],
      prohibitedFoods: [],
      dietaryRestrictions: [],
      preferences: ['Ethiopian dishes', 'Quick breakfasts'],
      weeklyBudget: 105,
      mealsPerDay: 4,
    },
    plan: {
      targets: { dailyEnergyKcal: 1750, dailyProteinG: 95, dailyFibreG: 25, dailyBudget: 15, currency: 'USD' },
      startedDaysAgo: 21,
    },
  },
  {
    // Only a few days of data: the adaptive review defers instead of proposing a change.
    email: 'meron@example.com',
    displayName: 'Meron Haile',
    assessment: {
      heightCm: 170,
      currentWeightKg: 64.8,
      dateOfBirth: '1996-09-03',
      sex: PatientSex.Female,
      goals: ['Maintenance'],
      activityLevel: 'Moderately active',
      healthNotes: 'Synthetic demo patient. Recreational runner.',
      allergies: [],
      prohibitedFoods: [],
      dietaryRestrictions: [],
      preferences: ['High-fibre meals'],
      weeklyBudget: 120,
      mealsPerDay: 4,
    },
    plan: {
      targets: { dailyEnergyKcal: 2000, dailyProteinG: 100, dailyFibreG: 28, dailyBudget: 17, currency: 'USD' },
      startedDaysAgo: 5,
    },
  },
  {
    // New patient with a peanut allergy and no plan yet: use them to generate a plan live.
    email: 'daniel@example.com',
    displayName: 'Daniel Bekele',
    assessment: {
      heightCm: 180,
      currentWeightKg: 68.5,
      dateOfBirth: '1999-01-22',
      sex: PatientSex.Male,
      goals: ['Weight gain'],
      activityLevel: 'Very active',
      healthNotes: 'Synthetic demo patient. Plays football four times a week.',
      allergies: ['Peanut'],
      prohibitedFoods: [],
      dietaryRestrictions: [],
      preferences: ['Rice dishes', 'Chicken'],
      weeklyBudget: 130,
      mealsPerDay: 4,
    },
  },
]
