export interface PlannerRequest {
  destination: string
  startDate: string
  endDate: string
  travelers: number
  budget: number
  interests: string[]
  pace: 'relaxed' | 'balanced' | 'packed'
  notes?: string
  freeformPrompt?: string
  selectedLocation?: DestinationSelection
}

export interface DestinationSelection {
  name: string
  coordinates: GeoPoint
  formattedAddress?: string
  province?: string
  city?: string
  district?: string
}

export interface GeoPoint {
  lat: number
  lng: number
}

export interface TripActivity {
  time?: string
  title: string
  description?: string
  location?: string
  tips?: string
  coordinates?: GeoPoint
}

export interface TripDay {
  date: string
  headline: string
  summary?: string
  activities: TripActivity[]
}

export interface TripPlan {
  id: string
  label?: string
  destination: string
  destinationAddress?: string
  startDate: string
  endDate: string
  travelers: number
  budget: number
  interests: string[]
  pace: 'relaxed' | 'balanced' | 'packed'
  notes?: string
  summary: string
  highlights: string[]
  days: TripDay[]
  mapCenter?: GeoPoint
  tips?: string[]
  createdAt: string
  model?: string
  prompt?: string
  rawText?: string
  favorite?: boolean
}

export interface ModelConfig {
  apiKey: string
}

export interface SupabaseConfig {
  url: string
  anonKey: string
}

export type MapProvider = 'amap'

export interface MapConfig {
  provider: MapProvider
  amapJsKey: string
  amapServiceKey: string
}

export type SpeechProvider = 'xfyun'

export interface SpeechConfig {
  provider: SpeechProvider
  appId: string
  apiKey: string
  apiSecret: string
  accent?: string
}

export interface PlannerResponse {
  plan: TripPlan
  rawText: string
}
