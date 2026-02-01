import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifyToken } from './lib/auth'

// Rotas que não precisam de autenticação
const publicRoutes = [
  '/',
  '/login',
  '/signup',
  '/pricing',
  '/api/auth/login',
  '/api/auth/signup',
  '/api/webhooks/stripe',
]

// Rotas que precisam de autenticação mas não de licença ativa
const authOnlyRoutes = [
  '/billing',
  '/subscription',
  '/api/billing',
  '/api/subscription',
]

// Prefixos de rotas públicas
const publicPrefixes = [
  '/_next',
  '/favicon',
  '/api/webhooks',
]

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Verifica se é rota pública ou prefixo público
  if (
    publicRoutes.includes(pathname) ||
    publicPrefixes.some(prefix => pathname.startsWith(prefix))
  ) {
    return NextResponse.next()
  }

  // Obtém o token do cookie
  const token = request.cookies.get('auth-token')?.value

  if (!token) {
    // Não autenticado, redireciona para login
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('redirect', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Verifica o token
  const payload = await verifyToken(token)
  if (!payload) {
    // Token inválido, redireciona para login
    const response = NextResponse.redirect(new URL('/login', request.url))
    response.cookies.delete('auth-token')
    return response
  }

  // Se é rota que só precisa de auth (sem verificar licença)
  if (authOnlyRoutes.some(route => pathname.startsWith(route))) {
    return NextResponse.next()
  }

  // Para outras rotas protegidas, verifica a licença via API interna
  // A verificação completa é feita no servidor para ter acesso ao banco
  // Aqui apenas passamos os dados do usuário
  const response = NextResponse.next()
  response.headers.set('x-user-id', payload.userId)
  response.headers.set('x-tenant-id', payload.tenantId)
  response.headers.set('x-user-role', payload.role)

  return response
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
}
