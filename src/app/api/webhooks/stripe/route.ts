import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe'
import { prisma } from '@/lib/prisma'
import { syncTenantStatus, handlePaymentSuccess, handlePaymentFailed } from '@/lib/license'
import type Stripe from 'stripe'
import type { SubscriptionStatus, PaymentStatus, InvoiceStatus, PlanType, PlanInterval } from '@prisma/client'

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!

// Mapeia status do Stripe para nosso enum
function mapSubscriptionStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  const statusMap: Record<Stripe.Subscription.Status, SubscriptionStatus> = {
    active: 'ACTIVE',
    past_due: 'PAST_DUE',
    canceled: 'CANCELED',
    unpaid: 'UNPAID',
    incomplete: 'INCOMPLETE',
    incomplete_expired: 'INCOMPLETE_EXPIRED',
    trialing: 'TRIALING',
    paused: 'PAUSED',
  }
  return statusMap[status]
}

function mapPaymentStatus(status: string): PaymentStatus {
  const statusMap: Record<string, PaymentStatus> = {
    succeeded: 'SUCCEEDED',
    pending: 'PENDING',
    failed: 'FAILED',
    canceled: 'CANCELED',
    requires_action: 'REQUIRES_ACTION',
    processing: 'PROCESSING',
  }
  return statusMap[status] || 'PENDING'
}

function mapInvoiceStatus(status: Stripe.Invoice.Status | null): InvoiceStatus {
  const statusMap: Record<string, InvoiceStatus> = {
    draft: 'DRAFT',
    open: 'OPEN',
    paid: 'PAID',
    void: 'VOID',
    uncollectible: 'UNCOLLECTIBLE',
  }
  return statusMap[status || 'draft'] || 'DRAFT'
}

function getPlanFromPriceId(priceId: string): PlanType {
  // Mapeia price IDs para planos
  if (priceId.includes('basic')) return 'BASIC'
  if (priceId.includes('pro')) return 'PRO'
  if (priceId.includes('enterprise')) return 'ENTERPRISE'
  return 'BASIC'
}

function getIntervalFromPrice(interval: string): PlanInterval {
  return interval === 'year' ? 'YEARLY' : 'MONTHLY'
}

export async function POST(request: Request) {
  const body = await request.text()
  const headersList = await headers()
  const signature = headersList.get('stripe-signature')

  if (!signature) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch (err) {
    console.error('Webhook signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  // Log do evento para debugging
  await prisma.webhookEvent.create({
    data: {
      stripeEventId: event.id,
      eventType: event.type,
      payload: event.data.object as object,
    },
  })

  try {
    switch (event.type) {
      // ===== CHECKOUT COMPLETED =====
      // Usuário completou o checkout e pagou pela primeira vez
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        await handleCheckoutCompleted(session)
        break
      }

      // ===== SUBSCRIPTION EVENTS =====
      // Assinatura criada
      case 'customer.subscription.created': {
        const subscription = event.data.object as Stripe.Subscription
        await handleSubscriptionCreated(subscription)
        break
      }

      // Assinatura atualizada (upgrade, downgrade, status change)
      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription
        await handleSubscriptionUpdated(subscription)
        break
      }

      // Assinatura deletada/cancelada
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription
        await handleSubscriptionDeleted(subscription)
        break
      }

      // ===== INVOICE EVENTS =====
      // Fatura criada
      case 'invoice.created': {
        const invoice = event.data.object as Stripe.Invoice
        await handleInvoiceCreated(invoice)
        break
      }

      // PAGAMENTO BEM SUCEDIDO - LIBERA O SISTEMA
      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice
        await handleInvoicePaymentSucceeded(invoice)
        break
      }

      // PAGAMENTO FALHOU - PODE SUSPENDER O SISTEMA
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice
        await handleInvoicePaymentFailed(invoice)
        break
      }

      // Fatura finalizada
      case 'invoice.finalized': {
        const invoice = event.data.object as Stripe.Invoice
        await handleInvoiceFinalized(invoice)
        break
      }

      // ===== PAYMENT INTENT EVENTS =====
      case 'payment_intent.succeeded': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent
        await handlePaymentIntentSucceeded(paymentIntent)
        break
      }

      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent
        await handlePaymentIntentFailed(paymentIntent)
        break
      }

      default:
        console.log(`Unhandled event type: ${event.type}`)
    }

    // Marca evento como processado
    await prisma.webhookEvent.update({
      where: { stripeEventId: event.id },
      data: { processed: true },
    })

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Error processing webhook:', error)

    // Salva erro no log
    await prisma.webhookEvent.update({
      where: { stripeEventId: event.id },
      data: {
        processed: false,
        processingError: error instanceof Error ? error.message : 'Unknown error',
      },
    })

    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}

