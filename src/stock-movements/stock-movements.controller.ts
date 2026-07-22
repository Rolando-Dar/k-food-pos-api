import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StockMovementsService } from './stock-movements.service';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { QueryStockMovementDto } from './dto/query-stock-movement.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@ApiTags('Stock')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('stock')
export class StockMovementsController {
  constructor(
    private readonly stockMovementsService: StockMovementsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Listar stock de productos con estado (OK/LOW_STOCK/OUT_OF_STOCK)',
  })
  getStockList() {
    return this.stockMovementsService.getStockList();
  }

  @Post('adjust')
  @ApiOperation({ summary: 'Ajustar stock (IN / OUT / ADJUSTMENT)' })
  adjust(@Body() dto: AdjustStockDto) {
    return this.stockMovementsService.adjust(dto);
  }

  @Get('movements')
  @ApiOperation({ summary: 'Historial de movimientos de stock (con filtros)' })
  getMovements(@Query() query: QueryStockMovementDto) {
    return this.stockMovementsService.getMovements(query);
  }
}
