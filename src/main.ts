// src/main.ts
import { NestFactory, Reflector } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as dotenv from 'dotenv';
import { ValidationPipe } from '@nestjs/common';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';
import * as express from 'express';

dotenv.config();

function getLanIPv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const iface of Object.values(nets)) {
    for (const net of iface || []) {
      if (net && net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

async function bootstrap() {
  // --- load certs from project root 'certs' folder (optional) ---
  const certDir = path.resolve(process.cwd(), 'certs');
  const keyPath = path.join(certDir, 'key.pem');
  const certPath = path.join(certDir, 'cert.pem');

  let httpsOptions: { key: Buffer; cert: Buffer } | undefined;
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    httpsOptions = {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    };
  } else {
    console.warn(
      'HTTPS certs not found in ./certs — starting as HTTP. Create certs/key.pem and certs/cert.pem to enable HTTPS.'
    );
  }

  /**
   * IMPORTANT: disable Nest's built-in bodyParser so we can control middleware order.
   * This ensures the webhook raw capture runs BEFORE any JSON parser.
   */
  const app = await NestFactory.create(AppModule, {
    cors: true,
    ...(httpsOptions ? { httpsOptions } : {}),
    bodyParser: false,
  });

  /**
   * --- Webhook raw body handler (must be registered before any JSON parser) ---
   * Use express.raw() so you get the exact Buffer required for HMAC verification.
   * The controller handling this webhook can read req.rawBody (Buffer) or req.rawBody.toString('utf8').
   */
  app.use(
    '/api/payments/webhook',
    express.raw({
      type: 'application/json', // match content-type used by the payment provider
      limit: '1mb', // adjust per your webhook payload size
      verify: (req: any, _res, buf: Buffer) => {
        // Save raw buffer for HMAC verification. Keep as Buffer for crypto.
        try {
          req.rawBody = buf;
        } catch {
          req.rawBody = Buffer.from('');
        }
      },
    })
  );

  /**
   * --- Global body parsing strategy ---
   * 1) Parse JSON only for write methods to reduce unnecessary parsing on GETs.
   * 2) Parse urlencoded globally for form submissions if needed.
   * 3) If you have endpoints that need text/plain, add express.text() for them specifically.
   *
   * This middleware runs after the raw webhook above so webhook raw bytes are preserved.
   */
  app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
    const method = (req.method || '').toUpperCase();
    if (['POST', 'PUT', 'PATCH'].includes(method)) {
      // invoke JSON parser only for write methods
      return express.json({ limit: '10mb', strict: true })(req, res, next);
    }
    return next();
  });

  // parse urlencoded bodies (forms). Keep after JSON decision above.
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  /**
   * Note on multipart/form-data (file uploads):
   * - Do NOT parse multipart bodies here. Use multer (or similar) in route handlers/controllers.
   * - Multer must be applied before any body parsers for routes that accept multipart.
   */

  // Set global prefix, validation, interceptors, filters, swagger, etc.
  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidUnknownValues: false,
    })
  );

  const reflector = app.get(Reflector);
  app.useGlobalInterceptors(new ResponseInterceptor(reflector));
  app.useGlobalFilters(new AllExceptionsFilter());

  // small root GET route for health check (if underlying instance exposes `get`)
  const httpAdapter: any = app.getHttpAdapter();
  const instance = httpAdapter?.getInstance?.();
  if (instance && typeof instance.get === 'function') {
    instance.get('/', (_req: any, res: any) => res.send('Server is running'));
  }

  // Swagger
  const config = new DocumentBuilder()
    .setTitle('Buzoku API')
    .setDescription('Buzoku backend APIs')
    .setVersion('0.1')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  // Listen
  const port = Number(process.env.PORT) || (httpsOptions ? 3443 : 3000);
  const host = process.env.HOST || '0.0.0.0';
  await app.listen(port, host);

  const proto = httpsOptions ? 'https' : 'http';
  console.log(`Server listening on ${proto}://${host}:${port}`);
  console.log(`Swagger docs available at ${proto}://${host}:${port}/api/docs`);

  const lanIps = getLanIPv4Addresses();
  if (lanIps.length) {
    console.log('You can access this server from another device on your LAN at:');
    lanIps.forEach((ip) => {
      console.log(`  - ${proto}://${ip}:${port}`);
      console.log(`    Swagger: ${proto}://${ip}:${port}/api/docs`);
    });
  }
}

bootstrap().catch((err) => {
  console.error('Fatal error during bootstrap', err);
  process.exit(1);
});

