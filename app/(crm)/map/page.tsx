import { ContactsMap } from "@/components/map/ContactsMap"

export default function MapPage() {
  return (
    <div className="flex-1 flex flex-col overflow-hidden p-6">
      <h1 className="text-2xl font-bold mb-4">Contact Map</h1>
      <div className="flex-1 min-h-0">
        <ContactsMap className="w-full h-full rounded-lg" />
      </div>
    </div>
  )
}
