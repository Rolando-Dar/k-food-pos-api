import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, EntityManager, Repository } from 'typeorm';
import { Sale } from './entities/sale.entity';
import { SaleDetail } from './entities/sale-detail.entity';
import { Item } from '../items/entities/item.entity';
import { StockMovement } from '../stock-movements/entities/stock-movement.entity';
import { User } from '../users/entities/user.entity';
import { CreateSaleDto } from './dto/create-sale.dto';
import { QuerySaleDto } from './dto/query-sale.dto';
import {
  ItemType,
  SaleStatus,
  StockMovementReason,
  StockMovementType,
} from '../common/enums';
import { AuthUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class SalesService {
  constructor(
    @InjectRepository(Sale)
    private readonly salesRepository: Repository<Sale>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Generates a sale code with format SALE-YYYYMMDD-XXXX where XXXX is a
   * zero-padded incremental counter for that calendar day. Runs inside the
   * same transaction so the count is consistent.
   */
  private async generateSaleCode(manager: EntityManager): Promise<string> {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const datePart = `${y}${m}${d}`;

    const startOfDay = new Date(y, now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfDay = new Date(y, now.getMonth(), now.getDate(), 23, 59, 59);

    // Count sales created today to build the sequential number.
    const todayCount = await manager.count(Sale, {
      where: {
        saleDate: Between(startOfDay, endOfDay),
      },
    });

    const sequence = String(todayCount + 1).padStart(4, '0');
    return `SALE-${datePart}-${sequence}`;
  }

  async create(dto: CreateSaleDto, authUser: AuthUser): Promise<Sale> {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('La venta debe tener al menos un item');
    }

    // Consolidate duplicated itemIds into a single line with summed quantity.
    const consolidated = new Map<string, number>();
    for (const line of dto.items) {
      if (line.quantity <= 0) {
        throw new BadRequestException('La cantidad debe ser mayor a 0');
      }
      consolidated.set(
        line.itemId,
        (consolidated.get(line.itemId) ?? 0) + line.quantity,
      );
    }

    const createdSaleId = await this.dataSource.transaction(
      async (manager) => {
        const itemRepo = manager.getRepository(Item);
        const saleRepo = manager.getRepository(Sale);
        const detailRepo = manager.getRepository(SaleDetail);
        const movementRepo = manager.getRepository(StockMovement);
        const userRepo = manager.getRepository(User);

        const user = await userRepo.findOne({
          where: { id: authUser.id },
        });
        if (!user) {
          throw new NotFoundException('Usuario autenticado no encontrado');
        }

        let subtotal = 0;
        const detailsData: Array<{
          item: Item;
          quantity: number;
          unitPrice: number;
          lineSubtotal: number;
        }> = [];

        // --- Validate every item and compute prices from the DB. ---
        for (const [itemId, quantity] of consolidated.entries()) {
          const item = await itemRepo.findOne({ where: { id: itemId } });
          if (!item) {
            throw new NotFoundException(`Item ${itemId} no existe`);
          }
          if (!item.available) {
            throw new BadRequestException(
              `El item "${item.name}" no está disponible`,
            );
          }

          // Price comes from DB, never from the client.
          const unitPrice = Number(item.price);
          const lineSubtotal = unitPrice * quantity;
          subtotal += lineSubtotal;

          // Stock validation for tracked products.
          if (item.type === ItemType.PRODUCT && item.manageStock) {
            if (item.stock === null || item.stock === undefined) {
              throw new BadRequestException(
                `El producto "${item.name}" no tiene stock definido`,
              );
            }
            if (item.stock < quantity) {
              throw new BadRequestException(
                `Stock insuficiente para "${item.name}". Disponible: ${item.stock}, solicitado: ${quantity}`,
              );
            }
          }

          detailsData.push({ item, quantity, unitPrice, lineSubtotal });
        }

        const discount = dto.discount ?? 0;
        if (discount > subtotal) {
          throw new BadRequestException(
            'El descuento no puede ser mayor al subtotal',
          );
        }
        const total = subtotal - discount;

        // --- Create the sale header. ---
        const saleCode = await this.generateSaleCode(manager);
        const sale = saleRepo.create({
          saleCode,
          saleDate: new Date(),
          subtotal,
          discount,
          total,
          paymentMethod: dto.paymentMethod,
          saleType: dto.saleType,
          status: SaleStatus.COMPLETED,
          user,
        });
        const savedSale = await saleRepo.save(sale);

        // --- Create details + discount stock + register movements. ---
        for (const d of detailsData) {
          const detail = detailRepo.create({
            sale: savedSale,
            item: d.item,
            itemName: d.item.name,
            itemType: d.item.type,
            quantity: d.quantity,
            unitPrice: d.unitPrice,
            subtotal: d.lineSubtotal,
          });
          await detailRepo.save(detail);

          if (d.item.type === ItemType.PRODUCT && d.item.manageStock) {
            const previousStock = d.item.stock as number;
            const newStock = previousStock - d.quantity;

            d.item.stock = newStock;
            await itemRepo.save(d.item);

            const movement = movementRepo.create({
              item: d.item,
              movementType: StockMovementType.OUT,
              quantity: d.quantity,
              previousStock,
              newStock,
              reason: StockMovementReason.SALE,
              note: `Venta ${savedSale.saleCode}`,
              sale: savedSale,
            });
            await movementRepo.save(movement);
          }
        }

        return savedSale.id;
      },
    );

    return this.findById(createdSaleId);
  }

  async findAll(query: QuerySaleDto): Promise<Sale[]> {
    const qb = this.salesRepository
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.details', 'details')
      .leftJoinAndSelect('sale.user', 'user')
      .orderBy('sale.saleDate', 'DESC');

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
    if (query.saleType) {
      qb.andWhere('sale.saleType = :st', { st: query.saleType });
    }
    if (query.status) {
      qb.andWhere('sale.status = :status', { status: query.status });
    }

    return qb.getMany();
  }

  async findById(id: string): Promise<Sale> {
    const sale = await this.salesRepository.findOne({ where: { id } });
    if (!sale) {
      throw new NotFoundException(`Venta ${id} no encontrada`);
    }
    return sale;
  }

  /**
   * Cancels a COMPLETED sale, restoring stock for tracked products and
   * registering compensating IN movements. Runs inside a transaction.
   * The sale is never physically deleted.
   */
  async cancel(id: string): Promise<Sale> {
    await this.dataSource.transaction(async (manager) => {
      const saleRepo = manager.getRepository(Sale);
      const itemRepo = manager.getRepository(Item);
      const movementRepo = manager.getRepository(StockMovement);

      const sale = await saleRepo.findOne({
        where: { id },
        relations: { details: { item: true } },
      });
      if (!sale) {
        throw new NotFoundException(`Venta ${id} no encontrada`);
      }
      if (sale.status === SaleStatus.CANCELLED) {
        throw new BadRequestException('La venta ya está cancelada');
      }
      if (sale.status !== SaleStatus.COMPLETED) {
        throw new BadRequestException(
          'Solo se puede cancelar una venta COMPLETED',
        );
      }

      for (const detail of sale.details) {
        const item = detail.item;
        if (
          item &&
          item.type === ItemType.PRODUCT &&
          item.manageStock &&
          item.stock !== null &&
          item.stock !== undefined
        ) {
          const previousStock = item.stock;
          const newStock = previousStock + detail.quantity;

          item.stock = newStock;
          await itemRepo.save(item);

          const movement = movementRepo.create({
            item,
            movementType: StockMovementType.IN,
            quantity: detail.quantity,
            previousStock,
            newStock,
            reason: StockMovementReason.SALE_CANCELLED,
            note: `Cancelación de venta ${sale.saleCode}`,
            sale,
          });
          await movementRepo.save(movement);
        }
      }

      sale.status = SaleStatus.CANCELLED;
      await saleRepo.save(sale);
    });

    return this.findById(id);
  }
}
