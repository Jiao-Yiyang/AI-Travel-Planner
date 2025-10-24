import type { GeoPoint } from '../types'

export interface WeatherDaySummary {
  date: string
  tempMax: number
  tempMin: number
  precipitationChance: number | null
}

export interface WeatherSummary {
  currentTemperature: number
  currentDescription: string
  windSpeed: number | null
  forecast: WeatherDaySummary[]
  timezone: string
}

const WEATHER_API = 'https://api.open-meteo.com/v1/forecast'

const WEATHER_CODE_MAP: Record<number, string> = {
  0: '晴朗',
  1: '以晴为主',
  2: '局部多云',
  3: '多云',
  45: '有雾',
  48: '霜雾',
  51: '细雨',
  53: '小雨',
  55: '中雨',
  56: '冻毛毛雨',
  57: '冻毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '雨夹雪',
  80: '阵雨',
  81: '阵雨',
  82: '强阵雨',
  85: '阵雪',
  86: '强阵雪',
  95: '雷雨',
  96: '雷雨伴冰雹',
  99: '强雷雨伴冰雹',
}

const getWeatherDescription = (code: number | undefined | null): string => {
  if (typeof code !== 'number') return '天气信息待更新'
  return WEATHER_CODE_MAP[code] ?? '天气多变'
}

export async function fetchWeatherSummary(point: GeoPoint): Promise<WeatherSummary | null> {
  const params = new URLSearchParams({
    latitude: point.lat.toFixed(4),
    longitude: point.lng.toFixed(4),
    current_weather: 'true',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '5',
  })

  try {
    const response = await fetch(`${WEATHER_API}?${params.toString()}`)
    if (!response.ok) {
      throw new Error(`Weather request failed with status ${response.status}`)
    }

    const data = await response.json() as {
      timezone: string
      current_weather?: { temperature: number; weathercode: number; windspeed?: number }
      daily?: {
        time: string[]
        temperature_2m_max: number[]
        temperature_2m_min: number[]
        precipitation_probability_max?: Array<number | null>
      }
    }

    const forecast: WeatherDaySummary[] = []
    const daily = data.daily

    if (daily && Array.isArray(daily.time)) {
      daily.time.forEach((date, index) => {
        forecast.push({
          date,
          tempMax: daily.temperature_2m_max?.[index] ?? NaN,
          tempMin: daily.temperature_2m_min?.[index] ?? NaN,
          precipitationChance: daily.precipitation_probability_max?.[index] ?? null,
        })
      })
    }

    if (!data.current_weather) {
      return {
        currentTemperature: Number.NaN,
        currentDescription: '天气信息暂不可用',
        windSpeed: null,
        forecast,
        timezone: data.timezone,
      }
    }

    return {
      currentTemperature: data.current_weather.temperature,
      currentDescription: getWeatherDescription(data.current_weather.weathercode),
      windSpeed: data.current_weather.windspeed ?? null,
      forecast,
      timezone: data.timezone,
    }
  } catch (error) {
    console.warn('[weather] failed to fetch weather summary', error)
    return null
  }
}
