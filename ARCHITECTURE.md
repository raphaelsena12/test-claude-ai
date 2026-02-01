# Arquitetura SaaS com Controle de Licenciamento Automático

## Visão Geral

Este é um sistema SaaS multi-tenant com controle de licenciamento automático via pagamento.
O princípio é simples:
- **Pagamento aprovado** = Sistema liberado
- **Pagamento recusado** = Sistema suspenso (após período de graça)

## Stack Tecnológica

- **Frontend**: Next.js 14 (App Router) + TypeScript
- **UI**: shadcn/ui + Tailwind CSS
- **Banco de Dados**: PostgreSQL + Prisma ORM
- **Pagamentos**: Stripe (Subscriptions + Webhooks)
- **Autenticação**: JWT com cookies HTTP-only

## Arquitetura Multi-Tenant

### Separação Lógica

Utilizamos **separação lógica** onde todos os tenants compartilham o mesmo banco de dados,
mas cada registro é isolado por `tenantId`.

```
┌─────────────────────────────────────────────────────────────┐
│                      PostgreSQL Database                     │
├─────────────────────────────────────────────────────────────┤
│  Tenant A (tenantId: abc123)                                │
│    └── Users, Subscription, Payments, Invoices              │
├─────────────────────────────────────────────────────────────┤
│  Tenant B (tenantId: def456)                                │
│    └── Users, Subscription, Payments, Invoices              │
├─────────────────────────────────────────────────────────────┤
│  Tenant C (tenantId: ghi789)                                │
│    └── Users, Subscription, Payments, Invoices              │
└─────────────────────────────────────────────────────────────┘
```

### Modelos de Dados

```
Tenant (1) ──────┬────── (N) User
                 │
                 ├────── (1) Subscription
                 │
                 ├────── (N) Payment
                 │
                 └────── (N) Invoice
```

## Fluxo de Licenciamento

### 1. Novo Usuário se Cadastra

```
┌─────────┐      ┌─────────┐      ┌─────────┐
│ Signup  │ ──── │ Tenant  │ ──── │ Stripe  │
│  Form   │      │ Created │      │Customer │
└─────────┘      │(PENDING)│      │ Created │
                 └─────────┘      └─────────┘
                      │
                      ▼
              Redirect to /pricing
```

### 2. Usuário Escolhe um Plano

```
┌─────────┐      ┌─────────┐      ┌─────────┐
│ Pricing │ ──── │ Stripe  │ ──── │ Payment │
│  Page   │      │Checkout │      │Processed│
└─────────┘      └─────────┘      └─────────┘
                                       │
                                       ▼
                              ┌─────────────────┐
                              │    Webhook:     │
                              │ checkout.session│
                              │   .completed    │
                              └─────────────────┘
                                       │
                                       ▼
                              ┌─────────────────┐
                              │ Tenant Status:  │
                              │    ACTIVE       │
                              └─────────────────┘
```

### 3. Cobrança Mensal Automática

```
┌─────────────────────────────────────────────────────────────┐
│                    Stripe Billing Cycle                      │
└─────────────────────────────────────────────────────────────┘
                           │
           ┌───────────────┴───────────────┐
           ▼                               ▼
    ┌─────────────┐                 ┌─────────────┐
    │   Pagamento │                 │   Pagamento │
    │   Aprovado  │                 │    Falhou   │
    └─────────────┘                 └─────────────┘
           │                               │
           ▼                               ▼
    ┌─────────────┐                 ┌─────────────┐
    │   Webhook:  │                 │   Webhook:  │
    │   invoice.  │                 │   invoice.  │
    │   payment_  │                 │   payment_  │
    │   succeeded │                 │   failed    │
    └─────────────┘                 └─────────────┘
           │                               │
           ▼                               ▼
    ┌─────────────┐                 ┌─────────────┐
    │   Tenant:   │                 │   Stripe    │
    │   ACTIVE    │                 │   Retry     │
    │   Sistema   │                 │ (até 4x em  │
    │   Liberado  │                 │  ~15 dias)  │
    └─────────────┘                 └─────────────┘
                                           │
                                           ▼
                                   ┌─────────────┐
                                   │  Após 3     │
                                   │  tentativas │
                                   │  falhas:    │
                                   │             │
                                   │  Tenant:    │
                                   │  SUSPENDED  │
                                   └─────────────┘
```

## Status do Tenant

| Status      | Descrição                                    | Acesso ao Sistema |
|-------------|----------------------------------------------|-------------------|
| `ACTIVE`    | Pagamento em dia                             | ✅ Liberado       |
| `TRIAL`     | Em período de teste                          | ✅ Liberado       |
| `PENDING`   | Aguardando primeiro pagamento                | ❌ Bloqueado      |
| `SUSPENDED` | Pagamento falhou após período de graça       | ❌ Bloqueado      |
| `CANCELLED` | Assinatura cancelada pelo usuário            | ❌ Bloqueado      |

## Status da Assinatura (Stripe)

