import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  // Em produção o front chama a API na mesma origem (/api pelo nginx do front), então o CORS
  // só importa no dev ou para outra origem explícita (CORS_ORIGINS, separadas por vírgula).
  const origins = (process.env.CORS_ORIGINS || 'http://localhost:4300')
    .split(',')
    .map((o: string) => o.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins, methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS' });

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, transformOptions: { enableImplicitConversion: true } }),
  );

  if (process.env.SWAGGER_ENABLED === 'true') {
    const config = new DocumentBuilder()
      .setTitle('Blue Fox Concursos API')
      .setDescription('Question bank and practice exams (private use)')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  const port = process.env.PORT || 3002;
  await app.listen(port);
  console.log(`Blue Fox Concursos API em http://localhost:${port}/api`);
}
await bootstrap();
