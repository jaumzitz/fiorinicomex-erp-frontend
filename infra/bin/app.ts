#!/usr/bin/env node
import { App } from 'aws-cdk-lib'
import { DatabaseStack } from '../lib/database-stack'
import { StorageStack } from '../lib/storage-stack'

const app = new App()

new DatabaseStack(app, 'NetunoErp-Database', {
  description: 'Netuno ERP — Aurora Serverless v2 (Postgres) + Data API',
})

new StorageStack(app, 'NetunoErp-Storage', {
  description: 'Netuno ERP — bucket S3 (anexos, logo/ícone da empresa)',
})
