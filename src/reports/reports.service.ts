import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Sale } from '../sales/entities/sale.entity';
import { SaleDetail } from '../sales/entities/sale-detail.entity';
import { Item } from '../items/entities/item.entity';
import {
  ItemType,
  PaymentMethod,
  SaleStatus,
} from '../common/enums';
import {
  SalesSummaryQueryDto,
  TopItemsQueryDto,
} from './dto/reports-query.dto';

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Sale)
    private readonly salesRepository: Repository<Sale>,
    @InjectRepository(SaleDetail)
    private readonly detailsRepository: Repository<SaleDetail>,
    @InjectRepository(Item)
    private readonly itemsRepository: Repository<Item>,
  ) {}

  private todayRange(): { start: Date; end: Date } {
    const now = new Date();
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
    );
    const end = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999,
    );
    return { start, end };
  }

  async getDashboard() {
    const { start, end } = this.todayRange();

    const todaySales = await this.salesRepository
      .createQueryBuilder('sale')
      .where('sale.status = :status', { status: SaleStatus.COMPLETED })
      .andWhere('sale.saleDate BETWEEN :start AND :end', { start, end })
      .getMany();

    const todaySalesTotal = todaySales.reduce(
      (acc, s) => acc + Number(s.total),
      0,
    );
    const todaySalesCount = todaySales.length;

    // Most used payment method today.
    const methodCount: Record<string, number> = {};
    for (const s of todaySales) {
      methodCount[s.paymentMethod] = (methodCount[s.paymentMethod] ?? 0) + 1;
    }
    let mostUsedPaymentMethod: PaymentMethod | null = null;
    let maxCount = 0;
    for (const [method, count] of Object.entries(methodCount)) {
      if (count > maxCount) {
        maxCount = count;
        mostUsedPaymentMethod = method as PaymentMethod;
      }
    }

    // Low stock count.
    const lowStockCount = await this.itemsRepository
      .createQueryBuilder('item')
      .where('item.manageStock = true')
      .andWhere('item.stock IS NOT NULL')
      .andWhere('item.minStock IS NOT NULL')
      .andWhere('item.stock <= item.minStock')
      .getCount();

    // Top food + top product today (by quantity sold).
    const topFoodToday = await this.topItemToday(ItemType.FOOD, start, end);
    const topProductToday = await this.topItemToday(
      ItemType.PRODUCT,
      start,
      end,
    );

    // Latest 5 sales.
    const latestSales = await this.salesRepository
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.details', 'details')
      .orderBy('sale.saleDate', 'DESC')
      .take(5)
      .getMany();

    return {
      todaySalesTotal,
      todaySalesCount,
      mostUsedPaymentMethod,
      lowStockCount,
      topFoodToday,
      topProductToday,
      latestSales,
    };
  }

  private async topItemToday(
    type: ItemType,
    start: Date,
    end: Date,
  ): Promise<{ name: string; quantity: number } | null> {
    const row = await this.detailsRepository
      .createQueryBuilder('detail')
      .innerJoin('detail.sale', 'sale')
      .select('detail.itemName', 'name')
      .addSelect('SUM(detail.quantity)', 'quantity')
      .where('sale.status = :status', { status: SaleStatus.COMPLETED })
      .andWhere('sale.saleDate BETWEEN :start AND :end', { start, end })
      .andWhere('detail.itemType = :type', { type })
      .groupBy('detail.itemName')
      .orderBy('SUM(detail.quantity)', 'DESC')
      .limit(1)
      .getRawOne<{ name: string; quantity: string }>();

    if (!row) return null;
    return { name: row.name, quantity: Number(row.quantity) };
  }

  async getSalesSummary(query: SalesSummaryQueryDto) {
    const qb = this.salesRepository
      .createQueryBuilder('sale')
      .where('sale.status = :status', { status: SaleStatus.COMPLETED });

    if (query.fromDate) {
      qb.andWhere('sale.saleDate >= :fromDate', {
        fromDate: new Date(query.fromDate),
      });
    }
    if (query.toDate) {
      const end = new Date(query.toDate);
      end.setHours(23, 59, 59, 999);
      qb.andWhere('sale.saleDate <= :toDate', { toDate: end });
    }
    if (query.paymentMethod) {
      qb.andWhere('sale.paymentMethod = :pm', { pm: query.paymentMethod });
    }

    // itemType filter: restrict to sales that contain at least one item of type.
    if (query.itemType) {
      qb.andWhere(
        `sale.id IN (
          SELECT d.sale_id FROM sale_details d WHERE d.item_type = :itemType
        )`,
        { itemType: query.itemType },
      );
    }

    const sales = await qb.getMany();

    const totalSold = sales.reduce((acc, s) => acc + Number(s.total), 0);
    const salesCount = sales.length;
    const averageTicket = salesCount > 0 ? totalSold / salesCount : 0;

    const sumByMethod = (method: PaymentMethod) =>
      sales
        .filter((s) => s.paymentMethod === method)
        .reduce((acc, s) => acc + Number(s.total), 0);

    return {
      totalSold,
      salesCount,
      averageTicket: Number(averageTicket.toFixed(2)),
      totalCash: sumByMethod(PaymentMethod.CASH),
      totalQr: sumByMethod(PaymentMethod.QR),
      totalCard: sumByMethod(PaymentMethod.CARD),
      totalTransfer: sumByMethod(PaymentMethod.TRANSFER),
    };
  }

  async getTopItems(query: TopItemsQueryDto) {
    const limit = query.limit ?? 10;

    const qb = this.detailsRepository
      .createQueryBuilder('detail')
      .innerJoin('detail.sale', 'sale')
      .innerJoin('detail.item', 'item')
      .select('item.id', 'itemId')
      .addSelect('detail.itemName', 'name')
      .addSelect('detail.itemType', 'type')
      .addSelect('SUM(detail.quantity)', 'quantity')
      .addSelect('SUM(detail.subtotal)', 'total')
      .where('sale.status = :status', { status: SaleStatus.COMPLETED });

    if (query.fromDate) {
      qb.andWhere('sale.saleDate >= :fromDate', {
        fromDate: new Date(query.fromDate),
      });
    }
    if (query.toDate) {
      const end = new Date(query.toDate);
      end.setHours(23, 59, 59, 999);
      qb.andWhere('sale.saleDate <= :toDate', { toDate: end });
    }
    if (query.type) {
      qb.andWhere('detail.itemType = :type', { type: query.type });
    }

    const rows = await qb
      .groupBy('item.id')
      .addGroupBy('detail.itemName')
      .addGroupBy('detail.itemType')
      .orderBy('SUM(detail.quantity)', 'DESC')
      .limit(limit)
      .getRawMany<{
        itemId: string;
        name: string;
        type: string;
        quantity: string;
        total: string;
      }>();

    return rows.map((r) => ({
      itemId: r.itemId,
      name: r.name,
      type: r.type,
      quantity: Number(r.quantity),
      total: Number(r.total),
    }));
  }

  async getLowStock() {
    const items = await this.itemsRepository
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.category', 'category')
      .where('item.manageStock = true')
      .andWhere('item.stock IS NOT NULL')
      .andWhere('item.minStock IS NOT NULL')
      .andWhere('item.stock <= item.minStock')
      .orderBy('item.stock', 'ASC')
      .getMany();

    return items.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category?.name ?? '',
      stock: item.stock,
      minStock: item.minStock,
    }));
  }
}
