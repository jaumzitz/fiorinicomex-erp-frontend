import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib'
import * as s3 from 'aws-cdk-lib/aws-s3'
import type { Construct } from 'constructs'

export interface StorageStackProps extends StackProps {
  /**
   * Origens autorizadas a fazer upload/download direto no bucket via
   * presigned URL (CORS). Preencher com os domínios do Amplify Hosting
   * assim que a stack de hosting existir — por enquanto só localhost, pra
   * não travar o desenvolvimento local.
   */
  allowedOrigins?: string[]
}

/**
 * Storage do Netuno ERP — bucket S3 privado, ver docs/05-implantacao-aws.md.
 * Nunca público: todo acesso (upload e download) é via presigned URL gerada
 * pela API, nunca bytes de arquivo passando pelo Lambda nem bucket aberto.
 *
 * Layout de keys (decidido 2026-09-27):
 *   anexos/{processo_id}/{anexo_id}-{nome_arquivo}
 *   empresa-config/logo.{ext}
 *   empresa-config/icone.{ext}
 * Os dois últimos são paths fixos (empresa_config é singleton) — cache
 * velho após substituição se resolve com o versionamento do bucket, não
 * mudando a key a cada upload.
 */
export class StorageStack extends Stack {
  readonly bucket: s3.Bucket

  constructor(scope: Construct, id: string, props?: StorageStackProps) {
    super(scope, id, props)

    this.bucket = new s3.Bucket(this, 'Bucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: true,
      // Ver comentário da classe: cache-busting do logo/ícone depende disto.
      // Sem isso, versões antigas de um objeto sobrescrito se acumulariam
      // pra sempre — expira depois de um tempo generoso, não imediatamente.
      lifecycleRules: [
        {
          noncurrentVersionExpiration: Duration.days(90),
        },
      ],
      cors: [
        {
          // Mínimo: GET (download) e PUT (upload presigned).
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT],
          allowedOrigins: props?.allowedOrigins ?? ['http://localhost:5173'],
          // Presigned PUT: content-type + cabeçalhos x-amz-* que o SDK assina.
          allowedHeaders: [
            'content-type',
            'content-md5',
            'x-amz-content-sha256',
            'x-amz-date',
            'x-amz-security-token',
            'x-amz-user-agent',
            'x-amz-checksum-crc32',
            'x-amz-sdk-checksum-algorithm',
          ],
          exposedHeaders: ['etag'],
          maxAge: 3000,
        },
      ],
      // Um bucket de anexos não deve sumir num `cdk destroy` acidental.
      removalPolicy: RemovalPolicy.RETAIN,
    })

    new CfnOutput(this, 'BucketName', { value: this.bucket.bucketName })
    new CfnOutput(this, 'BucketArn', { value: this.bucket.bucketArn })
  }
}
