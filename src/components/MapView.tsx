import MapPanel from './MapPanel'

/**
 * 保留 MapView 以兼容早期引用，内部转发至新的地图面板实现。
 * 未来使用者可以直接引入 MapPanel 获取更丰富的导航体验。
 */
export default function MapView(_props: Record<string, unknown> = {}) {
  return <MapPanel />
}
