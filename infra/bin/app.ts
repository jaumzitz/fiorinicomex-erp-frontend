#!/usr/bin/env node
import { App } from 'aws-cdk-lib'
import { DatabaseStack } from '../lib/database-stack'

const app = new App()

new DatabaseStack(app, 'NetunoErp-Database', {
  description: 'Netuno ERP — Aurora Serverless v2 (Postgres) + Data API',
})
