import { auth } from "@clerk/nextjs/server"
import { CRMProvider } from "@/lib/crm-context"
import { CrmShell } from "@/components/crm-shell"
import { LandingPage } from "@/components/landing-page"

export default async function Home() {
  const { userId } = await auth()

  if (!userId) {
    return <LandingPage />
  }

  return (
    <CRMProvider>
      <CrmShell />
    </CRMProvider>
  )
}
