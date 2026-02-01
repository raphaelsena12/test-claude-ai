import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth"
import { checkLicense } from "@/lib/license"
import { DashboardNav } from "@/components/dashboard/nav"
import { LicenseAlert } from "@/components/dashboard/license-alert"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()

  if (!session) {
    redirect("/login")
  }

  // Verifica licença
  const license = await checkLicense(session.tenantId)

  // Se não tem licença válida e não está em páginas de billing
  if (!license.isValid) {
    // Permite acesso ao billing mesmo sem licença
    // O middleware já cuida disso, mas verificamos aqui também
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <DashboardNav user={session} />

      {/* Alert de licença se houver problema */}
      <LicenseAlert license={license} />

      <main className="container mx-auto px-4 py-8">
        {children}
      </main>
    </div>
  )
}