// ===== HANDLERS =====

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const customerId = session.customer as string
  const subscriptionId = session.subscription as string

  // Encontra o tenant pelo customer ID
  const tenant = await prisma.tenant.findUnique({
    where: { stripeCustomerId: customerId },
  })

  if (!tenant) {
    console.error('Tenant not found for customer:', customerId)
    return
  }

  // Busca detalhes da assinatura
  const subscription = await stripe.subscriptions.retrieve(subscriptionId)
  const priceId = subscription.items.data[0].price.id
  const productId = subscription.items.data[0].price.product as string

  // Cria ou atualiza a assinatura no banco
  await prisma.subscription.upsert({
    where: { tenantId: tenant.id },
    create: {
      tenantId: tenant.id,
      stripeSubscriptionId: subscriptionId,
      stripePriceId: priceId,
      stripeProductId: productId,
      status: mapSubscriptionStatus(subscription.status),
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      plan: getPlanFromPriceId(priceId),
      interval: getIntervalFromPrice(subscription.items.data[0].price.recurring?.interval || 'month'),
    },
    update: {
      stripeSubscriptionId: subscriptionId,
      stripePriceId: priceId,
      stripeProductId: productId,
      status: mapSubscriptionStatus(subscription.status),
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      plan: getPlanFromPriceId(priceId),
      interval: getIntervalFromPrice(subscription.items.data[0].price.recurring?.interval || 'month'),
    },
  })

  // Ativa o tenant
  await prisma.tenant.update({
    where: { id: tenant.id },
    data: { status: 'ACTIVE' },
  })
}

async function handleSubscriptionCreated(subscription: Stripe.Subscription) {
  const customerId = subscription.customer as string
  const tenant = await prisma.tenant.findUnique({
    where: { stripeCustomerId: customerId },
  })

  if (!tenant) return

  const priceId = subscription.items.data[0].price.id

  await prisma.subscription.upsert({
    where: { tenantId: tenant.id },
    create: {
      tenantId: tenant.id,
      stripeSubscriptionId: subscription.id,
      stripePriceId: priceId,
      stripeProductId: subscription.items.data[0].price.product as string,
      status: mapSubscriptionStatus(subscription.status),
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      plan: getPlanFromPriceId(priceId),
      interval: getIntervalFromPrice(subscription.items.data[0].price.recurring?.interval || 'month'),
      trialStart: subscription.trial_start ? new Date(subscription.trial_start * 1000) : null,
      trialEnd: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
    },
    update: {
      stripeSubscriptionId: subscription.id,
      stripePriceId: priceId,
      status: mapSubscriptionStatus(subscription.status),
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
    },
  })

  await syncTenantStatus(tenant.id, mapSubscriptionStatus(subscription.status))
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const customerId = subscription.customer as string
  const tenant = await prisma.tenant.findUnique({
    where: { stripeCustomerId: customerId },
  })

  if (!tenant) return

  const priceId = subscription.items.data[0].price.id
  const status = mapSubscriptionStatus(subscription.status)

  await prisma.subscription.update({
    where: { tenantId: tenant.id },
    data: {
      stripePriceId: priceId,
      status,
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      canceledAt: subscription.canceled_at ? new Date(subscription.canceled_at * 1000) : null,
      plan: getPlanFromPriceId(priceId),
      interval: getIntervalFromPrice(subscription.items.data[0].price.recurring?.interval || 'month'),
    },
  })

  // IMPORTANTE: Sincroniza o status do tenant
  await syncTenantStatus(tenant.id, status)
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const customerId = subscription.customer as string
  const tenant = await prisma.tenant.findUnique({
    where: { stripeCustomerId: customerId },
  })

  if (!tenant) return

  await prisma.subscription.update({
    where: { tenantId: tenant.id },
    data: {
      status: 'CANCELED',
      canceledAt: new Date(),
    },
  })

  // Cancela o tenant
  await prisma.tenant.update({
    where: { id: tenant.id },
    data: { status: 'CANCELLED' },
  })
}

