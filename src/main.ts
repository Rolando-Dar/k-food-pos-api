import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  // Global prefix for the REST API.
  app.setGlobalPrefix('api');

  // CORS so the Angular frontend can consume the API.
  app.enableCors({
    origin: true,
    credentials: true,
  });

  // Global validation: strips unknown props and transforms payloads to DTOs.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Unified error responses.
  app.useGlobalFilters(new AllExceptionsFilter());

  // Swagger / OpenAPI.
  const swaggerConfig = new DocumentBuilder()
    .setTitle('K-Food POS API')
    .setDescription(
      'API de ventas y control de stock para restaurante coreano (MVP)',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = parseInt(config.get<string>('PORT', '3000'), 10);
  await app.listen(port);

  logger.log(`🚀 K-Food POS API corriendo en http://localhost:${port}/api`);
  logger.log(`📚 Swagger docs en http://localhost:${port}/docs`);
}
bootstrap();
