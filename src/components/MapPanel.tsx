import { useEffect, useMemo, useRef, useState } from 'react'
import AMapLoader from '@amap/amap-jsapi-loader'
import type { AMap } from '@amap/amap-jsapi-types'
import { useApp } from '../context/AppContext'
import type { GeoPoint, TripActivity } from '../types'

type MapStatus = 'idle' | 'loading' | 'ready' | 'error'

const fallbackCenter = { lat: 34.3416, lng: 108.9398 }

const NAV_MODE = 'car'

const buildNavigationUrl = (name: string, coords?: GeoPoint | null) => {
  if (coords) {
    return `https://uri.amap.com/navigation?to=${coords.lng},${coords.lat},${encodeURIComponent(name)}&mode=${NAV_MODE}&policy=1`
  }
  return `https://uri.amap.com/search?keyword=${encodeURIComponent(name)}`
}

const extractActivityPins = (activities: TripActivity[], dayLabel: string) => {
  return activities
    .filter((activity) => Boolean(activity.location || activity.coordinates))
    .map((activity, index) => ({
      id: `${dayLabel}-${index}`,
      title: activity.title,
      location: activity.location,
      coordinates: activity.coordinates ?? null,
    }))
}

const MapPanel = () => {
  const { plan, isLoading, mapConfig } = useApp()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<AMap.Map | null>(null)
  const markerRef = useRef<AMap.Marker | null>(null)
  const amapRef = useRef<AMap | null>(null)
  const [mapStatus, setMapStatus] = useState<MapStatus>('idle')
  const [mapMessage, setMapMessage] = useState<string | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [center, setCenter] = useState<GeoPoint | null>(plan?.mapCenter ?? null)

  const summary = plan?.summary ?? '等待生成后查看目的地亮点。'
  const previewDays = useMemo(() => plan?.days.slice(0, 3) ?? [], [plan])

  const navigationActivities = useMemo(() => {
    if (!plan) return []
    const pins = plan.days.flatMap((day) => extractActivityPins(day.activities ?? [], day.date))
    return pins.slice(0, 5)
  }, [plan])

  useEffect(() => {
    setCenter(plan?.mapCenter ?? null)
  }, [plan?.mapCenter])

  useEffect(() => {
    if (!plan) {
      setCenter(null)
      if (mapConfig?.amapKey) {
        setMapStatus('idle')
        setMapMessage('生成完整行程后将自动定位目的地。')
      }
      return
    }

    if (plan.mapCenter) {
      setMapStatus(mapReady ? 'ready' : 'loading')
      setMapMessage(null)
      return
    }

    if (!mapConfig?.amapKey) {
      setMapStatus('idle')
      setMapMessage('配置高德地图 API Key 后即可自动定位目的地。')
      return
    }

    let cancelled = false
    setMapStatus('loading')
    setMapMessage('正在定位目的地…')

    const controller = new AbortController()
    const fetchGeocode = async () => {
      try {
        const response = await fetch(
          `https://restapi.amap.com/v3/geocode/geo?address=${encodeURIComponent(plan.destination)}&key=${mapConfig.amapKey}`,
          { signal: controller.signal }
        )
        const data = await response.json()
        if (cancelled) return
        if (data.status === '1' && Array.isArray(data.geocodes) && data.geocodes.length > 0) {
          const location: string = data.geocodes[0].location
          const [lngStr, latStr] = location.split(',')
          const lat = Number.parseFloat(latStr)
          const lng = Number.parseFloat(lngStr)
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            setCenter({ lat, lng })
            setMapStatus(mapReady ? 'ready' : 'loading')
            setMapMessage(null)
            return
          }
        }
        throw new Error(data.info || '无法解析目的地坐标')
      } catch (error) {
        if (cancelled || controller.signal.aborted) return
        console.warn('[map] geocode error', error)
        setMapStatus('error')
        setMapMessage('无法获取目的地坐标，请检查目的地名称或稍后重试。')
      }
    }

    fetchGeocode()

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [plan, mapConfig?.amapKey, mapReady])

  useEffect(() => {
    if (!containerRef.current) return

    if (!mapConfig?.amapKey) {
      setMapReady(false)
      setMapStatus('idle')
      if (mapInstanceRef.current) {
        mapInstanceRef.current.destroy()
        mapInstanceRef.current = null
        markerRef.current = null
        amapRef.current = null
      }
      return
    }

    let disposed = false
    setMapStatus('loading')
    setMapMessage('正在加载高德地图…')

    AMapLoader.load({
      key: mapConfig.amapKey,
      version: '2.0',
      plugins: ['AMap.Scale', 'AMap.ToolBar'],
    })
      .then((AMap) => {
        if (disposed) return
        amapRef.current = AMap

        if (mapInstanceRef.current) {
          mapInstanceRef.current.destroy()
          mapInstanceRef.current = null
          markerRef.current = null
        }

        mapInstanceRef.current = new AMap.Map(containerRef.current!, {
          zoom: center ? 12 : 5,
          center: center ? [center.lng, center.lat] : [fallbackCenter.lng, fallbackCenter.lat],
          viewMode: '3D',
        })

        mapInstanceRef.current.addControl(new AMap.Scale())
        mapInstanceRef.current.addControl(new AMap.ToolBar())

        setMapReady(true)
        setMapStatus(center ? 'ready' : 'loading')
        if (!center) {
          setMapMessage('生成行程后可查看目的地地图。')
        } else {
          setMapMessage(null)
        }
      })
      .catch((error) => {
        if (disposed) return
        console.error('[map] failed to load AMap', error)
        setMapReady(false)
        setMapStatus('error')
        setMapMessage('高德地图加载失败，请检查 API Key 配置是否正确。')
      })

    return () => {
      disposed = true
    }
  }, [mapConfig?.amapKey])

  useEffect(() => {
    const map = mapInstanceRef.current
    const AMap = amapRef.current
    if (!map || !AMap) return

    if (!center) {
      if (markerRef.current) {
        map.remove(markerRef.current)
        markerRef.current = null
      }
      map.setZoomAndCenter(5, [fallbackCenter.lng, fallbackCenter.lat])
      return
    }

    map.setZoomAndCenter(12, [center.lng, center.lat])

    if (!markerRef.current) {
      markerRef.current = new AMap.Marker({
        position: [center.lng, center.lat],
        title: plan?.destination ?? '目的地',
      })
      map.add(markerRef.current)
    } else {
      markerRef.current.setPosition([center.lng, center.lat])
    }

    if (plan?.destination) {
      markerRef.current.setLabel({
        direction: 'top',
        content: `<div class="map-marker-label">${plan.destination}</div>`,
      })
    }

    if (mapReady) {
      setMapStatus('ready')
      setMapMessage(null)
    }
  }, [center, plan?.destination, mapReady])

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.destroy()
        mapInstanceRef.current = null
      }
      markerRef.current = null
      amapRef.current = null
    }
  }, [])

  const destinationNavUrl = useMemo(() => {
    if (!plan || !center) return null
    return buildNavigationUrl(plan.destination, center)
  }, [plan, center])

  return (
    <section className="card map-panel">
      <header className="card__header">
        <div>
          <p className="card__eyebrow">目的地概览</p>
          <h2 className="card__title">互动地图</h2>
        </div>
      </header>
      <div className="card__body map-panel__body">
        {!mapConfig?.amapKey && (
          <p className="placeholder">在配置页填写高德地图 Key 后，即可启用目的地定位与导航。</p>
        )}

        {mapConfig?.amapKey && isLoading && <p className="placeholder">正在解析目的地位置…</p>}

        {mapConfig?.amapKey && (
          <div className="map-wrapper">
            <div ref={containerRef} className="map-canvas" role="presentation" aria-label="旅行目的地地图" />
            <div className="map-sidecar">
              {plan ? (
                <>
                  <div className="map-sidecar__header">
                    <h3>{plan.destination}</h3>
                    <p>
                      {plan.startDate} → {plan.endDate} · {plan.travelers} 位旅客
                    </p>
                  </div>
                  <p>{summary}</p>

                  {destinationNavUrl && (
                    <a className="btn ghost" href={destinationNavUrl} target="_blank" rel="noopener noreferrer">
                      在高德地图中导航
                    </a>
                  )}

                  {navigationActivities.length > 0 && (
                    <div className="map-sidecar__list">
                      <h4>亮点打卡推荐</h4>
                      <ul>
                        {navigationActivities.map((item) => (
                          <li key={item.id}>
                            <div>
                              <strong>{item.title}</strong>
                              {item.location && <span>{item.location}</span>}
                            </div>
                            <a
                              className="link-btn"
                              href={buildNavigationUrl(item.location ?? item.title, item.coordinates)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              导航
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="map-sidecar__days">
                    <h4>近期行程预览</h4>
                    <ul>
                      {previewDays.map((day) => (
                        <li key={day.date}>
                          <span>{day.date}</span>
                          <strong>{day.headline}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              ) : (
                <p className="placeholder">生成行程后可查看目的地亮点与打卡推荐。</p>
              )}

              {mapMessage && (
                <p className={`map-status map-status--${mapStatus}`}>
                  {mapMessage}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

export default MapPanel