async function handleInvoiceCreated(invoice: Stripe.Invoice) {
  if (!invoice.customer) return

  const tenant = await prisma.tenant.findUnique({
    where: { stripeCustomerId: invoice.customer as string },
  })

  if (!tenant) return

  await prisma.invoice.upsert({
    where: { stripeInvoiceId: invoice.id },
    create: {
      tenantId: tenant.id,
      stripeInvoiceId: invoice.id,
      amountDue: invoice.amount_due,
      amountPaid: invoice.amount_paid,
      currency: invoice.currency,
      status: mapInvoiceStatus(invoice.status),
      hostedInvoiceUrl: invoice.hosted_invoice_url,
      invoicePdf: invoice.invoice_pdf,
      periodStart: new Date(invoice.period_start * 1000),
      periodEnd: new Date(invoice.period_end * 1000),
      dueDate: invoice.due_date ? new Date(invoice.due_date * 1000) : null,
    },
    update: {
      amountDue: invoice.amount_due,
      amountPaid: invoice.amount_paid,
      status: mapInvoiceStatus(invoice.status),
    },
  })
}

// PAGAMENTO BEM SUCEDIDO - LIBERA O SISTEMA
async function handleInvoicePaymentSucceeded(invoice: Stripe.Invoice) {
  if (!invoice.customer) return

  const tenant = await prisma.tenant.findUnique({
    where: { stripeCustomerId: invoice.customer as string },
  })

  if (!tenant) return

  // Atualiza a fatura
  await prisma.invoice.update({
    where: { stripeInvoiceId: invoice.id },
    data: {
      status: 'PAID',
      amountPaid: invoice.amount_paid,
      paidAt: new Date(),
    },
  })

  // LIBERA O SISTEMA
  await handlePaymentSuccess(tenant.id)

  console.log(`✅ Pagamento bem sucedido para tenant ${tenant.id} - Sistema liberado`)
}

// PAGAMENTO FALHOU - PODE BLOQUEAR O SISTEMA
async function handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
  if (!invoice.customer) return

  const tenant = await prisma.tenant.findUnique({
    where: { stripeCustomerId: invoice.customer as string },
  })

  if (!tenant) return

  // Atualiza a fatura
  await prisma.invoice.update({
    where: { stripeInvoiceId: invoice.id },
    data: {
      status: 'OPEN',
    },
  })

  // Conta tentativas de pagamento (Stripe envia attempt_count na invoice)
  const attemptCount = invoice.attempt_count || 1

  // Pode suspender o sistema se muitas tentativas falharam
  await handlePaymentFailed(tenant.id, attemptCount)

  console.log(`❌ Pagamento falhou para tenant ${tenant.id} - Tentativa ${attemptCount}`)
}

async function handleInvoiceFinalized(invoice: Stripe.Invoice) {
  if (!invoice.customer) return

  await prisma.invoice.update({
    where: { stripeInvoiceId: invoice.id },
    data: {
      status: mapInvoiceStatus(invoice.status),
      hostedInvoiceUrl: invoice.hosted_invoice_url,
      invoicePdf: invoice.invoice_pdf,
    },
  })
}

async function handlePaymentIntentSucceeded(paymentIntent: Stripe.PaymentIntent) {
  if (!paymentIntent.customer) return

  const tenant = await prisma.tenant.findUnique({
    where: { stripeCustomerId: paymentIntent.customer as string },
  })

  if (!tenant) return

  await prisma.payment.upsert({
    where: { stripePaymentIntentId: paymentIntent.id },
    create: {
      tenantId: tenant.id,
      stripePaymentIntentId: paymentIntent.id,
      stripeInvoiceId: paymentIntent.invoice as string | undefined,
      amount: paymentIntent.amount,
      currency: paymentIntent.currency,
      status: 'SUCCEEDED',
    },
    update: {
      status: 'SUCCEEDED',
    },
  })
}

async function handlePaymentIntentFailed(paymentIntent: Stripe.PaymentIntent) {
  if (!paymentIntent.customer) return

  const tenant = await prisma.tenant.findUnique({
    where: { stripeCustomerId: paymentIntent.customer as string },
  })

  if (!tenant) return

  await prisma.payment.upsert({
    where: { stripePaymentIntentId: paymentIntent.id },
    create: {
      tenantId: tenant.id,
      stripePaymentIntentId: paymentIntent.id,
      stripeInvoiceId: paymentIntent.invoice as string | undefined,
      amount: paymentIntent.amount,
      currency: paymentIntent.currency,
      status: 'FAILED',
      failureCode: paymentIntent.last_payment_error?.code,
      failureMessage: paymentIntent.last_payment_error?.message,
    },
    update: {
      status: 'FAILED',
      failureCode: paymentIntent.last_payment_error?.code,
      failureMessage: paymentIntent.last_payment_error?.message,
    },
  })
}
