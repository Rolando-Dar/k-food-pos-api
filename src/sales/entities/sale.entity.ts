import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  PaymentMethod,
  SaleStatus,
  SaleType,
} from '../../common/enums';
import { User } from '../../users/entities/user.entity';
import { SaleDetail } from './sale-detail.entity';
import { decimalTransformer } from '../../common/strategies/decimal.transformer';

@Entity('sales')
export class Sale {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40, unique: true })
  saleCode: string;

  @Column({ type: 'timestamp' })
  saleDate: Date;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  subtotal: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  discount: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  total: number;

  @Column({ type: 'enum', enum: PaymentMethod })
  paymentMethod: PaymentMethod;

  @Column({ type: 'enum', enum: SaleType })
  saleType: SaleType;

  @Column({ type: 'enum', enum: SaleStatus, default: SaleStatus.COMPLETED })
  status: SaleStatus;

  @ManyToOne(() => User, (user) => user.sales, { nullable: false, eager: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @OneToMany(() => SaleDetail, (detail) => detail.sale, {
    cascade: true,
    eager: true,
  })
  details: SaleDetail[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
