
import {
    IsString,
    IsEmail,
    IsBoolean,
    IsNumber,
    IsInt,
    IsNotEmpty,
    IsUrl,
    Matches,
    MaxLength,
    Min,
    Max,
    ValidateIf,
    IsOptional,
} from 'class-validator';

export class UpdateStoreSettingsDto {
    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    storeName?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @MaxLength(200)
    tagline?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @MaxLength(5000)
    description?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsUrl({ require_protocol: true })
    @MaxLength(2048)
    logoUrl?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsEmail()
    @MaxLength(254)
    supportEmail?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @MaxLength(30)
    supportPhone?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @MaxLength(255)
    address?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @MaxLength(100)
    city?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @MaxLength(100)
    state?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @MaxLength(100)
    country?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @Matches(/^[A-Z]{3}$/)
    currency?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    timezone?: string;

    @ValidateIf((_object, value) => value !== undefined)
    @IsBoolean()
    maintenanceMode?: boolean;

    @ValidateIf((_object, value) => value !== undefined)
    @IsNumber({
        allowNaN: false,
        allowInfinity: false,
        maxDecimalPlaces: 2,
    })
    @Min(0)
    defaultShippingFee?: number;

    // Null is allowed to disable the free-shipping threshold.
    @IsOptional()
    @IsNumber({
        allowNaN: false,
        allowInfinity: false,
        maxDecimalPlaces: 2,
    })
    @Min(0)
    freeShippingThreshold?: number | null;

    @ValidateIf((_object, value) => value !== undefined)
    @IsInt()
    @Min(0)
    @Max(365)
    processingDays?: number;
}
