import type { GeoPoint } from '../types'

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const MAPS_CO_URL = 'https://geocode.maps.co/search'

type GeocodeCandidate = { lat?: string; lon?: string; latitude?: string; longitude?: string }

const parseCandidate = (candidate: GeocodeCandidate | null | undefined): GeoPoint | null => {
  if (!candidate) return null
  const lat = candidate.lat ?? candidate.latitude
  const lon = candidate.lon ?? candidate.longitude
  if (typeof lat !== 'string' || typeof lon !== 'string') return null
  const parsedLat = Number.parseFloat(lat)
  const parsedLon = Number.parseFloat(lon)
  if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLon)) return null
  return { lat: parsedLat, lng: parsedLon }
}

const fetchCoordinates = async (url: string): Promise<GeoPoint | null> => {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
    mode: 'cors',
  })

  if (!response.ok) {
    throw new Error(`Geocoding failed: ${response.status}`)
  }

  const data = (await response.json()) as GeocodeCandidate[]
  if (!Array.isArray(data) || data.length === 0) {
    return null
  }

  return parseCandidate(data[0])
}

type GeocodeOptions = {
  additionalQueries?: Array<string | null | undefined>
}

export async function geocodeDestination(query: string, options?: GeocodeOptions): Promise<GeoPoint | null> {
  const candidates = [query, ...(options?.additionalQueries ?? [])]
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item): item is string => item.length > 0)

  const uniqueCandidates = Array.from(new Set(candidates))
  if (!uniqueCandidates.length) {
    return null
  }

  for (const [index, candidate] of uniqueCandidates.entries()) {
    const params = new URLSearchParams({
      format: 'jsonv2',
      limit: '1',
      q: candidate,
      'accept-language': 'zh-CN',
    })

    try {
      const nominatimUrl = `${NOMINATIM_URL}?${params.toString()}`
      const primaryResult = await fetchCoordinates(nominatimUrl)
      if (primaryResult) {
        if (index > 0) {
          console.info('[geocode] 使用备选关键词定位成功：', candidate)
        }
        return primaryResult
      }
    } catch (error) {
      console.warn('[geocode] Nominatim 查询异常，尝试备用服务。', error)
    }

    try {
      const fallbackParams = new URLSearchParams({
        q: candidate,
        limit: '1',
      })
      const fallbackUrl = `${MAPS_CO_URL}?${fallbackParams.toString()}`
      const fallbackResult = await fetchCoordinates(fallbackUrl)
      if (fallbackResult) {
        if (index > 0) {
          console.info('[geocode] 通过备选关键词在备用服务定位成功：', candidate)
        }
        return fallbackResult
      }
    } catch (secondaryError) {
      console.warn('[geocode] 备用服务查询失败', secondaryError)
    }
  }

  return null
}
