import type { GeoPoint } from '../types'

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'

export async function geocodeDestination(query: string): Promise<GeoPoint | null> {
  if (!query.trim()) return null

  const url = `${NOMINATIM_URL}?format=json&limit=1&q=${encodeURIComponent(query)}`

  try {
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'VoyagerStudio/1.0 (https://github.com/Jiao-Yiyang/AI-Travel-Planner)'
      }
    })

    if (!response.ok) {
      throw new Error(`Geocoding failed: ${response.status}`)
    }

    const data = (await response.json()) as Array<{ lat: string; lon: string }>
    if (!data.length) return null

    return {
      lat: parseFloat(data[0].lat),
      lng: parseFloat(data[0].lon)
    }
  } catch (error) {
    console.warn('[geocode] Failed to geocode destination', error)
    return null
  }
}
