import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { CRMProvider } from "@/lib/crm-context"
import { CRMShell } from "@/components/crm-shell"

export default async function CRMLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth()
  if (!userId) redirect("/sign-in")

  return (
    <CRMProvider>
      <CRMShell>{children}</CRMShell>
    </CRMProvider>
  )
}
