import { NextResponse } from 'next/server'
import { z } from 'zod'
import { loginUser, setAuthCookie } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
})

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { email, password } = loginSchema.parse(body)

    // Faz login e obtém token
    const token = await loginUser(email, password)

    // Seta o cookie
    await setAuthCookie(token)

    // Busca dados do usuário
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        tenant: {
          include: {
            subscription: true,
          },
        },
      },
    })

    return NextResponse.json({
      success: true,
      user: {
        id: user!.id,
        email: user!.email,
        name: user!.name,
        tenantId: user!.tenantId,
        tenant: {
          id: user!.tenant.id,
          name: user!.tenant.name,
          status: user!.tenant.status,
        },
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
        { status: 401 }
      )
    }

    return NextResponse.json(
      { error: 'Erro ao fazer login' },
      { status: 500 }
    )
  }
}
