import L from 'leaflet'
import { MAP_TOWNS, MAP_BOUND_LL, MAP_VIEW } from './data/geography.js'
import { NOANIM } from './demo.js'
import { mapHM, dimCfg } from './data/alerts.js'
export function createMap(host, openAlert) {
  const lm = L.map(host, {
    center: MAP_VIEW.center,
    zoom: MAP_VIEW.zoom,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    minZoom: 8,
    maxZoom: 15,
    zoomControl: false,
    attributionControl: false,
    dragging: false,
    scrollWheelZoom: false,
    doubleClickZoom: false,
    boxZoom: false,
    keyboard: false,
    touchZoom: false,
    tap: false,
    zoomAnimation: !NOANIM,
    fadeAnimation: !NOANIM,
    markerZoomAnimation: !NOANIM,
  })
  /* 高德卫星影像底图 + 路网注记图层（注记层置于影像之上、矢量边界之下） */
  lm.createPane('lblPane')
  lm.getPane('lblPane').style.zIndex = 350
  L.tileLayer('https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}', {
    subdomains: ['1', '2', '3', '4'],
    maxZoom: 18,
    className: 'tile-sat',
  }).addTo(lm)
  L.tileLayer('https://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}', {
    subdomains: ['1', '2', '3', '4'],
    maxZoom: 18,
    className: 'tile-lbl',
    pane: 'lblPane',
  }).addTo(lm)
  const glow = L.polygon(MAP_BOUND_LL, {
    color: '#5CD5FF',
    weight: 11,
    opacity: 0.22,
    fill: false,
    interactive: false,
  }).addTo(lm)
  const region = L.polygon(MAP_BOUND_LL, {
    color: '#5CD5FF',
    weight: 2.6,
    opacity: 1,
    fillColor: '#4FC3FF',
    fillOpacity: 0.1,
    interactive: false,
  }).addTo(lm)
  const towns = L.layerGroup().addTo(lm)
  MAP_TOWNS.forEach((t) => {
    if (t.seat)
      L.marker(t.ll, {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({ className: 'town-ic', html: '<i class="seat-ring"></i>', iconSize: [0, 0] }),
      }).addTo(towns)
    L.circleMarker(t.ll, {
      radius: t.seat ? 4 : 2.4,
      color: 'rgba(200,238,255,.95)',
      weight: 1,
      fillColor: t.seat ? '#FFFFFF' : '#BFE7FF',
      fillOpacity: 0.92,
      interactive: true,
    })
      .bindTooltip(t.n, {
        direction: 'right',
        offset: [6, 0],
        className: 'town-lb' + (t.seat ? ' seat' : ''),
      })
      .addTo(towns)
  })
  const layer = L.layerGroup().addTo(lm)
  const markers = new Map()
  const MARKER_HTML = '<i class="mkbox"><i class="rk"></i><i class="rk d2"></i><i class="dot"></i></i>'
  function renderManual(dim, points) {
    if (points.length === 0) return
    for (const point of points) {
      if (dim !== 'all' && point.category !== dim) continue
      const tip = L.DomUtil.create('div')
      tip.textContent = `${point.label} · 人工维护`
      L.marker([point.lat, point.lng], {
        icon: L.divIcon({
          className: `mk-ic ${point.category} manual`,
          html: MARKER_HTML,
          iconSize: [0, 0],
        }),
        keyboard: false,
        riseOnHover: true,
      })
        .bindTooltip(tip, { direction: 'top', offset: [0, -6], className: 'mk-tip' })
        .addTo(layer)
    }
  }
  function render(dim, alerts, newId, manualPoints) {
    const color = dimCfg(dim).color
    region.setStyle({ color, fillColor: color, fillOpacity: dim === 'all' ? 0.07 : 0.1 })
    glow.setStyle({ color })
    layer.clearLayers()
    markers.clear()
    if (manualPoints) {
      renderManual(dim, manualPoints)
      return
    }
    for (const alert of alerts.slice(0, dim === 'all' ? 16 : 12)) {
      const isNew = alert.uid === newId
      const marker = L.marker(alert.ll, {
        icon: L.divIcon({
          className: `mk-ic ${alert.type.cat}${isNew ? ' new' : ''}`,
          html: MARKER_HTML,
          iconSize: [0, 0],
        }),
        keyboard: false,
        riseOnHover: true,
      })
        .bindTooltip(`${alert.type.name} · ${alert.town.n} · ${mapHM(alert.t)}`, {
          direction: 'top',
          offset: [0, -6],
          className: 'mk-tip',
        })
        .on('click', () => openAlert(alert))
        .addTo(layer)
      markers.set(alert.uid, marker)
      if (isNew) marker.openTooltip()
    }
  }
  return {
    render,
    zoom: (delta) => lm.setZoom(lm.getZoom() + delta),
    destroy: () => lm.remove(),
    highlight(uid) {
      for (const [id, marker] of markers) {
        if (id === uid) marker.openTooltip()
        else marker.closeTooltip()
      }
    },
  }
}
