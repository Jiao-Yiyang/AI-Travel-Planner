import type { TripPlan } from '../types'

const STORAGE_KEY = 'voyager_saved_trips_v1'

const safeParse = <T>(value: string | null, fallback: T): T => {
  if (!value) return fallback
  try {
    return JSON.parse(value) as T
  } catch (error) {
    console.warn('[storage] parse failed', error)
    return fallback
  }
}

export function loadTrips(): TripPlan[] {
  return safeParse<TripPlan[]>(localStorage.getItem(STORAGE_KEY), [])
}

function persist(trips: TripPlan[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trips))
}

export function upsertTrip(trip: TripPlan): TripPlan[] {
  const trips = loadTrips()
  const existingIndex = trips.findIndex((item) => item.id === trip.id)
  if (existingIndex >= 0) {
    trips.splice(existingIndex, 1, trip)
  } else {
    trips.unshift(trip)
  }
  persist(trips)
  return trips
}

export function deleteTrip(id: string): TripPlan[] {
  const next = loadTrips().filter((trip) => trip.id !== id)
  persist(next)
  return next
}

export function updateTrip(id: string, updates: Partial<TripPlan>): TripPlan[] {
  const trips = loadTrips()
  const index = trips.findIndex((trip) => trip.id === id)
  if (index === -1) return trips
  const current = trips[index]
  trips.splice(index, 1, { ...current, ...updates })
  persist(trips)
  return trips
}

export function clearTrips() {
  localStorage.removeItem(STORAGE_KEY)
}
