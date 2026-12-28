
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';


async function bootstrap() {
    const logger = new Logger('Bootstrap');

    const app = await NestFactory.create(AppModule, {
        rawBody: true,
    });
    // Parse incoming authentication cookies.
    app.use(cookieParser());
    // Secure HTTP response headers.
    app.use(helmet());

    // Configure frontend access.
    const allowedOrigins = (
        process.env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:3001'
    )
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);

    app.enableCors({
        origin: allowedOrigins,
        credentials: true,
        methods: [
            'GET',
            'POST',
            'PUT',
            'PATCH',
            'DELETE',
            'OPTIONS',
        ],
        allowedHeaders: [
            'Content-Type',
            'Authorization',
        ],
    });

    // Global request validation.
    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
        }),
    );

    // Enable graceful shutdown.
    app.enableShutdownHooks();

    const port = Number(process.env.PORT ?? 3000);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('Invalid PORT environment variable');
    }

    const host = process.env.HOST ?? '0.0.0.0';

    await app.listen(port, host);

    logger.log(`Application running on ${host}:${port}`);
}

bootstrap().catch((error: unknown) => {
    console.error('Application startup failed:', error);
    process.exit(1);
});
