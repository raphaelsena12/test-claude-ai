import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CheckCircle, CreditCard, Shield, Zap } from "lucide-react"

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      {/* Header */}
      <header className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="font-bold text-xl">SaaS Platform</div>
          <nav className="flex gap-4">
            <Link href="/pricing">
              <Button variant="ghost">Preços</Button>
            </Link>
            <Link href="/login">
              <Button variant="ghost">Entrar</Button>
            </Link>
            <Link href="/signup">
              <Button>Começar Grátis</Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-20 text-center">
        <h1 className="text-5xl font-bold tracking-tight mb-6">
          Gerencie seu negócio com{" "}
          <span className="text-primary">simplicidade</span>
        </h1>
        <p className="text-xl text-muted-foreground max-w-2xl mx-auto mb-8">
          Plataforma completa com controle de licenciamento automático.
          Pagamento aprovado = sistema liberado. Simples assim.
        </p>
        <div className="flex gap-4 justify-center">
          <Link href="/signup">
            <Button size="lg">Começar Agora</Button>
          </Link>
          <Link href="/pricing">
            <Button size="lg" variant="outline">Ver Planos</Button>
          </Link>
        </div>
      </section>

      {/* Features */}
      <section className="container mx-auto px-4 py-20">
        <h2 className="text-3xl font-bold text-center mb-12">
          Por que escolher nossa plataforma?
        </h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card>
            <CardHeader>
              <Zap className="h-10 w-10 text-primary mb-2" />
              <CardTitle>Multi-tenant</CardTitle>
              <CardDescription>
                Cada organização tem seus dados isolados e seguros
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <CreditCard className="h-10 w-10 text-primary mb-2" />
              <CardTitle>Pagamento Automático</CardTitle>
              <CardDescription>
                Cobrança recorrente via Stripe. Sem intervenção manual
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <Shield className="h-10 w-10 text-primary mb-2" />
              <CardTitle>Licenciamento Inteligente</CardTitle>
              <CardDescription>
                Sistema liberado automaticamente quando o pagamento é aprovado
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <CheckCircle className="h-10 w-10 text-primary mb-2" />
              <CardTitle>Período de Graça</CardTitle>
              <CardDescription>
                3 dias de tolerância em caso de falha no pagamento
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-gray-50 py-20">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-12">
            Como funciona o licenciamento
          </h2>
          <div className="max-w-3xl mx-auto">
            <div className="space-y-8">
              <div className="flex gap-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
                  <span className="font-bold text-green-600">1</span>
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Pagamento Aprovado</h3>
                  <p className="text-muted-foreground">
                    Quando o Stripe processa seu pagamento com sucesso, nosso sistema
                    recebe uma notificação automática (webhook).
                  </p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
                  <span className="font-bold text-green-600">2</span>
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Sistema Liberado</h3>
                  <p className="text-muted-foreground">
                    O status do seu tenant é atualizado para ACTIVE e você tem
                    acesso completo a todas as funcionalidades do plano contratado.
                  </p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-yellow-100 flex items-center justify-center">
                  <span className="font-bold text-yellow-600">3</span>
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Pagamento Falhou?</h3>
                  <p className="text-muted-foreground">
                    O Stripe tenta novamente automaticamente. Você tem um período de
                    graça de 3 dias para atualizar seu método de pagamento.
                  </p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                  <span className="font-bold text-red-600">4</span>
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Sem Pagamento?</h3>
                  <p className="text-muted-foreground">
                    Após o período de graça, o sistema é suspenso. Basta atualizar
                    o pagamento para reativar instantaneamente.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-12">
        <div className="container mx-auto px-4 text-center text-muted-foreground">
          <p>&copy; 2024 SaaS Platform. Todos os direitos reservados.</p>
        </div>
      </footer>
    </div>
  )
}
