import { CRMProvider } from "@/lib/crm-context"
import { CrmShell } from "@/components/crm-shell"

export default function Home() {
  return (
    <CRMProvider>
      <CrmShell />
    </CRMProvider>
  )
}
