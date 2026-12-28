
import { plainToInstance } from 'class-transformer';

import {
    IsInt,
    IsString,
    IsUrl,
    Matches,
    Max,
    Min,
    MinLength,
    validateSync,
} from 'class-validator';

class EnvironmentVariables {
    @IsInt()
    @Min(1)
    @Max(65535)
    PORT: number = 3000;

    @IsString()
    HOST: string = '0.0.0.0';

    @IsString()
    CORS_ORIGINS: string = 'http://localhost:3001';

    @IsString()
    @IsUrl({
        require_protocol: true,
        protocols: ['postgresql', 'postgres'],
    })
    DATABASE_URL!: string;

    @IsString()
    @MinLength(32)
    JWT_ACCESS_SECRET!: string;

    @IsString()
    @MinLength(32)
    JWT_REFRESH_SECRET!: string;

    @IsString()
    @Matches(/^\d+(ms|s|m|h|d|w|y)$/i)
    JWT_ACCESS_EXPIRES_IN!: string;

    @IsString()
    @Matches(/^\d+(ms|s|m|h|d|w|y)$/i)
    JWT_REFRESH_EXPIRES_IN!: string;

    @IsString()
    @MinLength(1)
    CLOUDINARY_CLOUD_NAME!: string;

    @IsString()
    @MinLength(1)
    CLOUDINARY_API_KEY!: string;

    @IsString()
    @MinLength(1)
    CLOUDINARY_API_SECRET!: string;

    @IsString()
    @IsUrl({ require_protocol: true })
    PAYSTACK_BASE_URL!: string;

    @IsString()
    @MinLength(1)
    PAYSTACK_SECRET_KEY!: string;

    @IsString()
    @IsUrl({ require_protocol: true })
    PAYMENT_CALLBACK_URL!: string;
}

export function validateEnvironment(
    config: Record<string, unknown>,
) {
    const validatedConfig = plainToInstance(
        EnvironmentVariables,
        config,
        {
            enableImplicitConversion: true,
        },
    );

    const errors = validateSync(validatedConfig, {
        skipMissingProperties: false,
    });

    if (errors.length > 0) {
        const messages = errors.flatMap((error) =>
            Object.values(error.constraints ?? {}),
        );

        throw new Error(
            `Environment validation failed:\n${messages.join('\n')}`,
        );
    }

    return validatedConfig;
}
