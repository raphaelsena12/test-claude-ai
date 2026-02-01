import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createUserWithTenant, createToken, setAuthCookie } from '@/lib/auth'
import { stripe } from '@/lib/stripe'
import { prisma } from '@/lib/prisma'

const signupSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(8, 'A senha deve ter no mínimo 8 caracteres'),
  name: z.string().min(2, 'O nome deve ter no mínimo 2 caracteres'),
  tenantName: z.string().min(2, 'O nome da organização deve ter no mínimo 2 caracteres'),
})

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const data = signupSchema.parse(body)

    // Cria usuário e tenant
    const user = await createUserWithTenant(data)

    // Cria customer no Stripe
    const customer = await stripe.customers.create({
      email: data.email,
      name: data.name,
      metadata: {
        tenantId: user.tenantId,
        userId: user.id,
      },
    })

    // Atualiza tenant com Stripe customer ID
    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: { stripeCustomerId: customer.id },
    })

    // Cria token JWT
    const token = await createToken({
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
    })

    // Seta o cookie
    await setAuthCookie(token)

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        tenantId: user.tenantId,
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 }
      )
    }

    if (error instanceof Error) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Erro ao criar conta' },
      { status: 500 }
    )
  }
}
