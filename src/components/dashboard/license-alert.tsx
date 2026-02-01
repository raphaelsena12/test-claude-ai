"use client"

import Link from "next/link"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { AlertTriangle, CreditCard, XCircle } from "lucide-react"
import type { LicenseCheckResult } from "@/lib/license"

interface LicenseAlertProps {
  license: LicenseCheckResult
}

export function LicenseAlert({ license }: LicenseAlertProps) {
  // Não mostra nada se a licença está OK
  if (license.isValid && license.status === "active") {
    return null
  }

  // Trial - mostra quantos dias restam
  if (license.status === "trial" && license.daysUntilExpiry !== undefined) {
    if (license.daysUntilExpiry > 7) {
      return null // Não mostra se ainda tem mais de 7 dias
    }

    return (
      <Alert className="m-4 border-blue-200 bg-blue-50">
        <AlertTriangle className="h-4 w-4 text-blue-600" />
        <AlertTitle className="text-blue-800">Período de teste</AlertTitle>
        <AlertDescription className="text-blue-700">
          Seu período de teste termina em {license.daysUntilExpiry} dias.{" "}
          <Link href="/pricing" className="font-medium underline">
            Escolha um plano
          </Link>{" "}
          para continuar usando após o trial.
        </AlertDescription>
      </Alert>
    )
  }

  // Pagamento atrasado (período de graça)
  if (license.status === "past_due") {
    return (
      <Alert variant="warning" className="m-4 border-yellow-200 bg-yellow-50">
        <AlertTriangle className="h-4 w-4 text-yellow-600" />
        <AlertTitle className="text-yellow-800">Pagamento pendente</AlertTitle>
        <AlertDescription className="text-yellow-700 flex items-center justify-between">
          <span>
            Houve um problema com seu último pagamento.
            {license.gracePeriodDays !== undefined && (
              <> Você tem {license.gracePeriodDays} dias para regularizar.</>
            )}
          </span>
          <Link href="/billing">
            <Button variant="outline" size="sm" className="ml-4">
              <CreditCard className="mr-2 h-4 w-4" />
              Atualizar pagamento
            </Button>
          </Link>
        </AlertDescription>
      </Alert>
    )
  }

  // Suspenso
  if (license.status === "suspended") {
    return (
      <Alert variant="destructive" className="m-4">
        <XCircle className="h-4 w-4" />
        <AlertTitle>Acesso suspenso</AlertTitle>
        <AlertDescription className="flex items-center justify-between">
          <span>
            Sua assinatura foi suspensa devido a problemas com o pagamento.
            Atualize seu método de pagamento para reativar o acesso.
          </span>
          <Link href="/billing">
            <Button variant="outline" size="sm" className="ml-4 bg-white">
              <CreditCard className="mr-2 h-4 w-4" />
              Reativar
            </Button>
          </Link>
        </AlertDescription>
      </Alert>
    )
  }

  // Cancelado
  if (license.status === "cancelled") {
    return (
      <Alert variant="destructive" className="m-4">
        <XCircle className="h-4 w-4" />
        <AlertTitle>Assinatura cancelada</AlertTitle>
        <AlertDescription className="flex items-center justify-between">
          <span>
            Sua assinatura foi cancelada. Reative para voltar a usar o sistema.
          </span>
          <Link href="/pricing">
            <Button variant="outline" size="sm" className="ml-4 bg-white">
              Reativar
            </Button>
          </Link>
        </AlertDescription>
      </Alert>
    )
  }

  // Pendente (sem assinatura)
  if (license.status === "pending") {
    return (
      <Alert className="m-4 border-blue-200 bg-blue-50">
        <AlertTriangle className="h-4 w-4 text-blue-600" />
        <AlertTitle className="text-blue-800">Complete seu cadastro</AlertTitle>
        <AlertDescription className="text-blue-700">
          Escolha um plano para começar a usar todas as funcionalidades.{" "}
          <Link href="/pricing" className="font-medium underline">
            Ver planos
          </Link>
        </AlertDescription>
      </Alert>
    )
  }

  return null
}
