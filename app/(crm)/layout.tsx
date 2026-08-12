import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { CRMProvider } from "@/lib/crm-context"
import { Sidebar } from "@/components/sidebar"
import { TopBar } from "@/components/top-bar"

export default async function CRMLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth()
  if (!userId) redirect("/sign-in")

  return (
    <CRMProvider>
      <div className="h-screen flex flex-col overflow-hidden">
        <TopBar />
        <div className="flex-1 flex overflow-hidden">
          <Sidebar />
          <main className="flex-1 flex flex-col overflow-hidden">
            {children}
          </main>
        </div>
      </div>
    </CRMProvider>
  )
}
