import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { Item } from './entities/item.entity';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { QueryItemDto } from './dto/query-item.dto';
import { CategoriesService } from '../categories/categories.service';
import { ItemType } from '../common/enums';

@Injectable()
export class ItemsService {
  constructor(
    @InjectRepository(Item)
    private readonly itemsRepository: Repository<Item>,
    private readonly categoriesService: CategoriesService,
  ) {}

  /**
   * Validates the business rules that depend on the item type:
   * - FOOD: manageStock must be false; stock/minStock should be null.
   * - PRODUCT: may manage stock; if manageStock=true, stock is required (>=0).
   */
  private validateTypeRules(
    type: ItemType,
    manageStock: boolean,
    stock: number | null | undefined,
    minStock: number | null | undefined,
  ) {
    if (type === ItemType.FOOD) {
      if (manageStock === true) {
        throw new BadRequestException(
          'Un plato (FOOD) no puede tener manageStock = true',
        );
      }
    }

    if (type === ItemType.PRODUCT && manageStock === true) {
      if (stock === null || stock === undefined) {
        throw new BadRequestException(
          'stock es requerido cuando manageStock = true',
        );
      }
      if (stock < 0) {
        throw new BadRequestException('stock no puede ser negativo');
      }
    }

    if (minStock !== null && minStock !== undefined && minStock < 0) {
      throw new BadRequestException('minStock no puede ser negativo');
    }
  }

  async create(dto: CreateItemDto): Promise<Item> {
    const category = await this.categoriesService.findById(dto.categoryId);

    const manageStock =
      dto.type === ItemType.PRODUCT ? dto.manageStock ?? false : false;

    this.validateTypeRules(dto.type, manageStock, dto.stock, dto.minStock);

    // FOOD never tracks stock.
    const stock =
      dto.type === ItemType.FOOD || !manageStock
        ? null
        : dto.stock ?? 0;
    const minStock =
      dto.type === ItemType.FOOD ? null : dto.minStock ?? null;

    const item = this.itemsRepository.create({
      name: dto.name,
      description: dto.description ?? null,
      type: dto.type,
      category,
      price: dto.price,
      cost: dto.cost ?? null,
      manageStock,
      stock,
      minStock,
      available: dto.available ?? true,
      expirationDate: dto.expirationDate ?? null,
    });

    return this.itemsRepository.save(item);
  }

  async findAll(query: QueryItemDto): Promise<Item[]> {
    const qb = this.itemsRepository
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.category', 'category')
      .orderBy('item.name', 'ASC');

    if (query.type) {
      qb.andWhere('item.type = :type', { type: query.type });
    }

    if (query.categoryId) {
      qb.andWhere('category.id = :categoryId', {
        categoryId: query.categoryId,
      });
    }

    if (query.available !== undefined) {
      qb.andWhere('item.available = :available', {
        available: query.available,
      });
    }

    if (query.search) {
      const term = `%${query.search.toLowerCase()}%`;
      qb.andWhere(
        new Brackets((w) => {
          w.where('LOWER(item.name) LIKE :search', { search: term }).orWhere(
            'LOWER(item.description) LIKE :search',
            { search: term },
          );
        }),
      );
    }

    if (query.lowStock === true) {
      qb.andWhere('item.manageStock = true')
        .andWhere('item.stock IS NOT NULL')
        .andWhere('item.minStock IS NOT NULL')
        .andWhere('item.stock <= item.minStock');
    }

    return qb.getMany();
  }

  async findById(id: string): Promise<Item> {
    const item = await this.itemsRepository.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Item ${id} no encontrado`);
    }
    return item;
  }

  async update(id: string, dto: UpdateItemDto): Promise<Item> {
    const item = await this.findById(id);

    if (dto.categoryId) {
      item.category = await this.categoriesService.findById(dto.categoryId);
    }

    const nextType = dto.type ?? item.type;
    const nextManageStock =
      nextType === ItemType.FOOD
        ? false
        : dto.manageStock ?? item.manageStock;
    const nextStock = dto.stock ?? item.stock;
    const nextMinStock = dto.minStock ?? item.minStock;

    this.validateTypeRules(
      nextType,
      nextManageStock,
      nextStock,
      nextMinStock,
    );

    if (dto.name !== undefined) item.name = dto.name;
    if (dto.description !== undefined) item.description = dto.description;
    if (dto.type !== undefined) item.type = dto.type;
    if (dto.price !== undefined) item.price = dto.price;
    if (dto.cost !== undefined) item.cost = dto.cost;
    if (dto.available !== undefined) item.available = dto.available;
    if (dto.expirationDate !== undefined) {
      item.expirationDate = dto.expirationDate;
    }

    item.manageStock = nextManageStock;

    if (nextType === ItemType.FOOD) {
      item.stock = null;
      item.minStock = null;
    } else {
      item.stock = nextManageStock ? nextStock ?? 0 : null;
      item.minStock = nextMinStock ?? null;
    }

    return this.itemsRepository.save(item);
  }

  async toggleAvailability(id: string): Promise<Item> {
    const item = await this.findById(id);
    item.available = !item.available;
    return this.itemsRepository.save(item);
  }
}
