import { auth } from "@clerk/nextjs/server"
import { NextRequest, NextResponse } from "next/server"

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { address } = await req.json()
    if (!address) {
      return NextResponse.json({ error: "Address is required" }, { status: 400 })
    }

    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
    if (!token) {
      return NextResponse.json({ error: "Mapbox token not configured" }, { status: 500 })
    }

    const url = `https://api.mapbox.com/search/geocode/v6/forward?q=${encodeURIComponent(address)}&access_token=${token}&limit=1`
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(`Mapbox API error: ${response.statusText}`)
    }

    const data = await response.json()

    if (!data.features || data.features.length === 0) {
      return NextResponse.json({ error: "Address not found" }, { status: 404 })
    }

    const feature = data.features[0]
    const [lng, lat] = feature.geometry.coordinates

    return NextResponse.json({
      lat,
      lng,
      formatted_address: feature.properties.full_address || feature.properties.place_formatted || address,
    })
  } catch (error) {
    console.error("Geocode error:", error)
    return NextResponse.json({ error: "Failed to geocode address" }, { status: 500 })
  }
}
