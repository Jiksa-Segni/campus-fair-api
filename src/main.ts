import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  // All routes live under /api (for example PATCH /api/events/:id).
  app.setGlobalPrefix('api');

  // helmet sets safe HTTP response headers.
  app.use(helmet());

  // CORS: allow the origins listed in CORS_ORIGIN (or all when set to *).
  const corsOrigin = config.get<string>('CORS_ORIGIN', '*');
  app.enableCors({
    origin:
      corsOrigin === '*'
        ? true
        : corsOrigin.split(',').map((origin) => origin.trim()),
  });

  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Campus Fair API')
    .setDescription(
      'Authorization architecture: three roles (ADMIN, ORGANIZER, STUDENT), ownership from req.user.id vs event.organizerId, and EventPolicy decisions.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const configuredPort = Number(config.get<string>('APP_PORT', '3000'));
  const port =
    Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : 3000;
  await app.listen(port, '127.0.0.1');

  logger.log(`Campus Fair API running at http://127.0.0.1:${port}/api`);
  logger.log(`Swagger docs at http://127.0.0.1:${port}/docs`);
}

void bootstrap();
