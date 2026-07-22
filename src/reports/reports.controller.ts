import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import {
  SalesSummaryQueryDto,
  TopItemsQueryDto,
} from './dto/reports-query.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'KPIs del día para el dashboard' })
  getDashboard() {
    return this.reportsService.getDashboard();
  }

  @Get('sales-summary')
  @ApiOperation({ summary: 'Resumen de ventas por rango y filtros' })
  getSalesSummary(@Query() query: SalesSummaryQueryDto) {
    return this.reportsService.getSalesSummary(query);
  }

  @Get('top-items')
  @ApiOperation({ summary: 'Ranking de items más vendidos' })
  getTopItems(@Query() query: TopItemsQueryDto) {
    return this.reportsService.getTopItems(query);
  }

  @Get('low-stock')
  @ApiOperation({ summary: 'Productos con stock <= minStock' })
  getLowStock() {
    return this.reportsService.getLowStock();
  }
}
