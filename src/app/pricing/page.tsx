"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Check, Loader2 } from "lucide-react"

const PLANS = {
  BASIC: {
    name: "Basic",
    description: "Para pequenas equipes",
    features: [
      "Até 5 usuários",
      "Suporte por email",
      "10GB de armazenamento",
    ],
    price: {
      monthly: 49,
      yearly: 470,
    },
  },
  PRO: {
    name: "Pro",
    description: "Para equipes em crescimento",
    popular: true,
    features: [
      "Até 20 usuários",
      "Suporte prioritário",
      "50GB de armazenamento",
      "Integrações avançadas",
      "Relatórios personalizados",
    ],
    price: {
      monthly: 99,
      yearly: 950,
    },
  },
  ENTERPRISE: {
    name: "Enterprise",
    description: "Para grandes organizações",
    features: [
      "Usuários ilimitados",
      "Suporte 24/7",
      "Armazenamento ilimitado",
      "API completa",
      "SLA garantido",
      "Onboarding dedicado",
    ],
    price: {
      monthly: 299,
      yearly: 2870,
    },
  },
}

export default function PricingPage() {
  const router = useRouter()
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly")
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null)

  async function handleSelectPlan(plan: string) {
    setLoadingPlan(plan)

    try {
      const res = await fetch("/api/billing/create-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, interval }),
      })

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 401) {
          // Não autenticado, redireciona para login
          router.push("/login?redirect=/pricing")
          return
        }
        throw new Error(data.error || "Erro ao criar checkout")
      }

      // Redireciona para o Stripe Checkout
      window.location.href = data.url
    } catch (err) {
      console.error(err)
      alert("Erro ao processar. Tente novamente.")
    } finally {
      setLoadingPlan(null)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <Link href="/" className="text-2xl font-bold mb-8 inline-block">
            SaaS Platform
          </Link>
          <h1 className="text-4xl font-bold mb-4">Escolha seu plano</h1>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Todos os planos incluem 14 dias de teste grátis.
            Cancele quando quiser.
          </p>
        </div>

        {/* Interval Toggle */}
        <div className="flex justify-center mb-8">
          <Tabs value={interval} onValueChange={(v) => setInterval(v as "monthly" | "yearly")}>
            <TabsList>
              <TabsTrigger value="monthly">Mensal</TabsTrigger>
              <TabsTrigger value="yearly">
                Anual
                <Badge variant="secondary" className="ml-2">2 meses grátis</Badge>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Plans */}
        <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {Object.entries(PLANS).map(([key, plan]) => (
            <Card
              key={key}
              className={`relative ${plan.popular ? "border-primary shadow-lg scale-105" : ""}`}
            >
              {plan.popular && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2">
                  Mais Popular
                </Badge>
              )}
              <CardHeader>
                <CardTitle>{plan.name}</CardTitle>
                <CardDescription>{plan.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="mb-6">
                  <span className="text-4xl font-bold">
                    R$ {plan.price[interval]}
                  </span>
                  <span className="text-muted-foreground">
                    /{interval === "monthly" ? "mês" : "ano"}
                  </span>
                </div>
                <ul className="space-y-3">
                  {plan.features.map((feature, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-green-500" />
                      <span className="text-sm">{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter>
                <Button
                  className="w-full"
                  variant={plan.popular ? "default" : "outline"}
                  onClick={() => handleSelectPlan(key)}
                  disabled={loadingPlan !== null}
                >
                  {loadingPlan === key && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Começar Teste Grátis
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>

        {/* FAQ */}
        <div className="max-w-2xl mx-auto mt-20">
          <h2 className="text-2xl font-bold text-center mb-8">
            Perguntas Frequentes
          </h2>
          <div className="space-y-6">
            <div>
              <h3 className="font-semibold mb-2">
                O que acontece se meu pagamento falhar?
              </h3>
              <p className="text-muted-foreground">
                Você tem 3 dias de período de graça para atualizar seu método de
                pagamento. Durante esse período, o sistema continua funcionando
                normalmente.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">
                Posso mudar de plano depois?
              </h3>
              <p className="text-muted-foreground">
                Sim! Você pode fazer upgrade ou downgrade a qualquer momento
                através do portal de billing. A diferença será calculada
                proporcionalmente.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-2">
                Como funciona o cancelamento?
              </h3>
              <p className="text-muted-foreground">
                Você pode cancelar a qualquer momento. Seu acesso continua até
                o final do período já pago. Não há taxas de cancelamento.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
