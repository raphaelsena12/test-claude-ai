import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { checkLicense } from '@/lib/license'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    // Verifica licença
    const license = await checkLicense(session.tenantId)

    // Busca histórico de pagamentos
    const payments = await prisma.payment.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    })

    // Busca faturas
    const invoices = await prisma.invoice.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    })

    return NextResponse.json({
      license,
      payments,
      invoices,
    })
  } catch (error) {
    console.error('Subscription fetch error:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar dados da assinatura' },
      { status: 500 }
    )
  }
}
