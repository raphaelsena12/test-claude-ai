import { prisma } from './prisma'
import type { Tenant, Subscription, SubscriptionStatus, TenantStatus } from '@prisma/client'

// Status de assinatura que permitem acesso ao sistema
const ACTIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  'ACTIVE',
  'TRIALING',
]

// Status de tenant que permitem acesso ao sistema
const ACTIVE_TENANT_STATUSES: TenantStatus[] = [
  'ACTIVE',
  'TRIAL',
]

export interface LicenseCheckResult {
  isValid: boolean
  reason?: string
  status: 'active' | 'suspended' | 'cancelled' | 'pending' | 'past_due' | 'trial'
  subscription?: Subscription | null
  tenant?: Tenant
  daysUntilExpiry?: number
  gracePeriodDays?: number
}

/**
 * Verifica se um tenant tem uma licença válida
 * Esta é a função principal que determina se o usuário pode acessar o sistema
 */
export async function checkLicense(tenantId: string): Promise<LicenseCheckResult> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      subscription: true,
    },
  })

  if (!tenant) {
    return {
      isValid: false,
      reason: 'Organização não encontrada',
      status: 'cancelled',
    }
  }

  // Se o tenant está suspenso ou cancelado, bloqueia imediatamente
  if (tenant.status === 'SUSPENDED') {
    return {
      isValid: false,
      reason: 'Sua assinatura foi suspensa devido a problemas com o pagamento. Por favor, atualize seu método de pagamento.',
      status: 'suspended',
      tenant,
      subscription: tenant.subscription,
    }
  }

  if (tenant.status === 'CANCELLED') {
    return {
      isValid: false,
      reason: 'Sua assinatura foi cancelada. Reative para continuar usando o sistema.',
      status: 'cancelled',
      tenant,
      subscription: tenant.subscription,
    }
  }

  // Se está pendente (aguardando primeiro pagamento)
  if (tenant.status === 'PENDING') {
    return {
      isValid: false,
      reason: 'Complete o cadastro escolhendo um plano para começar a usar o sistema.',
      status: 'pending',
      tenant,
      subscription: tenant.subscription,
    }
  }

  // Se está em trial
  if (tenant.status === 'TRIAL') {
    const subscription = tenant.subscription
    if (subscription?.trialEnd) {
      const daysUntilExpiry = Math.ceil(
        (subscription.trialEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      )

      if (daysUntilExpiry <= 0) {
        // Trial expirou, precisa pagar
        return {
          isValid: false,
          reason: 'Seu período de teste expirou. Escolha um plano para continuar.',
          status: 'pending',
          tenant,
          subscription,
          daysUntilExpiry: 0,
        }
      }

      return {
        isValid: true,
        status: 'trial',
        tenant,
        subscription,
        daysUntilExpiry,
      }
    }
  }

  // Verifica a assinatura
  const subscription = tenant.subscription
  if (!subscription) {
    return {
      isValid: false,
      reason: 'Nenhuma assinatura encontrada. Escolha um plano para começar.',
      status: 'pending',
      tenant,
    }
  }

  // Verifica status da assinatura
  if (ACTIVE_SUBSCRIPTION_STATUSES.includes(subscription.status)) {
    // Calcula dias até o fim do período atual
    const daysUntilExpiry = Math.ceil(
      (subscription.currentPeriodEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    )

    return {
      isValid: true,
      status: subscription.status === 'TRIALING' ? 'trial' : 'active',
      tenant,
      subscription,
      daysUntilExpiry,
    }
  }

  // PAST_DUE - pagamento atrasado, mas ainda em retry
  // Damos um período de graça de 3 dias
  if (subscription.status === 'PAST_DUE') {
    const gracePeriodDays = 3
    const daysSincePeriodEnd = Math.ceil(
      (Date.now() - subscription.currentPeriodEnd.getTime()) / (1000 * 60 * 60 * 24)
    )

    if (daysSincePeriodEnd <= gracePeriodDays) {
      return {
        isValid: true,
        reason: 'Houve um problema com seu pagamento. Por favor, atualize seu método de pagamento.',
        status: 'past_due',
        tenant,
        subscription,
        gracePeriodDays: gracePeriodDays - daysSincePeriodEnd,
      }
    }

    // Período de graça expirou
    return {
      isValid: false,
      reason: 'Sua assinatura foi suspensa devido a problemas com o pagamento.',
      status: 'suspended',
      tenant,
      subscription,
    }
  }

  // Outros status (CANCELED, UNPAID, etc)
  return {
    isValid: false,
    reason: 'Sua assinatura não está ativa. Por favor, reative para continuar.',
    status: 'cancelled',
    tenant,
    subscription,
  }
}

/**
 * Atualiza o status do tenant baseado no status da assinatura
 * Chamado pelos webhooks do Stripe
 */
export async function syncTenantStatus(
  tenantId: string,
  subscriptionStatus: SubscriptionStatus
): Promise<void> {
  let tenantStatus: TenantStatus

  switch (subscriptionStatus) {
    case 'ACTIVE':
      tenantStatus = 'ACTIVE'
      break
    case 'TRIALING':
      tenantStatus = 'TRIAL'
      break
    case 'PAST_DUE':
      // Mantém como ativo durante o período de graça
      tenantStatus = 'ACTIVE'
      break
    case 'UNPAID':
    case 'INCOMPLETE_EXPIRED':
      tenantStatus = 'SUSPENDED'
      break
    case 'CANCELED':
      tenantStatus = 'CANCELLED'
      break
    case 'INCOMPLETE':
      tenantStatus = 'PENDING'
      break
    case 'PAUSED':
      tenantStatus = 'SUSPENDED'
      break
    default:
      tenantStatus = 'PENDING'
  }

  await prisma.tenant.update({
    where: { id: tenantId },
    data: { status: tenantStatus },
  })
}

/**
 * Verifica se o pagamento mensal foi bem sucedido
 * Chamado pelo webhook invoice.payment_succeeded
 */
export async function handlePaymentSuccess(tenantId: string): Promise<void> {
  await prisma.tenant.update({
    where: { id: tenantId },
    data: { status: 'ACTIVE' },
  })
}

/**
 * Verifica se o pagamento mensal falhou
 * Chamado pelo webhook invoice.payment_failed
 */
export async function handlePaymentFailed(
  tenantId: string,
  attemptCount: number
): Promise<void> {
  // Stripe tenta cobrar várias vezes antes de cancelar
  // Normalmente: tentativa 1, +3 dias, +5 dias, +7 dias = ~15 dias total

  if (attemptCount >= 3) {
    // Muitas tentativas falharam, suspende o tenant
    await prisma.tenant.update({
      where: { id: tenantId },
      data: { status: 'SUSPENDED' },
    })
  }
  // Se for a primeira ou segunda tentativa, mantém o status atual
  // O Stripe continuará tentando
}
