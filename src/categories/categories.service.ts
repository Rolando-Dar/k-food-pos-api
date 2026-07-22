import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { Category } from './entities/category.entity';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { QueryCategoryDto } from './dto/query-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoriesRepository: Repository<Category>,
  ) {}

  async create(dto: CreateCategoryDto): Promise<Category> {
    const category = this.categoriesRepository.create({
      name: dto.name,
      type: dto.type,
      active: dto.active ?? true,
    });
    return this.categoriesRepository.save(category);
  }

  async findAll(query: QueryCategoryDto): Promise<Category[]> {
    const where: FindOptionsWhere<Category> = {};
    if (query.type !== undefined) where.type = query.type;
    if (query.active !== undefined) where.active = query.active;

    return this.categoriesRepository.find({
      where,
      order: { name: 'ASC' },
    });
  }

  async findById(id: string): Promise<Category> {
    const category = await this.categoriesRepository.findOne({
      where: { id },
    });
    if (!category) {
      throw new NotFoundException(`Categoría ${id} no encontrada`);
    }
    return category;
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<Category> {
    const category = await this.findById(id);
    Object.assign(category, dto);
    return this.categoriesRepository.save(category);
  }

  async toggleActive(id: string): Promise<Category> {
    const category = await this.findById(id);
    category.active = !category.active;
    return this.categoriesRepository.save(category);
  }
}
