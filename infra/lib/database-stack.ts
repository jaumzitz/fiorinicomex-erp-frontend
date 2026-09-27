import { CfnOutput, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as rds from 'aws-cdk-lib/aws-rds'
import type { Construct } from 'constructs'

/**
 * Banco do Netuno ERP — Aurora Serverless v2 (Postgres), ver
 * docs/05-implantacao-aws.md. A Data API fica habilitada para que o Lambda
 * da API converse com o banco sem precisar estar dentro desta VPC.
 *
 * A VPC aqui existe só para o cluster em si (Aurora exige uma); sem NAT
 * Gateway, porque nada aqui precisa de saída para a internet — o acesso via
 * Data API não passa por esta rede.
 */
export class DatabaseStack extends Stack {
  readonly cluster: rds.DatabaseCluster

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props)

    const vpc = new ec2.Vpc(this, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        {
          name: 'isolated',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
          cidrMask: 24,
        },
      ],
    })

    this.cluster = new rds.DatabaseCluster(this, 'Cluster', {
      engine: rds.DatabaseClusterEngine.auroraPostgres({
        version: rds.AuroraPostgresEngineVersion.VER_16_4,
      }),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      // ACU: 0.5 é o mínimo do Aurora Serverless v2. Máximo generoso o
      // suficiente pra não sufocar num pico, mas o ponto principal é
      // escalar pra baixo em tráfego ocioso, não pra cima.
      serverlessV2MinCapacity: 0.5,
      serverlessV2MaxCapacity: 4,
      writer: rds.ClusterInstance.serverlessV2('Writer'),
      enableDataApi: true,
      defaultDatabaseName: 'fiorini_comex',
      credentials: rds.Credentials.fromGeneratedSecret('postgres'),
      // RETAIN: um cluster de banco não deve desaparecer num `cdk destroy`
      // acidental. Trocar para DESTROY só em ambiente de teste descartável.
      removalPolicy: RemovalPolicy.RETAIN,
    })

    new CfnOutput(this, 'ClusterArn', { value: this.cluster.clusterArn })
    new CfnOutput(this, 'SecretArn', {
      value: this.cluster.secret!.secretArn,
    })
  }
}
