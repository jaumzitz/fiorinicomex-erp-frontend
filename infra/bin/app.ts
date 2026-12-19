#!/usr/bin/env node
import { App } from 'aws-cdk-lib'
import { DatabaseStack } from '../lib/database-stack'
import { AuthStack } from '../lib/auth-stack'
import { StorageStack } from '../lib/storage-stack'

const app = new App()

// Região fixa (decidido 2026-12-19): América do Sul — São Paulo.
// A conta vem do profile/SSO em uso (CDK_DEFAULT_ACCOUNT).
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'sa-east-1' }

new DatabaseStack(app, 'NetunoErp-Database', {
  env,
  description: 'Netuno ERP — Aurora Serverless v2 (Postgres) + Data API',
})

new StorageStack(app, 'NetunoErp-Storage', {
  env,
  description: 'Netuno ERP — bucket S3 (anexos, logo/ícone da empresa)',
})

new AuthStack(app, 'NetunoErp-Auth', {
  env,
  description: 'Netuno ERP — Cognito (pool interno e pool do portal)',
})
