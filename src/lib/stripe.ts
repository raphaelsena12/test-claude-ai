import Stripe from 'stripe'

if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error('STRIPE_SECRET_KEY is not set')
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2023-10-16',
  typescript: true,
})

// Plan pricing configuration
export const PLANS = {
  BASIC: {
    name: 'Basic',
    description: 'Para pequenas equipes',
    features: [
      'Até 5 usuários',
      'Suporte por email',
      '10GB de armazenamento',
    ],
    price: {
      monthly: {
        amount: 4900, // R$ 49,00
        priceId: process.env.STRIPE_PRICE_BASIC || 'price_basic_monthly',
      },
      yearly: {
        amount: 47000, // R$ 470,00 (2 meses grátis)
        priceId: process.env.STRIPE_PRICE_BASIC_YEARLY || 'price_basic_yearly',
      },
    },
  },
  PRO: {
    name: 'Pro',
    description: 'Para equipes em crescimento',
    features: [
      'Até 20 usuários',
      'Suporte prioritário',
      '50GB de armazenamento',
      'Integrações avançadas',
      'Relatórios personalizados',
    ],
    price: {
      monthly: {
        amount: 9900, // R$ 99,00
        priceId: process.env.STRIPE_PRICE_PRO || 'price_pro_monthly',
      },
      yearly: {
        amount: 95000, // R$ 950,00
        priceId: process.env.STRIPE_PRICE_PRO_YEARLY || 'price_pro_yearly',
      },
    },
  },
  ENTERPRISE: {
    name: 'Enterprise',
    description: 'Para grandes organizações',
    features: [
      'Usuários ilimitados',
      'Suporte 24/7',
      'Armazenamento ilimitado',
      'API completa',
      'SLA garantido',
      'Onboarding dedicado',
    ],
    price: {
      monthly: {
        amount: 29900, // R$ 299,00
        priceId: process.env.STRIPE_PRICE_ENTERPRISE || 'price_enterprise_monthly',
      },
      yearly: {
        amount: 287000, // R$ 2.870,00
        priceId: process.env.STRIPE_PRICE_ENTERPRISE_YEARLY || 'price_enterprise_yearly',
      },
    },
  },
} as const

export type PlanKey = keyof typeof PLANS
export type IntervalKey = 'monthly' | 'yearly'

// Helper to get price ID
export function getPriceId(plan: PlanKey, interval: IntervalKey): string {
  return PLANS[plan].price[interval].priceId
}

// Helper to get price amount
export function getPriceAmount(plan: PlanKey, interval: IntervalKey): number {
  return PLANS[plan].price[interval].amount
}
