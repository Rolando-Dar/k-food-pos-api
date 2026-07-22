export enum CategoryType {
  FOOD = 'FOOD',
  PRODUCT = 'PRODUCT',
}

export enum ItemType {
  FOOD = 'FOOD',
  PRODUCT = 'PRODUCT',
}

export enum PaymentMethod {
  CASH = 'CASH',
  QR = 'QR',
  CARD = 'CARD',
  TRANSFER = 'TRANSFER',
}

export enum SaleType {
  LOCAL = 'LOCAL',
  TAKEAWAY = 'TAKEAWAY',
}

export enum SaleStatus {
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum StockMovementType {
  IN = 'IN',
  OUT = 'OUT',
  ADJUSTMENT = 'ADJUSTMENT',
}

export enum StockMovementReason {
  SALE = 'SALE',
  STOCK_PURCHASE = 'STOCK_PURCHASE',
  MANUAL_ADJUSTMENT = 'MANUAL_ADJUSTMENT',
  DAMAGED_PRODUCT = 'DAMAGED_PRODUCT',
  EXPIRED_PRODUCT = 'EXPIRED_PRODUCT',
  SALE_CANCELLED = 'SALE_CANCELLED',
}

export enum StockStatus {
  OK = 'OK',
  LOW_STOCK = 'LOW_STOCK',
  OUT_OF_STOCK = 'OUT_OF_STOCK',
}
