import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { StockMovement } from './entities/stock-movement.entity';
import { Item } from '../items/entities/item.entity';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { QueryStockMovementDto } from './dto/query-stock-movement.dto';
import {
  ItemType,
  StockMovementType,
  StockStatus,
} from '../common/enums';

export interface StockListRow {
  id: string;
  name: string;
  category: string;
  stock: number | null;
  minStock: number | null;
  status: StockStatus;
}

@Injectable()
export class StockMovementsService {
  constructor(
    @InjectRepository(StockMovement)
    private readonly movementsRepository: Repository<StockMovement>,
    @InjectRepository(Item)
    private readonly itemsRepository: Repository<Item>,
    private readonly dataSource: DataSource,
  ) {}

  private computeStatus(
    stock: number | null,
    minStock: number | null,
  ): StockStatus {
    if (stock === null) return StockStatus.OK;
    if (stock <= 0) return StockStatus.OUT_OF_STOCK;
    if (minStock !== null && stock <= minStock) return StockStatus.LOW_STOCK;
    return StockStatus.OK;
  }

  /** GET /stock — only stock-tracked products. */
  async getStockList(): Promise<StockListRow[]> {
    const items = await this.itemsRepository.find({
      where: { type: ItemType.PRODUCT, manageStock: true },
      order: { name: 'ASC' },
    });

    return items.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category?.name ?? '',
      stock: item.stock,
      minStock: item.minStock,
      status: this.computeStatus(item.stock, item.minStock),
    }));
  }

  /**
   * POST /stock/adjust
   * - IN: adds `quantity` to current stock.
   * - OUT: subtracts `quantity` (validates sufficiency).
   * - ADJUSTMENT: sets stock to the absolute value `quantity` (chosen
   *   strategy: quantity is the new stock level, and the movement records
   *   the delta in previous/new stock).
   * Always records a StockMovement. Uses a transaction.
   */
  async adjust(dto: AdjustStockDto): Promise<StockMovement> {
    return this.dataSource.transaction(async (manager) => {
      const itemRepo = manager.getRepository(Item);
      const movementRepo = manager.getRepository(StockMovement);

      const item = await itemRepo.findOne({ where: { id: dto.itemId } });
      if (!item) {
        throw new NotFoundException(`Item ${dto.itemId} no existe`);
      }
      if (item.type !== ItemType.PRODUCT || !item.manageStock) {
        throw new BadRequestException(
          'Solo se puede ajustar stock de productos con manageStock = true',
        );
      }

      const previousStock = item.stock ?? 0;
      let newStock: number;

      switch (dto.movementType) {
        case StockMovementType.IN:
          newStock = previousStock + dto.quantity;
          break;
        case StockMovementType.OUT:
          if (previousStock < dto.quantity) {
            throw new BadRequestException(
              `Stock insuficiente. Disponible: ${previousStock}, solicitado: ${dto.quantity}`,
            );
          }
          newStock = previousStock - dto.quantity;
          break;
        case StockMovementType.ADJUSTMENT:
          // quantity = nuevo nivel absoluto de stock
          newStock = dto.quantity;
          break;
        default:
          throw new BadRequestException('movementType inválido');
      }

      if (newStock < 0) {
        throw new BadRequestException('El stock resultante no puede ser negativo');
      }

      item.stock = newStock;
      await itemRepo.save(item);

      const movement = movementRepo.create({
        item,
        movementType: dto.movementType,
        quantity: dto.quantity,
        previousStock,
        newStock,
        reason: dto.reason,
        note: dto.note ?? null,
        sale: null,
      });
      return movementRepo.save(movement);
    });
  }

  /** GET /stock/movements with optional filters. */
  async getMovements(
    query: QueryStockMovementDto,
  ): Promise<StockMovement[]> {
    const qb = this.movementsRepository
      .createQueryBuilder('movement')
      .leftJoinAndSelect('movement.item', 'item')
      .leftJoinAndSelect('movement.sale', 'sale')
      .orderBy('movement.createdAt', 'DESC');

    if (query.itemId) {
      qb.andWhere('item.id = :itemId', { itemId: query.itemId });
    }
    if (query.reason) {
      qb.andWhere('movement.reason = :reason', { reason: query.reason });
    }
    if (query.movementType) {
      qb.andWhere('movement.movementType = :mt', {
        mt: query.movementType,
      });
    }
    if (query.fromDate) {
      qb.andWhere('movement.createdAt >= :fromDate', {
        fromDate: new Date(query.fromDate),
      });
    }
    if (query.toDate) {
      const end = new Date(query.toDate);
      end.setHours(23, 59, 59, 999);
      qb.andWhere('movement.createdAt <= :toDate', { toDate: end });
    }

    return qb.getMany();
  }
}
