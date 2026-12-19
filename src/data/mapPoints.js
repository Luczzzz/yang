import { screenMapPoints } from '../../shared/screen-data.ts'
import { screenState } from './screenSync.js'

/* 人工维护的地图展示点位：坐标取维护值，标签固定来自 catalog，不与业务预警关联 */
function coord(values, key, fallback, min, max) {
  const value = values[key]
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : fallback
}

export function resolveMapPoints(overview = screenState.overview) {
  const values = overview?.manualData?.values
  if (!values || typeof values !== 'object' || Array.isArray(values)) return null
  const points = screenMapPoints.flatMap((point, index) => {
    const latKey = `map.points.${index}.lat`
    const lngKey = `map.points.${index}.lng`
    // Only display a point when both coordinates were explicitly maintained; never seed it with demo locations.
    if (typeof values[latKey] !== 'number' || typeof values[lngKey] !== 'number') return []
    return [{
      category: point.category,
      label: point.label,
      lat: coord(values, latKey, point.lat, -90, 90),
      lng: coord(values, lngKey, point.lng, -180, 180),
      manual: true,
    }]
  })
  return points.length ? points : null
}
