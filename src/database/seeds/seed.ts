import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { SnakeNamingStrategy } from '../../common/strategies/snake-naming.strategy';
import { User } from '../../users/entities/user.entity';
import { Category } from '../../categories/entities/category.entity';
import { Item } from '../../items/entities/item.entity';
import { Sale } from '../../sales/entities/sale.entity';
import { SaleDetail } from '../../sales/entities/sale-detail.entity';
import { StockMovement } from '../../stock-movements/entities/stock-movement.entity';
import { CategoryType, ItemType } from '../../common/enums';

loadEnv();

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: process.env.DB_DATABASE ?? 'k_food_pos',
  entities: [User, Category, Item, Sale, SaleDetail, StockMovement],
  namingStrategy: new SnakeNamingStrategy(),
  synchronize: true,
});

async function seed() {
  await dataSource.initialize();
  console.log('📦 Conectado a la base de datos. Sembrando datos...');

  const userRepo = dataSource.getRepository(User);
  const categoryRepo = dataSource.getRepository(Category);
  const itemRepo = dataSource.getRepository(Item);

  // --- Admin user ---
  const existingAdmin = await userRepo.findOne({
    where: { username: 'admin' },
  });
  if (!existingAdmin) {
    const password = await bcrypt.hash('admin123', 10);
    await userRepo.save(
      userRepo.create({
        name: 'Dueña',
        username: 'admin',
        password,
        active: true,
      }),
    );
    console.log('✅ Usuario admin creado (admin / admin123)');
  } else {
    console.log('ℹ️  Usuario admin ya existe, se omite.');
  }

  // --- Categories ---
  const categoryDefs: { name: string; type: CategoryType }[] = [
    { name: 'Ramen', type: CategoryType.FOOD },
    { name: 'Pollo coreano', type: CategoryType.FOOD },
    { name: 'Yakisoba', type: CategoryType.FOOD },
    { name: 'Snacks', type: CategoryType.PRODUCT },
    { name: 'Bebidas coreanas', type: CategoryType.PRODUCT },
    { name: 'Fideos instantáneos', type: CategoryType.PRODUCT },
    { name: 'Salsas', type: CategoryType.PRODUCT },
  ];

  const categories: Record<string, Category> = {};
  for (const def of categoryDefs) {
    let category = await categoryRepo.findOne({ where: { name: def.name } });
    if (!category) {
      category = await categoryRepo.save(categoryRepo.create(def));
    }
    categories[def.name] = category;
  }
  console.log('✅ Categorías listas.');

  // --- Items FOOD ---
  const foodItems = [
    { name: 'Ramen clásico', price: 35, category: 'Ramen' },
    { name: 'Dakgangjeong', price: 45, category: 'Pollo coreano' },
    { name: 'Alitas dakgangjeong', price: 42, category: 'Pollo coreano' },
    { name: 'Yakisoba', price: 38, category: 'Yakisoba' },
  ];

  for (const f of foodItems) {
    const exists = await itemRepo.findOne({ where: { name: f.name } });
    if (!exists) {
      await itemRepo.save(
        itemRepo.create({
          name: f.name,
          type: ItemType.FOOD,
          category: categories[f.category],
          price: f.price,
          manageStock: false,
          stock: null,
          minStock: null,
          available: true,
        }),
      );
    }
  }

  // --- Items PRODUCT ---
  const productItems = [
    {
      name: 'Shin Ramyun',
      price: 18,
      stock: 20,
      minStock: 5,
      category: 'Fideos instantáneos',
    },
    {
      name: 'Bebida coreana de uva',
      price: 15,
      stock: 12,
      minStock: 6,
      category: 'Bebidas coreanas',
    },
    {
      name: 'Snack coreano picante',
      price: 12,
      stock: 3,
      minStock: 5,
      category: 'Snacks',
    },
    {
      name: 'Salsa gochujang',
      price: 28,
      stock: 4,
      minStock: 3,
      category: 'Salsas',
    },
  ];

  for (const p of productItems) {
    const exists = await itemRepo.findOne({ where: { name: p.name } });
    if (!exists) {
      await itemRepo.save(
        itemRepo.create({
          name: p.name,
          type: ItemType.PRODUCT,
          category: categories[p.category],
          price: p.price,
          manageStock: true,
          stock: p.stock,
          minStock: p.minStock,
          available: true,
        }),
      );
    }
  }
  console.log('✅ Items (platos y productos) listos.');

  await dataSource.destroy();
  console.log('🎉 Seed completado.');
}

seed().catch((err) => {
  console.error('❌ Error en el seed:', err);
  process.exit(1);
});
