import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { prisma } from './prisma'
import bcrypt from 'bcryptjs'
import type { User, Tenant, Subscription } from '@prisma/client'

const JWT_SECRET = new TextEncoder().encode(
  process.env.NEXTAUTH_SECRET || 'your-secret-key'
)

const COOKIE_NAME = 'auth-token'

export interface JWTPayload {
  userId: string
  tenantId: string
  email: string
  role: string
  exp?: number
}

export interface SessionUser {
  id: string
  email: string
  name: string | null
  role: string
  tenantId: string
  tenant: Tenant & {
    subscription: Subscription | null
  }
}

// Create JWT token
export async function createToken(payload: Omit<JWTPayload, 'exp'>): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('7d')
    .setIssuedAt()
    .sign(JWT_SECRET)
}

// Verify JWT token
export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    return payload as unknown as JWTPayload
  } catch {
    return null
  }
}

// Get current session from cookies
export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value

  if (!token) {
    return null
  }

  const payload = await verifyToken(token)
  if (!payload) {
    return null
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: {
      tenant: {
        include: {
          subscription: true,
        },
      },
    },
  })

  if (!user) {
    return null
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tenantId: user.tenantId,
    tenant: user.tenant,
  }
}

// Set auth cookie
export async function setAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  })
}

// Clear auth cookie
export async function clearAuthCookie(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete(COOKIE_NAME)
}

// Hash password
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12)
}

// Verify password
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

// Create new user and tenant (signup)
export async function createUserWithTenant(data: {
  email: string
  password: string
  name: string
  tenantName: string
}): Promise<User> {
  const { email, password, name, tenantName } = data

  // Generate slug from tenant name
  const slug = tenantName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

  // Check if slug exists
  const existingTenant = await prisma.tenant.findUnique({
    where: { slug },
  })

  if (existingTenant) {
    throw new Error('Uma organização com esse nome já existe')
  }

  // Check if email exists
  const existingUser = await prisma.user.findUnique({
    where: { email },
  })

  if (existingUser) {
    throw new Error('Este email já está cadastrado')
  }

  const passwordHash = await hashPassword(password)

  // Create tenant and user in transaction
  const user = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        name: tenantName,
        slug,
        status: 'PENDING', // Aguardando pagamento
      },
    })

    const newUser = await tx.user.create({
      data: {
        email,
        name,
        passwordHash,
        role: 'OWNER',
        tenantId: tenant.id,
      },
    })

    return newUser
  })

  return user
}

// Login user
export async function loginUser(email: string, password: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      tenant: true,
    },
  })

  if (!user) {
    throw new Error('Credenciais inválidas')
  }

  const isValid = await verifyPassword(password, user.passwordHash)
  if (!isValid) {
    throw new Error('Credenciais inválidas')
  }

  const token = await createToken({
    userId: user.id,
    tenantId: user.tenantId,
    email: user.email,
    role: user.role,
  })

  return token
}
