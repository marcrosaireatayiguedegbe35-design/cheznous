import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { cfg } from './core/util';
import { parseEnv } from './core/env';
import { JobsService } from './modules/jobs.service';

export function configure(app: NestExpressApplication) {
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.set('trust proxy', 1);
  // Les liens durables (/c/…, /s/…) restent hors du préfixe versionné.
  app.setGlobalPrefix('api/v1', { exclude: ['c/:id/whatsapp', 's/:code'] });
  app.useStaticAssets(cfg.uploadDir, { prefix: '/media/' });
}

async function bootstrap() {
  const env = parseEnv(process.env);
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(env), {
    rawBody: true,
  });
  configure(app);
  app.enableShutdownHooks();
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('API').setVersion('0.1.0').build(),
  );
  SwaggerModule.setup('api/docs', app, doc);
  if (env.MONGODB_URI && env.NODE_ENV !== 'test') {
    const jobs = app.get(JobsService);
    // Tâches périodiques (expiration, relances, alertes, promotions). À migrer vers BullMQ/Redis en production multi-instances.
    setInterval(() => void jobs.runAll().catch((e) => console.error('job error', e)), 5 * 60_000);
  }
  await app.listen(env.PORT);
}

if (require.main === module) void bootstrap();
