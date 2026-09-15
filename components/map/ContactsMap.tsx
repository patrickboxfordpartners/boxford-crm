"use client"

import { useEffect, useState, useCallback } from "react"
import mapboxgl from "mapbox-gl"
import { MapView } from "./MapView"

interface MapDataItem {
  id: string
  name: string
  company: string
  workspace: string
  latitude: number
  longitude: number
  last_activity_at: string | null
  pipeline_stage: string | null
}

interface ContactsMapProps {
  className?: string
}

const STAGE_COLORS = {
  lead: "#3b82f6",
  qualified: "#f59e0b",
  proposal: "#8b5cf6",
  negotiation: "#f97316",
  closed: "#22c55e",
  default: "#6b7280",
}

export function ContactsMap({ className }: ContactsMapProps) {
  const [mapInstance, setMapInstance] = useState<mapboxgl.Map | null>(null)
  const [data, setData] = useState<{ contacts: MapDataItem[]; prospects: MapDataItem[] }>({
    contacts: [],
    prospects: [],
  })
  const [heatmapEnabled, setHeatmapEnabled] = useState(false)
  const [workspace, setWorkspace] = useState<string>("all")
  const [loading, setLoading] = useState(true)
  const [markers, setMarkers] = useState<mapboxgl.Marker[]>([])

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true)
        const params = workspace !== "all" ? `?workspace=${encodeURIComponent(workspace)}` : ""
        const response = await fetch(`/api/map-data${params}`)
        if (!response.ok) throw new Error("Failed to fetch map data")
        const json = await response.json()
        setData(json)
      } catch (error) {
        console.error("Error fetching map data:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [workspace])

  const getStageColor = useCallback((stage: string | null): string => {
    if (!stage) return STAGE_COLORS.default
    const normalized = stage.toLowerCase()
    return STAGE_COLORS[normalized as keyof typeof STAGE_COLORS] || STAGE_COLORS.default
  }, [])

  const createMarkers = useCallback(() => {
    if (!mapInstance) return

    // Clear existing markers
    markers.forEach((marker) => marker.remove())

    const allItems = [...data.contacts, ...data.prospects]
    const newMarkers: mapboxgl.Marker[] = []

    allItems.forEach((item) => {
      const color = getStageColor(item.pipeline_stage)
      const el = document.createElement("div")
      el.className = "map-marker"
      el.style.width = "12px"
      el.style.height = "12px"
      el.style.borderRadius = "50%"
      el.style.backgroundColor = color
      el.style.border = "2px solid white"
      el.style.cursor = "pointer"
      el.style.opacity = heatmapEnabled ? "0.4" : "1"
      el.style.transition = "opacity 0.3s"

      const lastActivity = item.last_activity_at
        ? new Date(item.last_activity_at).toLocaleDateString()
        : "No recent activity"

      const popup = new mapboxgl.Popup({ offset: 15 }).setHTML(`
        <div style="padding: 8px; font-family: system-ui, -apple-system, sans-serif;">
          <div style="font-weight: 600; margin-bottom: 4px;">${item.name}</div>
          <div style="font-size: 0.875rem; color: #666; margin-bottom: 4px;">${item.company || "No company"}</div>
          <div style="font-size: 0.75rem; color: #888;">
            <div>Stage: ${item.pipeline_stage || "None"}</div>
            <div>Last activity: ${lastActivity}</div>
          </div>
        </div>
      `)

      const marker = new mapboxgl.Marker(el)
        .setLngLat([item.longitude, item.latitude])
        .setPopup(popup)
        .addTo(mapInstance)

      newMarkers.push(marker)
    })

    setMarkers(newMarkers)
  }, [mapInstance, data, heatmapEnabled, getStageColor])

  useEffect(() => {
    if (mapInstance) {
      createMarkers()
    }
  }, [createMarkers, mapInstance])

  const toggleHeatmap = useCallback(() => {
    if (!mapInstance) return

    if (heatmapEnabled) {
      if (mapInstance.getLayer("heatmap-layer")) {
        mapInstance.removeLayer("heatmap-layer")
      }
      if (mapInstance.getSource("heatmap-source")) {
        mapInstance.removeSource("heatmap-source")
      }
      setHeatmapEnabled(false)
    } else {
      const allItems = [...data.contacts, ...data.prospects]
      const features = allItems.map((item) => ({
        type: "Feature" as const,
        properties: {},
        geometry: {
          type: "Point" as const,
          coordinates: [item.longitude, item.latitude],
        },
      }))

      mapInstance.addSource("heatmap-source", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features,
        },
      })

      mapInstance.addLayer({
        id: "heatmap-layer",
        type: "heatmap",
        source: "heatmap-source",
        paint: {
          "heatmap-weight": 1,
          "heatmap-intensity": 1,
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0,
            "rgba(33,102,172,0)",
            0.2,
            "rgb(103,169,207)",
            0.4,
            "rgb(209,229,240)",
            0.6,
            "rgb(253,219,199)",
            0.8,
            "rgb(239,138,98)",
            1,
            "rgb(178,24,43)",
          ],
          "heatmap-radius": 30,
          "heatmap-opacity": 0.6,
        },
      })

      setHeatmapEnabled(true)
    }
  }, [mapInstance, heatmapEnabled, data])

  const handleMapLoad = useCallback((map: mapboxgl.Map) => {
    setMapInstance(map)
  }, [])

  return (
    <div className={`relative ${className}`}>
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
        <button
          onClick={toggleHeatmap}
          className="px-3 py-2 text-sm font-medium bg-white rounded-md shadow-md hover:bg-gray-50 transition-colors"
        >
          {heatmapEnabled ? "Hide" : "Show"} Heat Map
        </button>
        <select
          value={workspace}
          onChange={(e) => setWorkspace(e.target.value)}
          className="px-3 py-2 text-sm bg-white rounded-md shadow-md border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">All Workspaces</option>
          <option value="Real Estate">Real Estate</option>
          <option value="Consulting">Consulting</option>
          <option value="Product">Product</option>
          <option value="GravitasIndex">GravitasIndex</option>
        </select>
      </div>

      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/50 backdrop-blur-sm">
          <div className="text-sm text-muted-foreground">Loading map data...</div>
        </div>
      )}

      <MapView className={className} onMapLoad={handleMapLoad} />
    </div>
  )
}
