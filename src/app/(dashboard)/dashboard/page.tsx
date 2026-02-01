import { getSession } from "@/lib/auth"
import { checkLicense } from "@/lib/license"
import { redirect } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatDate } from "@/lib/utils"
import Link from "next/link"
import { CreditCard, Users, Settings, BarChart3 } from "lucide-react"

export default async function DashboardPage() {
  const session = await getSession()

  if (!session) {
    redirect("/login")
  }

  const license = await checkLicense(session.tenantId)

  // Se não tem licença válida, redireciona para pricing
  if (!license.isValid && license.status === "pending") {
    redirect("/pricing")
  }

  const subscription = license.subscription

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">
          Bem-vindo de volta, {session.name || session.email}!
        </p>
      </div>

      {/* Status da Assinatura */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Status da Assinatura</CardTitle>
              <CardDescription>
                Organização: {session.tenant.name}
              </CardDescription>
            </div>
            <Badge
              variant={
                license.status === "active"
                  ? "success"
                  : license.status === "trial"
                  ? "secondary"
                  : license.status === "past_due"
                  ? "warning"
                  : "destructive"
              }
            >
              {license.status === "active" && "Ativo"}
              {license.status === "trial" && "Em Trial"}
              {license.status === "past_due" && "Pagamento Pendente"}
              {license.status === "suspended" && "Suspenso"}
              {license.status === "cancelled" && "Cancelado"}
              {license.status === "pending" && "Pendente"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-sm text-muted-foreground">Plano</p>
              <p className="text-lg font-semibold">
                {subscription?.plan || "Nenhum"}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Próxima Cobrança</p>
              <p className="text-lg font-semibold">
                {subscription?.currentPeriodEnd
                  ? formatDate(subscription.currentPeriodEnd)
                  : "-"}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Dias Restantes</p>
              <p className="text-lg font-semibold">
                {license.daysUntilExpiry ?? "-"} dias
              </p>
            </div>
          </div>

          {session.role === "OWNER" && (
            <div className="mt-4 pt-4 border-t">
              <Link href="/billing">
                <Button variant="outline">
                  <CreditCard className="mr-2 h-4 w-4" />
                  Gerenciar Assinatura
                </Button>
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="hover:shadow-md transition-shadow cursor-pointer">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Usuários</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">1</div>
            <p className="text-xs text-muted-foreground">
              de {subscription?.plan === "ENTERPRISE" ? "ilimitados" : subscription?.plan === "PRO" ? "20" : "5"}
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow cursor-pointer">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Relatórios</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">0</div>
            <p className="text-xs text-muted-foreground">este mês</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow cursor-pointer">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Armazenamento</CardTitle>
            <Settings className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">0 GB</div>
            <p className="text-xs text-muted-foreground">
              de {subscription?.plan === "ENTERPRISE" ? "ilimitado" : subscription?.plan === "PRO" ? "50GB" : "10GB"}
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow cursor-pointer">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Faturamento</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">R$ 0</div>
            <p className="text-xs text-muted-foreground">este mês</p>
          </CardContent>
        </Card>
      </div>

      {/* Content placeholder */}
      <Card>
        <CardHeader>
          <CardTitle>Seu Conteúdo</CardTitle>
          <CardDescription>
            Aqui você pode adicionar as funcionalidades específicas do seu SaaS
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 flex items-center justify-center border-2 border-dashed rounded-lg">
            <p className="text-muted-foreground">
              Área de conteúdo do aplicativo
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