| Status              | Descrição                              | Ação                       |
|---------------------|----------------------------------------|----------------------------|
| `ACTIVE`            | Pagamento em dia                       | Tenant ACTIVE              |
| `TRIALING`          | Em trial                               | Tenant TRIAL               |
| `PAST_DUE`          | Pagamento atrasado, em retry           | Período de graça (3 dias)  |
| `UNPAID`            | Todas as tentativas falharam           | Tenant SUSPENDED           |
| `CANCELED`          | Cancelado                              | Tenant CANCELLED           |
| `INCOMPLETE`        | Aguardando primeiro pagamento          | Tenant PENDING             |

## Período de Graça

Quando um pagamento falha, o usuário tem **3 dias de período de graça** para atualizar
seu método de pagamento. Durante esse período:

1. O sistema continua funcionando normalmente
2. Um alerta é exibido pedindo para atualizar o pagamento
3. O Stripe continua tentando cobrar automaticamente

Após o período de graça (ou após 3 tentativas de cobrança falhas), o tenant é suspenso.

## Webhooks do Stripe

Os seguintes webhooks são processados:

### Eventos de Checkout
- `checkout.session.completed` - Primeiro pagamento concluído

### Eventos de Assinatura
- `customer.subscription.created` - Nova assinatura criada
- `customer.subscription.updated` - Assinatura atualizada (upgrade/downgrade)
- `customer.subscription.deleted` - Assinatura cancelada

### Eventos de Fatura (mais importantes para licenciamento)
- `invoice.payment_succeeded` - **LIBERA O SISTEMA**
- `invoice.payment_failed` - **PODE SUSPENDER O SISTEMA**
- `invoice.finalized` - Fatura finalizada

### Eventos de Pagamento
- `payment_intent.succeeded` - Pagamento processado
- `payment_intent.payment_failed` - Pagamento falhou

## Estrutura de Diretórios

```
src/
├── app/
│   ├── (auth)/                    # Rotas de autenticação
│   │   ├── login/
│   │   └── signup/
│   ├── (dashboard)/               # Rotas protegidas
│   │   ├── dashboard/
│   │   └── billing/
│   ├── api/
│   │   ├── auth/                  # APIs de autenticação
│   │   │   ├── login/
│   │   │   ├── signup/
│   │   │   └── logout/
│   │   ├── billing/               # APIs de billing
│   │   │   ├── create-checkout/
│   │   │   ├── portal/
│   │   │   └── subscription/
│   │   └── webhooks/
│   │       └── stripe/            # Webhook do Stripe
│   ├── pricing/
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── dashboard/
│   │   ├── nav.tsx
│   │   ├── license-alert.tsx
│   │   └── subscription-card.tsx
│   └── ui/                        # shadcn/ui components
├── lib/
│   ├── auth.ts                    # Autenticação JWT
│   ├── license.ts                 # Verificação de licença
│   ├── prisma.ts                  # Cliente Prisma
│   ├── stripe.ts                  # Cliente Stripe + planos
│   └── utils.ts                   # Utilitários
└── middleware.ts                  # Proteção de rotas
```

## Configuração

### Variáveis de Ambiente

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/saas_db"

# Auth
NEXTAUTH_SECRET="your-secret-key"
NEXTAUTH_URL="http://localhost:3000"

# Stripe
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

# Stripe Price IDs (criar no dashboard do Stripe)
STRIPE_PRICE_BASIC="price_..."
STRIPE_PRICE_PRO="price_..."
STRIPE_PRICE_ENTERPRISE="price_..."

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### Configuração do Stripe

1. Criar produtos e preços no Dashboard do Stripe
2. Configurar webhook apontando para `/api/webhooks/stripe`
3. Selecionar eventos:
   - `checkout.session.completed`
   - `customer.subscription.*`
   - `invoice.*`
   - `payment_intent.*`

### Rodar o Projeto

```bash
# Instalar dependências
npm install

# Gerar cliente Prisma
npm run db:generate

# Criar tabelas no banco
npm run db:push

# Rodar em desenvolvimento
npm run dev

# Escutar webhooks do Stripe (em outro terminal)
npm run stripe:listen
```

## Segurança

1. **Autenticação**: JWT armazenado em cookie HTTP-only
2. **Multi-tenancy**: Todas as queries filtram por `tenantId`
3. **Webhooks**: Validação de assinatura do Stripe
4. **Roles**: OWNER, ADMIN, MEMBER com permissões diferentes
5. **Middleware**: Proteção de rotas no edge

## Extensibilidade

Para adicionar funcionalidades ao seu SaaS:

1. Criar novos modelos no `prisma/schema.prisma` (sempre com `tenantId`)
2. Criar APIs em `src/app/api/`
3. Criar páginas em `src/app/(dashboard)/`
4. O licenciamento é verificado automaticamente pelo middleware e layout

## Testando o Fluxo

1. Criar conta (tenant status: PENDING)
2. Escolher plano e pagar (usar cartão de teste: 4242 4242 4242 4242)
3. Verificar que tenant ficou ACTIVE
4. No Stripe Dashboard, simular falha de pagamento
5. Verificar alerta de pagamento pendente
6. Simular múltiplas falhas para ver suspensão
