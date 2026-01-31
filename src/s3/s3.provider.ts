// src/s3/provider.ts
import { Provider } from '@nestjs/common';
import { S3Client, S3ClientConfig } from '@aws-sdk/client-s3';

export const S3_CLIENT = 'S3_CLIENT';

export const s3Provider: Provider = {
  provide: S3_CLIENT,
  useFactory: (): S3Client => {
    const region = process.env.AWS_REGION;
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID; // optional
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY; // optional
    const maxAttempts = Number(process.env.AWS_SDK_MAX_ATTEMPTS ?? '3');
    const endpoint = process.env.S3_ENDPOINT; // optional (e.g., https://s3.amazonaws.com or https://minio.local:9000)
    const forcePathStyle =
      (process.env.S3_FORCE_PATH_STYLE ?? '').toLowerCase() === 'true' ||
      process.env.S3_FORCE_PATH_STYLE === '1';

    // optional: fail fast in non-AWS dev environments if you want:
    if (!region) {
      throw new Error('Missing AWS_REGION env var');
    }

    const config: S3ClientConfig = {
      region,
      maxAttempts,
    };

    if (accessKeyId && secretAccessKey) {
      config.credentials = {
        accessKeyId,
        secretAccessKey,
      };
    }

    if (endpoint) {
      config.endpoint = endpoint;
      if (forcePathStyle) {
        // For providers like MinIO or some S3-compatible stores
        (config as any).forcePathStyle = true;
      }
    }

    return new S3Client(config);
  },
};
