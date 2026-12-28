
import {
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class CreateShipmentDto {
  @IsUUID()
  orderId: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  carrier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  trackingNumber?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(500)
  trackingUrl?: string;
}
