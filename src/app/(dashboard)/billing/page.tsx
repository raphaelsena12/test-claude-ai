"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { formatCurrency, formatDate } from "@/lib/utils"
import { CreditCard, ExternalLink, Loader2, Receipt } from "lucide-react"

interface SubscriptionData {
  license: {
    isValid: boolean
    status: string
    subscription: {
      plan: string
      interval: string
      currentPeriodEnd: string
      cancelAtPeriodEnd: boolean
    } | null
    daysUntilExpiry?: number
  }
  payments: Array<{
    id: string
    amount: number
    currency: string
    status: string
    createdAt: string
  }>
  invoices: Array<{
    id: string
    amountDue: number
    amountPaid: number
    status: string
    hostedInvoiceUrl: string | null
    invoicePdf: string | null
    periodStart: string
    periodEnd: string
  }>
}

export default function BillingPage() {
  const [data, setData] = useState<SubscriptionData | null>(null)
  const [loading, setLoading] = useState(true)
  const [portalLoading, setPortalLoading] = useState(false)

  useEffect(() => {
    fetchData()
  }, [])

  async function fetchData() {
    try {
      const res = await fetch("/api/billing/subscription")
      const json = await res.json()
      setData(json)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  async function openBillingPortal() {
    setPortalLoading(true)
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" })
      const json = await res.json()
      if (json.url) {
        window.location.href = json.url
      }
    } catch (err) {
      console.error(err)
    } finally {
      setPortalLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    )
  }

  const subscription = data?.license?.subscription
  const payments = data?.payments || []
  const invoices = data?.invoices || []

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Faturamento</h1>
        <p className="text-muted-foreground">
          Gerencie sua assinatura e métodos de pagamento
        </p>
      </div>

      {/* Plano Atual */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Plano Atual</CardTitle>
              <CardDescription>
                Detalhes da sua assinatura
              </CardDescription>
            </div>
            <Badge
              variant={
                data?.license?.status === "active"
                  ? "success"
                  : data?.license?.status === "trial"
                  ? "secondary"
                  : "destructive"
              }
            >
              {data?.license?.status === "active" && "Ativo"}
              {data?.license?.status === "trial" && "Trial"}
              {data?.license?.status === "past_due" && "Pagamento Pendente"}
              {data?.license?.status === "suspended" && "Suspenso"}
              {data?.license?.status === "cancelled" && "Cancelado"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {subscription ? (
            <>
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <p className="text-sm text-muted-foreground">Plano</p>
                  <p className="text-lg font-semibold">{subscription.plan}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Intervalo</p>
                  <p className="text-lg font-semibold">
                    {subscription.interval === "YEARLY" ? "Anual" : "Mensal"}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Próxima Cobrança</p>
                  <p className="text-lg font-semibold">
                    {formatDate(new Date(subscription.currentPeriodEnd))}
                  </p>
                </div>
              </div>

              {subscription.cancelAtPeriodEnd && (
                <div className="p-4 bg-yellow-50 rounded-lg">
                  <p className="text-yellow-800">
                    Sua assinatura será cancelada em{" "}
                    {formatDate(new Date(subscription.currentPeriodEnd))}
                  </p>
                </div>
              )}

              <Separator />

              <div className="flex gap-4">
                <Button onClick={openBillingPortal} disabled={portalLoading}>
                  {portalLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <CreditCard className="mr-2 h-4 w-4" />
                  Gerenciar no Stripe
                </Button>
              </div>
            </>
          ) : (
            <div className="text-center py-8">
              <p className="text-muted-foreground mb-4">
                Você ainda não tem uma assinatura ativa
              </p>
              <Button asChild>
                <a href="/pricing">Escolher um Plano</a>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Histórico de Faturas */}
      <Card>
        <CardHeader>
          <CardTitle>Histórico de Faturas</CardTitle>
          <CardDescription>
            Suas faturas dos últimos meses
          </CardDescription>
        </CardHeader>
        <CardContent>
          {invoices.length > 0 ? (
            <div className="space-y-4">
              {invoices.map((invoice) => (
                <div
                  key={invoice.id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div className="flex items-center gap-4">
                    <Receipt className="h-8 w-8 text-muted-foreground" />
                    <div>
                      <p className="font-medium">
                        {formatDate(new Date(invoice.periodStart))} -{" "}
                        {formatDate(new Date(invoice.periodEnd))}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatCurrency(invoice.amountDue)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <Badge
                      variant={
                        invoice.status === "PAID"
                          ? "success"
                          : invoice.status === "OPEN"
                          ? "warning"
                          : "secondary"
                      }
                    >
                      {invoice.status === "PAID" && "Pago"}
                      {invoice.status === "OPEN" && "Aberto"}
                      {invoice.status === "DRAFT" && "Rascunho"}
                      {invoice.status === "VOID" && "Cancelado"}
                    </Badge>
                    {invoice.hostedInvoiceUrl && (
                      <Button variant="ghost" size="sm" asChild>
                        <a
                          href={invoice.hostedInvoiceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">
              Nenhuma fatura encontrada
            </p>
          )}
        </CardContent>
      </Card>

      {/* Histórico de Pagamentos */}
      <Card>
        <CardHeader>
          <CardTitle>Histórico de Pagamentos</CardTitle>
          <CardDescription>
            Todas as tentativas de pagamento
          </CardDescription>
        </CardHeader>
        <CardContent>
          {payments.length > 0 ? (
            <div className="space-y-4">
              {payments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div>
                    <p className="font-medium">
                      {formatCurrency(payment.amount)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(new Date(payment.createdAt))}
                    </p>
                  </div>
                  <Badge
                    variant={
                      payment.status === "SUCCEEDED"
                        ? "success"
                        : payment.status === "FAILED"
                        ? "destructive"
                        : "secondary"
                    }
                  >
                    {payment.status === "SUCCEEDED" && "Aprovado"}
                    {payment.status === "FAILED" && "Falhou"}
                    {payment.status === "PENDING" && "Pendente"}
                    {payment.status === "PROCESSING" && "Processando"}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">
              Nenhum pagamento encontrado
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
