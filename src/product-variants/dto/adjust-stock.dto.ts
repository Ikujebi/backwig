
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  NotEquals,
} from 'class-validator';

import { InventoryMovementReason } from '../../generated/prisma/client';

export class AdjustStockDto {
  @IsInt()
  @NotEquals(0)
  change: number;

  @IsEnum(InventoryMovementReason)
  reason: InventoryMovementReason;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
