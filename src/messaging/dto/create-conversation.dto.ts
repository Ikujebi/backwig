import {
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
} from 'class-validator';

export class CreateConversationDto {
    @IsOptional()
    @IsString()
    @MaxLength(150)
    subject?: string;

    @IsString()
    @MinLength(1)
    @MaxLength(5000)
    body: string;
}