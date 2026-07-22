import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateIf,
} from 'class-validator';
import { ItemType } from '../../common/enums';

export class CreateItemDto {
  @ApiProperty({ example: 'Ramen clásico' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'Ramen coreano con caldo picante' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ItemType, example: ItemType.FOOD })
  @IsEnum(ItemType)
  type: ItemType;

  @ApiProperty({ example: 'uuid-category' })
  @IsUUID()
  categoryId: string;

  @ApiProperty({ example: 35 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @ApiPropertyOptional({ example: 18 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  cost?: number;

  @ApiProperty({
    example: false,
    description:
      'Solo PRODUCT puede tener manageStock=true. FOOD debe ser false.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  manageStock?: boolean;

  // stock is required only when manageStock === true
  @ApiPropertyOptional({
    example: 20,
    description: 'Requerido (>=0) si manageStock=true.',
  })
  @ValidateIf((o) => o.manageStock === true)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stock?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minStock?: number;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  available?: boolean;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  expirationDate?: string;
}
