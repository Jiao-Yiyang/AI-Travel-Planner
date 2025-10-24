import { useEffect, useMemo, useState } from 'react'
import type { GeoPoint, TripPlan } from '../types'
import { useApp } from '../context/AppContext'
import { geocodeDestination } from '../utils/geocoding'
import { fetchWeatherSummary, type WeatherSummary } from '../utils/weather'

interface DestinationIntelCardProps {
  plan: TripPlan
}

type WeatherState = 'idle' | 'loading' | 'ready' | 'error'

const buildStaticMapUrl = (coords: GeoPoint, serviceKey: string) => {
  const lng = coords.lng.toFixed(5)
  const lat = coords.lat.toFixed(5)
  return `https://restapi.amap.com/v3/staticmap?location=${lng},${lat}&zoom=11&size=650*360&markers=mid,,A:${lng},${lat}&key=${serviceKey}`
}

const formatTemperature = (value: number) => {
  if (Number.isNaN(value)) return '--'
  return `${Math.round(value)}°C`
}

const formatProbability = (value: number | null | undefined) => {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—'
  }
  return `${Math.round(value)}%`
}

export default function DestinationIntelCard({ plan }: DestinationIntelCardProps) {
  const { mapConfig } = useApp()
  const [coordinates, setCoordinates] = useState<GeoPoint | null>(plan.mapCenter ?? null)
  const [weather, setWeather] = useState<WeatherSummary | null>(null)
  const [weatherState, setWeatherState] = useState<WeatherState>('idle')
  const [weatherMessage, setWeatherMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const ensureCoordinates = async () => {
      if (plan.mapCenter) {
        setCoordinates(plan.mapCenter)
        return plan.mapCenter
      }

      const primaryQuery = plan.destinationAddress?.trim() ? plan.destinationAddress : plan.destination
      const additionalQueries = plan.destinationAddress?.trim()
        ? [plan.destination]
        : []

      if (!primaryQuery.trim()) {
        if (!cancelled) {
          setCoordinates(null)
        }
        return null
      }

      const geocoded = await geocodeDestination(primaryQuery, { additionalQueries })
      if (!cancelled) {
        setCoordinates(geocoded)
      }
      return geocoded
    }

    const ensureWeather = async (point: GeoPoint | null) => {
      if (!point) {
        setWeatherState('error')
        setWeatherMessage('无法定位目的地坐标，天气信息暂不可用。')
        return
      }

      setWeatherState('loading')
      setWeatherMessage('正在获取目的地天气…')

      const result = await fetchWeatherSummary(point)
      if (cancelled) return

      if (!result) {
        setWeatherState('error')
        setWeatherMessage('天气服务暂不可用。')
        return
      }

      setWeather(result)
      setWeatherState('ready')
      setWeatherMessage(null)
    }

    ensureCoordinates().then((point) => ensureWeather(point))

    return () => {
      cancelled = true
    }
  }, [plan.destination, plan.mapCenter])

  const mapUrl = useMemo(() => {
    if (!mapConfig?.amapServiceKey || !coordinates) return null
    return buildStaticMapUrl(coordinates, mapConfig.amapServiceKey)
  }, [mapConfig?.amapServiceKey, coordinates?.lat, coordinates?.lng])

  const upcomingDays = useMemo(() => {
    if (!weather?.forecast?.length) return []
    return weather.forecast.slice(0, 3)
  }, [weather?.forecast])

  return (
    <section className="card destination-intel">
      <header className="card__header">
        <div>
          <p className="card__eyebrow">目的地概览</p>
          <h3 className="card__title">地图与天气</h3>
          {plan.destinationAddress && (
            <p className="muted destination-intel__address" title={plan.destinationAddress}>
              {plan.destinationAddress}
            </p>
          )}
        </div>
        {weather?.timezone && <span className="muted">时区：{weather.timezone}</span>}
      </header>

      <div className="card__body destination-intel__body">
        <div className="destination-intel__map">
          {mapUrl ? (
            <img src={mapUrl} alt={`${plan.destination} 静态地图`} />
          ) : (
            <p className="placeholder">
              {(() => {
                if (!mapConfig?.amapJsKey) {
                  return '前往“配置”页填写高德 Web JS Key 后可显示目的地地图。'
                }
                if (!mapConfig?.amapServiceKey) {
                  return '当前未配置 Web 服务 Key，无法渲染静态地图示意。'
                }
                return '正在定位目的地地图…'
              })()}
            </p>
          )}
        </div>

        <div className="destination-intel__weather">
          {weatherState === 'loading' && <p className="placeholder">{weatherMessage}</p>}
          {weatherState === 'error' && <p className="placeholder">{weatherMessage ?? '天气信息暂不可用。'}</p>}

          {weatherState === 'ready' && weather && (
            <div className="weather-panel">
              <div className="weather-panel__current">
                <h4>当前天气</h4>
                <div className="weather-panel__current-stats">
                  <span className="weather-temperature">{formatTemperature(weather.currentTemperature)}</span>
                  <span>{weather.currentDescription}</span>
                  {weather.windSpeed !== null && <span>风速 {Math.round(weather.windSpeed)} km/h</span>}
                </div>
              </div>

              <div className="weather-panel__forecast">
                <h4>未来三天预报</h4>
                <ul>
                  {upcomingDays.map((day) => (
                    <li key={day.date}>
                      <span>{day.date}</span>
                      <span>{formatTemperature(day.tempMin)} ~ {formatTemperature(day.tempMax)}</span>
                      <span>降水概率 {formatProbability(day.precipitationChance)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
