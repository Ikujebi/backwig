import {
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export class VerifyPaymentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  reference: string;
}