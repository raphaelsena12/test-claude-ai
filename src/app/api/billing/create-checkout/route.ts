import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSession } from '@/lib/auth'
import { stripe, getPriceId, type PlanKey, type IntervalKey } from '@/lib/stripe'
import { prisma } from '@/lib/prisma'

const checkoutSchema = z.object({
  plan: z.enum(['BASIC', 'PRO', 'ENTERPRISE']),
  interval: z.enum(['monthly', 'yearly']),
})

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    // Apenas owner pode gerenciar billing
    if (session.role !== 'OWNER') {
      return NextResponse.json(
        { error: 'Apenas o proprietário pode gerenciar assinaturas' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { plan, interval } = checkoutSchema.parse(body)

    const tenant = session.tenant

    if (!tenant.stripeCustomerId) {
      return NextResponse.json(
        { error: 'Erro de configuração. Contate o suporte.' },
        { status: 400 }
      )
    }

    const priceId = getPriceId(plan as PlanKey, interval as IntervalKey)

    // Cria sessão de checkout no Stripe
    const checkoutSession = await stripe.checkout.sessions.create({
      customer: tenant.stripeCustomerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard?checkout=success`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/pricing?checkout=cancelled`,
      metadata: {
        tenantId: tenant.id,
        userId: session.id,
        plan,
        interval,
      },
      subscription_data: {
        metadata: {
          tenantId: tenant.id,
        },
      },
      // Permite trocar a quantidade se necessário
      allow_promotion_codes: true,
      // Coleta endereço de billing
      billing_address_collection: 'auto',
    })

    return NextResponse.json({
      url: checkoutSession.url,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 }
      )
    }

    console.error('Checkout error:', error)
    return NextResponse.json(
      { error: 'Erro ao criar sessão de checkout' },
      { status: 500 }
    )
  }
}
