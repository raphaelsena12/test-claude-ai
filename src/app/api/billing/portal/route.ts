import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { stripe } from '@/lib/stripe'

export async function POST() {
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

    const tenant = session.tenant

    if (!tenant.stripeCustomerId) {
      return NextResponse.json(
        { error: 'Erro de configuração. Contate o suporte.' },
        { status: 400 }
      )
    }

    // Cria sessão do portal de billing do Stripe
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: tenant.stripeCustomerId,
      return_url: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard`,
    })

    return NextResponse.json({
      url: portalSession.url,
    })
  } catch (error) {
    console.error('Portal error:', error)
    return NextResponse.json(
      { error: 'Erro ao acessar portal de billing' },
      { status: 500 }
    )
  }
}
