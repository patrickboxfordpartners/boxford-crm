"use client"

import { useEffect, useRef } from "react"
import mapboxgl from "mapbox-gl"
import "mapbox-gl/dist/mapbox-gl.css"

interface MapViewProps {
  className?: string
  center?: [number, number]
  zoom?: number
  interactive?: boolean
  onMapLoad?: (map: mapboxgl.Map) => void
}

export function MapView({
  className = "",
  center = [-71.0, 42.9],
  zoom = 8,
  interactive = true,
  onMapLoad,
}: MapViewProps) {
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<mapboxgl.Map | null>(null)

  useEffect(() => {
    if (!mapContainer.current || map.current) return

    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
    if (!token) {
      console.error("NEXT_PUBLIC_MAPBOX_TOKEN is not set")
      return
    }

    mapboxgl.accessToken = token

    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/light-v11",
      center,
      zoom,
      interactive,
    })

    map.current.on("load", () => {
      if (onMapLoad && map.current) {
        onMapLoad(map.current)
      }
    })

    return () => {
      map.current?.remove()
      map.current = null
    }
  }, [center, zoom, interactive, onMapLoad])

  return <div ref={mapContainer} className={className} />
}
