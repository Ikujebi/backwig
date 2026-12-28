import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CheckoutDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  shippingName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  shippingPhone: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  shippingAddress1: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  shippingAddress2?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  shippingCity: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  shippingState: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  shippingPostalCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  shippingCountry?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  customerNote?: string;
    @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  couponCode?: string;
}