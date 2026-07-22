import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ItemType } from '../../common/enums';
import { Item } from '../../items/entities/item.entity';
import { Sale } from './sale.entity';
import { decimalTransformer } from '../../common/strategies/decimal.transformer';

@Entity('sale_details')
export class SaleDetail {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Sale, (sale) => sale.details, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sale_id' })
  sale: Sale;

  @ManyToOne(() => Item, { nullable: false, eager: true })
  @JoinColumn({ name: 'item_id' })
  item: Item;

  // --- Historical snapshot. Persisted even if the Item later changes. ---
  @Column({ type: 'varchar', length: 150 })
  itemName: string;

  @Column({ type: 'enum', enum: ItemType })
  itemType: ItemType;

  @Column({ type: 'int' })
  quantity: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  unitPrice: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  subtotal: number;

  @CreateDateColumn()
  createdAt: Date;
}
