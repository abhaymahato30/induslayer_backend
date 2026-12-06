
import { factories } from '@strapi/strapi';

const INVENTORY_UID = 'api::inventory.inventory';
const PRODUCT_UID = 'api::product.product';
const VARIANT_UID = 'api::product-variant.product-variant';

export default factories.createCoreController(
  INVENTORY_UID,
  ({ strapi }) => ({
    async createInventory(ctx) {
      const body = ctx.request.body?.data;

      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return ctx.badRequest('Request body must contain a data object.');
      }

      const {
        productDocumentId,
        productVariantDocumentId,
        quantity,
        reservedQuantity = 0,
        lowStockThreshold = 5,
        allowBackorder = false,
      } = body;

      const hasProduct =
        typeof productDocumentId === 'string' &&
        productDocumentId.trim().length > 0;

      const hasVariant =
        typeof productVariantDocumentId === 'string' &&
        productVariantDocumentId.trim().length > 0;

      if (hasProduct === hasVariant) {
        return ctx.badRequest(
          'Provide exactly one of productDocumentId or productVariantDocumentId.'
        );
      }

      const isValidInteger = (value: unknown): value is number =>
        typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value >= 0;

      if (!isValidInteger(quantity)) {
        return ctx.badRequest('quantity must be a non-negative integer.');
      }

      if (
        !isValidInteger(reservedQuantity) ||
        !isValidInteger(lowStockThreshold)
      ) {
        return ctx.badRequest(
          'reservedQuantity and lowStockThreshold must be non-negative integers.'
        );
      }

      if (typeof allowBackorder !== 'boolean') {
        return ctx.badRequest('allowBackorder must be a boolean.');
      }

      if (!allowBackorder && reservedQuantity > quantity) {
        return ctx.badRequest(
          'reservedQuantity cannot exceed quantity when backorders are disabled.'
        );
      }

      let relationData: Record<string, unknown>;

      if (hasProduct) {
        const product = await strapi.documents(PRODUCT_UID).findOne({
          documentId: productDocumentId,
          status: 'published',
          populate: {
            product_variants: true,
            inventory: true,
          },
        });

        if (!product) {
          return ctx.notFound('Published product not found.');
        }

      if ((product.product_variants?.length ?? 0) > 0){
          return ctx.badRequest(
            'This product has variants. Create inventory for each variant instead.'
          );
        }

        if (product.inventory) {
          return ctx.throw(
            409,
            'Inventory already exists for this product.'
          );
        }

        relationData = {
          product: {
            connect: [{ documentId: productDocumentId }],
          },
        };
      } else {
        const variant = await strapi.documents(VARIANT_UID).findOne({
          documentId: productVariantDocumentId,
          status: 'published',
          populate: {
            product: true,
            inventory: true,
          },
        });

        if (!variant) {
          return ctx.notFound('Published product variant not found.');
        }

        if (!variant.isActive) {
          return ctx.badRequest(
            'Cannot create inventory for an inactive variant.'
          );
        }

        if (!variant.product) {
          return ctx.badRequest(
            'This variant is not linked to a product.'
          );
        }

        if (variant.inventory) {
          return ctx.throw(
            409,
            'Inventory already exists for this variant.'
          );
        }

        relationData = {
          product_variant: {
            connect: [{ documentId: productVariantDocumentId }],
          },
        };
      }

      const inventory = await strapi.documents(INVENTORY_UID).create({
        data: {
          quantity,
          reservedQuantity,
          lowStockThreshold,
          allowBackorder,
          ...relationData,
        },
        populate: {
          product: true,
          product_variant: true,
        },
      });

      return ctx.send({ data: inventory }, 201);
    },
  })
);
