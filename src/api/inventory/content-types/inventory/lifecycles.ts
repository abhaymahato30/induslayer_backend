
import { errors } from '@strapi/utils';

const UID = 'api::inventory.inventory';

type StockData = {
  quantity?: number;
  reservedQuantity?: number;
  lowStockThreshold?: number;
  allowBackorder?: boolean;
  isLowStock?: boolean;
  lastRestockedAt?: string | null;
};

function validateStock(
  quantity: number,
  reservedQuantity: number,
  allowBackorder: boolean
): void {
  if (!allowBackorder && reservedQuantity > quantity) {
    throw new errors.ValidationError(
      'Reserved quantity cannot exceed total quantity when backorders are disabled.'
    );
  }
}

function calculateLowStock(
  quantity: number,
  reservedQuantity: number,
  threshold: number
): boolean {
  return quantity - reservedQuantity <= threshold;
}

export default {
  async beforeCreate(event: any) {
    const data = event.params.data as StockData;

    const quantity = data.quantity ?? 0;
    const reserved = data.reservedQuantity ?? 0;
    const threshold = data.lowStockThreshold ?? 5;
    const backorder = data.allowBackorder ?? false;

    validateStock(quantity, reserved, backorder);

    data.isLowStock = calculateLowStock(
      quantity,
      reserved,
      threshold
    );

    // Set restocking date when inventory is initially created.
    if (quantity > 0 && !data.lastRestockedAt) {
      data.lastRestockedAt = new Date().toISOString();
    }
  },

  async beforeUpdate(event: any) {
    const where = event.params.where;
    const data = event.params.data as StockData;

    const existing = await strapi.db.query(UID).findOne({
      where
    });

    if (!existing) return;

    const quantity = data.quantity ?? existing.quantity ?? 0;
    const reserved = data.reservedQuantity ?? existing.reservedQuantity ?? 0;
    const threshold = data.lowStockThreshold ?? existing.lowStockThreshold ?? 5;
    const backorder = data.allowBackorder ?? existing.allowBackorder ?? false;

    validateStock(quantity, reserved, backorder);

    // Automatically update restocking date when total quantity increases.
    if (quantity > (existing.quantity ?? 0)) {
      data.lastRestockedAt = new Date().toISOString();
    }

    // Recalculate low-stock status after every inventory update.
    data.isLowStock = calculateLowStock(
      quantity,
      reserved,
      threshold
    );
  }
};
