import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { CRMProvider } from "@/lib/crm-context"
import { CrmShell } from "@/components/crm-shell"

export default async function Home() {
  const { userId } = await auth()

  // Anne's version: redirect to sign-in if not authenticated
  if (!userId) {
    redirect("/sign-in")
  }

  return (
    <CRMProvider>
      <CrmShell />
    </CRMProvider>
  )
}
