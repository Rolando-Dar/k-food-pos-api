import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ItemType } from '../../common/enums';
import { Category } from '../../categories/entities/category.entity';
import { decimalTransformer } from '../../common/strategies/decimal.transformer';

@Entity('items')
export class Item {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: ItemType })
  type: ItemType;

  @ManyToOne(() => Category, (category) => category.items, {
    eager: true,
    nullable: false,
  })
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  price: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  cost: number | null;

  @Column({ type: 'int', nullable: true })
  stock: number | null;

  @Column({ type: 'int', nullable: true })
  minStock: number | null;

  @Column({ type: 'boolean', default: false })
  manageStock: boolean;

  @Column({ type: 'boolean', default: true })
  available: boolean;

  @Column({ type: 'date', nullable: true })
  expirationDate: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
