import { useEffect, useRef, useState } from 'react'
import AMapLoader from '@amap/amap-jsapi-loader'
import type { AMap } from '@amap/amap-jsapi-types'
import { useApp } from '../context/AppContext'
import type { DestinationSelection, GeoPoint } from '../types'

const fallbackCenter: GeoPoint = { lat: 34.3416, lng: 108.9398 }

export interface DestinationPickerMapProps {
  value?: DestinationSelection | null
  onSelect: (selection: DestinationSelection | null) => void
}

const DestinationPickerMap = ({ value, onSelect }: DestinationPickerMapProps) => {
  const { mapConfig } = useApp()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<AMap.Map | null>(null)
  const markerRef = useRef<AMap.Marker | null>(null)
  const amapRef = useRef<AMap | null>(null)
  const geocoderRef = useRef<AMap.Geocoder | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!mapConfig?.amapJsKey || !containerRef.current) {
      setStatus('idle')
      setMessage('在“配置”页填写高德 Web JS Key 后即可启用地图选点。')
      return
    }

    let disposed = false
    setStatus('loading')
    setMessage('正在加载地图…')

    AMapLoader.load({
      key: mapConfig.amapJsKey,
      version: '2.0',
      plugins: ['AMap.ToolBar', 'AMap.Scale', 'AMap.Geocoder'],
    })
      .then((AMap) => {
        if (disposed || !containerRef.current) return
        amapRef.current = AMap

        const map = new AMap.Map(containerRef.current, {
          zoom: value?.coordinates ? 12 : 4,
          center: value?.coordinates
            ? [value.coordinates.lng, value.coordinates.lat]
            : [fallbackCenter.lng, fallbackCenter.lat],
          viewMode: '3D',
        })

        map.addControl(new AMap.ToolBar())
        map.addControl(new AMap.Scale())

        mapRef.current = map
        geocoderRef.current = new AMap.Geocoder({ city: '全国' })

        const handleClick = (event: { lnglat: AMap.LngLat }) => {
          const lnglat = event.lnglat
          if (!geocoderRef.current) return

          geocoderRef.current.getAddress(lnglat, (statusCode, result) => {
            if (statusCode !== 'complete' || result.info !== 'OK') {
              setStatus('error')
              setMessage('逆地理编码失败，请重试或放大地图重新选择。')
              return
            }

            const regeocode = result.regeocode
            const component = regeocode?.addressComponent
            const formatted = regeocode?.formattedAddress ?? '自选目的地'

            let cityName: string | undefined
            const rawCity = component?.city
            if (Array.isArray(rawCity)) {
              cityName = rawCity[0]
            } else {
              cityName = rawCity
            }

            const name = cityName || component?.district || component?.province || formatted

            const selection: DestinationSelection = {
              name,
              coordinates: { lat: lnglat.getLat(), lng: lnglat.getLng() },
              formattedAddress: formatted,
              province: component?.province,
              city: cityName,
              district: component?.district,
            }

            setStatus('ready')
            setMessage(null)
            updateMarker(selection.coordinates)
            onSelect(selection)
          })
        }

        map.on('click', handleClick)

        setStatus('ready')
        setMessage(null)

        return () => {
          map.off('click', handleClick)
        }
      })
      .catch((error) => {
        console.error('[destination-picker] failed to load AMap', error)
        if (disposed) return
        setStatus('error')
        setMessage('地图加载失败，请检查 Key 配置或稍后重试。')
      })

    return () => {
      disposed = true
      if (mapRef.current) {
        mapRef.current.destroy()
        mapRef.current = null
      }
      markerRef.current = null
      amapRef.current = null
      geocoderRef.current = null
    }
  }, [mapConfig?.amapJsKey])

  useEffect(() => {
    if (!value || !mapRef.current || !amapRef.current) {
      if (mapRef.current && !value) {
        mapRef.current.setZoomAndCenter(4, [fallbackCenter.lng, fallbackCenter.lat])
        if (markerRef.current) {
          mapRef.current.remove(markerRef.current)
          markerRef.current = null
        }
      }
      return
    }

    updateMarker(value.coordinates)
    mapRef.current.setZoomAndCenter(11, [value.coordinates.lng, value.coordinates.lat])
  }, [value?.coordinates?.lat, value?.coordinates?.lng])

  const updateMarker = (point: GeoPoint) => {
    const AMap = amapRef.current
    if (!AMap || !mapRef.current) return

    if (markerRef.current) {
      markerRef.current.setPosition([point.lng, point.lat])
    } else {
      markerRef.current = new AMap.Marker({ position: [point.lng, point.lat], draggable: false })
      mapRef.current.add(markerRef.current)
    }
  }

  const handleClear = () => {
    if (mapRef.current && markerRef.current) {
      mapRef.current.remove(markerRef.current)
      markerRef.current = null
    }
    onSelect(null)
  }

  if (!mapConfig?.amapJsKey) {
    return (
      <div className="destination-picker">
        <p className="muted">填写高德 Web JS Key 后即可在此地图中选择目的地。</p>
      </div>
    )
  }

  return (
    <div className="destination-picker">
      <div ref={containerRef} className="destination-picker__map" role="presentation" aria-label="目的地选择地图" />
      <div className="destination-picker__footer">
        {value ? (
          <div className="destination-picker__summary">
            <strong>{value.name}</strong>
            <span>{value.formattedAddress || '已选位置'}</span>
            <span>
              ({value.coordinates.lng.toFixed(4)}, {value.coordinates.lat.toFixed(4)})
            </span>
            <button type="button" className="link-btn" onClick={handleClear}>
              清除选择
            </button>
          </div>
        ) : (
          <span className="muted">点击地图选择目的地（可选）。</span>
        )}
        {message && <span className="muted">{message}</span>}
        {status === 'error' && !message && <span className="muted">地图暂不可用，请稍后再试。</span>}
      </div>
    </div>
  )
}

export default DestinationPickerMap
