"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { formatDate } from "@/lib/utils"
import { CreditCard, Loader2 } from "lucide-react"
import type { Subscription, Tenant } from "@prisma/client"

interface SubscriptionCardProps {
  tenant: Tenant & {
    subscription: Subscription | null
  }
  isOwner: boolean
}

export function SubscriptionCard({ tenant, isOwner }: SubscriptionCardProps) {
  const [loading, setLoading] = useState(false)
  const subscription = tenant.subscription

  async function handleManageBilling() {
    setLoading(true)
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const getStatusBadge = () => {
    switch (tenant.status) {
      case "ACTIVE":
        return <Badge variant="success">Ativo</Badge>
      case "TRIAL":
        return <Badge variant="secondary">Trial</Badge>
      case "SUSPENDED":
        return <Badge variant="destructive">Suspenso</Badge>
      case "CANCELLED":
        return <Badge variant="destructive">Cancelado</Badge>
      case "PENDING":
        return <Badge variant="warning">Pendente</Badge>
      default:
        return null
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Assinatura</CardTitle>
            <CardDescription>{tenant.name}</CardDescription>
          </div>
          {getStatusBadge()}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {subscription ? (
          <div className="grid gap-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Plano</span>
              <span className="font-medium">{subscription.plan}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Cobrança</span>
              <span className="font-medium">
                {subscription.interval === "YEARLY" ? "Anual" : "Mensal"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Próximo pagamento</span>
              <span className="font-medium">
                {formatDate(subscription.currentPeriodEnd)}
              </span>
            </div>
            {subscription.cancelAtPeriodEnd && (
              <div className="p-2 bg-yellow-50 rounded text-sm text-yellow-800">
                Cancelamento agendado para{" "}
                {formatDate(subscription.currentPeriodEnd)}
              </div>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground">
            Nenhuma assinatura ativa
          </p>
        )}
      </CardContent>
      {isOwner && (
        <CardFooter>
          {subscription ? (
            <Button
              variant="outline"
              onClick={handleManageBilling}
              disabled={loading}
              className="w-full"
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="mr-2 h-4 w-4" />
              )}
              Gerenciar Assinatura
            </Button>
          ) : (
            <Button asChild className="w-full">
              <a href="/pricing">Escolher Plano</a>
            </Button>
          )}
        </CardFooter>
      )}
    </Card>
  )
}
