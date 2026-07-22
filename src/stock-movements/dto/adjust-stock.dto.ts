import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import {
  StockMovementReason,
  StockMovementType,
} from '../../common/enums';

export class AdjustStockDto {
  @ApiProperty({ example: 'uuid-item' })
  @IsUUID()
  itemId: string;

  @ApiProperty({ enum: StockMovementType, example: StockMovementType.IN })
  @IsEnum(StockMovementType)
  movementType: StockMovementType;

  @ApiProperty({
    example: 10,
    description:
      'IN/OUT: cantidad a sumar/restar. ADJUSTMENT: nuevo valor absoluto de stock.',
    minimum: 0,
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity: number;

  @ApiProperty({
    enum: StockMovementReason,
    example: StockMovementReason.STOCK_PURCHASE,
  })
  @IsEnum(StockMovementReason)
  reason: StockMovementReason;

  @ApiPropertyOptional({ example: 'Compra de mercadería' })
  @IsOptional()
  @IsString()
  note?: string;
}
