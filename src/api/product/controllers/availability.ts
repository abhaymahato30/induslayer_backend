
import { factories } from '@strapi/strapi';

const PRODUCT_UID = 'api::product.product';

export default factories.createCoreController(
  PRODUCT_UID,
  ({ strapi }) => ({

    async getAvailability(ctx) {
      const { documentId } = ctx.params;
      const { variantDocumentId } = ctx.query;

      // Validate product documentId
      if (
        typeof documentId !== 'string' ||
        !documentId.trim()
      ) {
        return ctx.badRequest('Invalid product documentId');
      }

      // Validate variant documentId
      if (
        variantDocumentId !== undefined &&
        (
          typeof variantDocumentId !== 'string' ||
          !variantDocumentId.trim()
        )
      ) {
        return ctx.badRequest('Invalid variant documentId');
      }

      // Fetch published product with inventory
      const product = await strapi.documents(PRODUCT_UID).findOne({
        documentId,
        status: 'published',
        populate: {
          inventory: true,
          product_variants: {
            populate: {
              inventory: true,
            },
          },
        },
      });

      if (!product) {
        return ctx.notFound('Published product not found');
      }

      const variants = product.product_variants ?? [];

      // Find selected variant
      const selectedVariant = variantDocumentId
        ? variants.find(
            (variant) =>
              variant.documentId === variantDocumentId
          )
        : null;

      // Validate variant ownership
      if (variantDocumentId && !selectedVariant) {
        return ctx.notFound(
          'Variant does not belong to this product'
        );
      }

      // Validate variant status
      if (selectedVariant && !selectedVariant.isActive) {
        return ctx.badRequest('Product variant is inactive');
      }

      // Handle quotation-only products
      if (product.requiresQuotations) {
        return ctx.send({
          data: {
            status: 'quotation_required',
            availableQuantity: null,
            allowBackorder: false,
          },
        });
      }

      // Require variant selection when variants exist
      if (variants.length > 0 && !selectedVariant) {
        return ctx.badRequest(
          'Please select a product variant'
        );
      }

      // Select correct inventory
      // Never fall back to parent inventory for variants
      const inventory = selectedVariant
        ? selectedVariant.inventory
        : product.inventory;

      // Handle missing inventory
      if (!inventory) {
        return ctx.send({
          data: {
            status: 'unknown',
            availableQuantity: null,
            allowBackorder: false,
          },
        });
      }

      // Null-safe inventory values
      const quantity = inventory.quantity ?? 0;
      const reservedQuantity = inventory.reservedQuantity ?? 0;
      const lowStockThreshold = inventory.lowStockThreshold ?? 5;

      // Calculate available stock
      const availableQuantity = Math.max(
        0,
        quantity - reservedQuantity
      );

      const allowBackorder = inventory.allowBackorder === true;

      // Determine stock status
      let status: string;

      if (availableQuantity === 0) {
        status = allowBackorder
          ? 'backorder'
          : 'out_of_stock';
      } else if (
        availableQuantity <= lowStockThreshold
      ) {
        status = 'low_stock';
      } else {
        status = 'in_stock';
      }

      // Return customer-facing availability
      ctx.send({
        data: {
          status,
          availableQuantity,
          allowBackorder,
        },
      });
    },

  })
);
