import { CfnOutput, Duration, RemovalPolicy, Stack, Tags, type StackProps } from 'aws-cdk-lib'
import * as cognito from 'aws-cdk-lib/aws-cognito'
import type { Construct } from 'constructs'

export interface AuthStackProps extends StackProps {
  /**
   * Origens do SPA (sem barra final), ex.: `https://main.xxxx.amplifyapp.com`.
   * Entram em callback (`<origem>/auth/callback`) e logout (`<origem>/login`).
   * Localhost fica sempre incluído por ora, pra não travar o dev local.
   * Preencher quando a stack de hosting existir.
   */
  interno?: { origens?: string[] }
  portal?: { origens?: string[] }
  /**
   * Prefixo do domínio do Hosted UI (`<prefixo>.auth.<região>.amazoncognito.com`).
   * Precisa ser único na região. Vem do contexto (`-c dominioPrefixo=...`) ou
   * destas props. O default abaixo é PLACEHOLDER: troque antes do primeiro deploy.
   */
  dominioPrefixo?: string
}

const LOCALHOST = 'http://localhost:5173'

/**
 * Autenticação do Netuno ERP — dois User Pools isolados (interno e portal),
 * ver docs/06-seguranca.md seções 2.1 a 2.3.
 */
export class AuthStack extends Stack {
  readonly poolInterno: cognito.UserPool
  readonly clientInterno: cognito.UserPoolClient
  readonly poolPortal: cognito.UserPool
  readonly clientPortal: cognito.UserPoolClient

  constructor(scope: Construct, id: string, props?: AuthStackProps) {
    super(scope, id, props)

    const prefixo: string =
      props?.dominioPrefixo ??
      this.node.tryGetContext('dominioPrefixo') ??
      // PLACEHOLDER — não é um valor real; defina via contexto/props.
      'netuno-erp-change-me'

    const poolBase = (nome: string): cognito.UserPoolProps => ({
      userPoolName: nome,
      // Custo: plano LITE (sem recursos pagos; TOTP funciona). Advanced
      // security / threat protection desligado de propósito.
      featurePlan: cognito.FeaturePlan.LITE,
      selfSignUpEnabled: false, // só AdminCreateUser
      signInAliases: { email: true },
      signInCaseSensitive: false,
      autoVerify: { email: true },
      standardAttributes: { email: { required: true, mutable: true } },
      mfa: cognito.Mfa.REQUIRED,
      mfaSecondFactor: { otp: true, sms: false },
      passwordPolicy: {
        minLength: 12,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: false,
        // Sem expiração forçada (NIST 800-63B): tempPasswordValidity
        // só vale para a senha provisória do convite.
        tempPasswordValidity: Duration.days(7),
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    })

    const cliente = (
      pool: cognito.UserPool,
      nome: string,
      origens: string[] | undefined,
      refresh: Duration,
    ) => {
      const todas = [LOCALHOST, ...(origens ?? [])]
      return pool.addClient(nome, {
        userPoolClientName: nome,
        generateSecret: false,
        authFlows: { userSrp: true }, // sem USER_PASSWORD_AUTH; refresh é implícito
        oAuth: {
          flows: { authorizationCodeGrant: true }, // nunca implicit
          scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL],
          callbackUrls: todas.map((o) => `${o}/auth/callback`),
          logoutUrls: todas.map((o) => `${o}/login`),
        },
        supportedIdentityProviders: [cognito.UserPoolClientIdentityProvider.COGNITO],
        preventUserExistenceErrors: true,
        enableTokenRevocation: true,
        accessTokenValidity: Duration.minutes(30),
        idTokenValidity: Duration.minutes(30),
        refreshTokenValidity: refresh,
      })
    }

    // --- Pool interno (admin + desenvolvedor) ---
    this.poolInterno = new cognito.UserPool(this, 'PoolInterno', poolBase('netuno-erp-interno'))
    new cognito.CfnUserPoolGroup(this, 'GrupoAdmin', {
      userPoolId: this.poolInterno.userPoolId,
      groupName: 'admin',
      description: 'Operador/admin da Fiorini',
    })
    new cognito.CfnUserPoolGroup(this, 'GrupoDesenvolvedor', {
      userPoolId: this.poolInterno.userPoolId,
      groupName: 'desenvolvedor',
      description: 'Desenvolvedor (acesso total, ações auditadas)',
    })
    this.clientInterno = cliente(
      this.poolInterno,
      'netuno-erp-interno-spa',
      props?.interno?.origens,
      Duration.days(7),
    )
    this.poolInterno.addDomain('DominioInterno', {
      cognitoDomain: { domainPrefix: `${prefixo}-interno` },
    })

    // --- Pool do portal (clientes; sem grupos) ---
    this.poolPortal = new cognito.UserPool(this, 'PoolPortal', poolBase('netuno-erp-portal'))
    this.clientPortal = cliente(
      this.poolPortal,
      'netuno-erp-portal-spa',
      props?.portal?.origens,
      Duration.days(30),
    )
    this.poolPortal.addDomain('DominioPortal', {
      cognitoDomain: { domainPrefix: `${prefixo}-portal` },
    })

    Tags.of(this).add('projeto', 'netuno-erp')

    new CfnOutput(this, 'PoolInternoId', { value: this.poolInterno.userPoolId })
    new CfnOutput(this, 'PoolInternoClientId', { value: this.clientInterno.userPoolClientId })
    new CfnOutput(this, 'PoolPortalId', { value: this.poolPortal.userPoolId })
    new CfnOutput(this, 'PoolPortalClientId', { value: this.clientPortal.userPoolClientId })
  }
}
