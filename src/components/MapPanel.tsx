import { useEffect, useMemo, useRef, useState } from 'react'
import AMapLoader from '@amap/amap-jsapi-loader'
import type { AMap } from '@amap/amap-jsapi-types'
import { useApp } from '../context/AppContext'
import type { GeoPoint, TripActivity } from '../types'
import { geocodeDestination } from '../utils/geocoding'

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
  const hasJsKey = Boolean(mapConfig?.amapJsKey)
  const hasServiceKey = Boolean(mapConfig?.amapServiceKey)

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
      if (hasJsKey) {
        setMapStatus('idle')
        setMapMessage('生成完整行程后将自动定位目的地。')
      }
      return
    }

    if (plan.mapCenter) {
      setCenter(plan.mapCenter)
      setMapStatus(mapReady ? 'ready' : 'loading')
      setMapMessage(null)
      return
    }

    const queryCandidates = Array.from(
      new Set(
        [plan.destinationAddress, plan.destination]
          .map((value) => (typeof value === 'string' ? value.trim() : ''))
          .filter((value): value is string => value.length > 0)
      )
    )

    if (!queryCandidates.length) {
      setMapStatus('error')
      setMapMessage('当前行程未提供明确的目的地名称，无法自动定位。')
      return
    }

  let cancelled = false
  setMapStatus('loading')
  setMapMessage('正在定位目的地…')

  const controller = new AbortController()
  let lastAmapError: string | null = null

    const resolveFromAmap = async (): Promise<GeoPoint | null> => {
      const serviceKey = mapConfig?.amapServiceKey
      if (!serviceKey) return null

      for (const candidate of queryCandidates) {
        try {
          const response = await fetch(
            `https://restapi.amap.com/v3/geocode/geo?address=${encodeURIComponent(candidate)}&key=${serviceKey}`,
            { signal: controller.signal }
          )
          const data = await response.json()
          if (data.status !== '1') {
            lastAmapError = typeof data.info === 'string' ? data.info : '未知错误'
          }
          if (data.status === '1' && Array.isArray(data.geocodes) && data.geocodes.length > 0) {
            const location: string = data.geocodes[0].location
            const [lngStr, latStr] = location.split(',')
            const lat = Number.parseFloat(latStr)
            const lng = Number.parseFloat(lngStr)
            if (Number.isFinite(lat) && Number.isFinite(lng)) {
              if (candidate !== plan.destination) {
                console.info('[map] 使用更精确的地址完成高德定位：', candidate)
              }
              return { lat, lng }
            }
          }
          console.warn('[map] AMap geocode no result', data.info)
        } catch (error) {
          if (controller.signal.aborted) return null
          console.warn('[map] geocode error', error)
          lastAmapError = error instanceof Error ? error.message : '请求失败'
        }
      }

      return null
    }

    const resolveFromFallback = async (): Promise<GeoPoint | null> => {
      const [primary, ...rest] = queryCandidates
      return geocodeDestination(primary, { additionalQueries: rest })
    }

    const run = async () => {
      let fallbackUsed = false
      let point = await resolveFromAmap()
      if (!point) {
        point = await resolveFromFallback()
        if (point) {
          fallbackUsed = true
          if (!hasServiceKey) {
            setMapMessage('使用开放地理数据定位，建议配置高德 Web 服务 Key 获得更精准结果。')
          } else {
            const fallbackNote = lastAmapError
              ? `高德服务暂时不可用（${lastAmapError}），已使用开放地理数据获得大致位置。`
              : '高德服务暂时不可用，已使用开放地理数据获得大致位置。'
            setMapMessage(fallbackNote)
          }
        }
      }

      if (cancelled || controller.signal.aborted) return

      if (point) {
        setCenter(point)
        setMapStatus(mapReady ? 'ready' : 'loading')
        if (!fallbackUsed) {
          setMapMessage(null)
        }
      } else {
        setMapStatus('error')
        const failureMessage = lastAmapError
          ? `无法获取目的地坐标，请检查目的地名称或高德 Web 服务 Key（错误：${lastAmapError}）。`
          : '无法获取目的地坐标，请确认名称或尝试手动选点。'
        setMapMessage(failureMessage)
      }
    }

    run()

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [plan, mapConfig?.amapServiceKey, hasServiceKey, hasJsKey, mapReady])

  useEffect(() => {
    if (!containerRef.current) return

    if (!hasJsKey) {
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
  key: mapConfig.amapJsKey,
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
  }, [mapConfig?.amapJsKey])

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
        {!hasJsKey && (
          <p className="placeholder">在配置页填写高德 Web JS Key 后，即可启用目的地定位与导航。</p>
        )}

        {hasJsKey && isLoading && <p className="placeholder">正在解析目的地位置…</p>}

        {hasJsKey && (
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
                    {plan.destinationAddress && (
                      <p className="map-sidecar__address">{plan.destinationAddress}</p>
                    )}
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

              {hasJsKey && !hasServiceKey && (
                <p className="muted">当前未配置 Web 服务 Key，无法自动定位目的地。</p>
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
