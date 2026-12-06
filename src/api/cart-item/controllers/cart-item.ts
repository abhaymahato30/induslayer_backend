
import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::cart-item.cart-item',
  ({ strapi }) => ({

    // ==========================================
    // ADD PRODUCT TO CART
    // ==========================================
    async addMyCartItem(ctx) {
      try {
        const userId = ctx.state.user?.id;

        if (!userId) {
          return ctx.unauthorized('Authentication required.');
        }

        const body = ctx.request.body ?? {};
        const { productDocumentId, variantDocumentId, quantity } = body;

        if (
          !productDocumentId ||
          typeof productDocumentId !== 'string'
        ) {
          return ctx.badRequest('Valid productDocumentId is required.');
        }

        if (
          variantDocumentId !== undefined &&
          (typeof variantDocumentId !== 'string' || !variantDocumentId)
        ) {
          return ctx.badRequest('Invalid variantDocumentId.');
        }

        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
          return ctx.badRequest(
            'Quantity must be an integer between 1 and 100.'
          );
        }

        const customer = await strapi
          .documents('api::customer.customer')
          .findFirst({
            filters: {
              users_permissions_user: {
                id: { $eq: userId },
              },
            },
          });

        if (!customer) {
          return ctx.notFound('Customer profile not found.');
        }

        const cart = await strapi
          .documents('api::cart.cart')
          .findFirst({
            filters: {
              customer: {
                id: { $eq: customer.id },
              },
              cart_status: {
                $eq: 'active',
              },
            },
          });

        if (!cart) {
          return ctx.notFound(
            'Active cart not found. Create your cart first.'
          );
        }

        const product = await strapi
          .documents('api::product.product')
          .findOne({
            documentId: productDocumentId,
            status: 'published',
            populate: {
              inventory: true,
              product_variants: true,
            },
          });

        if (!product || !product.publishedAt) {
          return ctx.badRequest(
            'Product is unavailable or unpublished.'
          );
        }

        if (product.requiresQuotations) {
          return ctx.badRequest(
            'This product requires a quotation and cannot be added to the cart.'
          );
        }

        if (cart.currency !== product.currency) {
          return ctx.badRequest(
            'Product currency does not match cart currency.'
          );
        }

        let variant: any = null;

        if (variantDocumentId) {
          variant = await strapi
            .documents('api::product-variant.product-variant')
            .findOne({
              documentId: variantDocumentId,
              status: 'published',
              populate: {
                product: true,
                inventory: true,
              },
            });

          if (
            !variant ||
            !variant.publishedAt ||
            !variant.isActive
          ) {
            return ctx.badRequest(
              'Product variant is unavailable or inactive.'
            );
          }

          if (variant.product?.documentId !== product.documentId) {
            return ctx.badRequest(
              'Selected variant does not belong to this product.'
            );
          }
        }

        if (
          !variant &&
          (product.product_variants ?? []).length > 0
        ) {
          return ctx.badRequest(
            'Please select a product variant.'
          );
        }

        const unitPrice =
          variant?.price != null ? variant.price : product.price;

        if (!Number.isInteger(unitPrice) || unitPrice < 0) {
          return ctx.badRequest(
            'Product has an invalid price configuration.'
          );
        }

        const inventory = variant
          ? variant.inventory ?? null
          : product.inventory ?? null;

        if (!inventory) {
          return ctx.badRequest(
            'Inventory is not configured for this product.'
          );
        }

        const availableStock =
          inventory.quantity - inventory.reservedQuantity;

        const allowBackorder = inventory.allowBackorder === true;

        const existingItems = await strapi
          .documents('api::cart-item.cart-item')
          .findMany({
            filters: {
              cart: {
                id: { $eq: cart.id },
              },
              product: {
                id: { $eq: product.id },
              },
            },
            populate: {
              product_variant: true,
            },
          });

        const existingItem = existingItems.find((item: any) => {
          return (
            (item.product_variant?.documentId ?? null) ===
            (variant?.documentId ?? null)
          );
        });

        const finalQuantity =
          (existingItem?.quantity ?? 0) + quantity;

        if (finalQuantity > 100) {
          return ctx.badRequest(
            'Maximum quantity per cart item is 100.'
          );
        }

        if (!allowBackorder && finalQuantity > availableStock) {
          return ctx.conflict(
            `Insufficient stock. Available quantity: ${Math.max(
              availableStock,
              0
            )}.`
          );
        }

        const cartItemData: any = {
          quantity: finalQuantity,
          unitPrice,
          product: {
            connect: [{ documentId: product.documentId }],
          },
          cart: {
            connect: [{ documentId: cart.documentId }],
          },
        };

        if (variant) {
          cartItemData.product_variant = {
            connect: [{ documentId: variant.documentId }],
          };
        }

        let cartItem;
        let status;

        if (existingItem) {
          cartItem = await strapi
            .documents('api::cart-item.cart-item')
            .update({
              documentId: existingItem.documentId,
              data: {
                quantity: finalQuantity,
                unitPrice,
              },
              populate: {
                product: true,
                product_variant: true,
              },
            });

          status = 200;
        } else {
          cartItem = await strapi
            .documents('api::cart-item.cart-item')
            .create({
              data: cartItemData,
              populate: {
                product: true,
                product_variant: true,
              },
            });

          status = 201;
        }

        ctx.status = status;

        return {
          success: true,
          message: existingItem
            ? 'Cart item quantity updated successfully.'
            : 'Product added to cart successfully.',
          data: cartItem,
        };
      } catch (error) {
        strapi.log.error('Add cart item error:', error);

        return ctx.internalServerError(
          'Unable to add product to cart.'
        );
      }
    },

    // ==========================================
    // UPDATE CART ITEM QUANTITY
    // ==========================================
    async updateMyCartItem(ctx) {
      try {
        const userId = ctx.state.user?.id;

        if (!userId) {
          return ctx.unauthorized('Authentication required.');
        }

        const itemDocumentId = ctx.params.documentId;

        if (
          !itemDocumentId ||
          typeof itemDocumentId !== 'string'
        ) {
          return ctx.badRequest(
            'Valid cart item documentId is required.'
          );
        }

        const { quantity } = ctx.request.body ?? {};

        if (
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          quantity > 100
        ) {
          return ctx.badRequest(
            'Quantity must be an integer between 1 and 100.'
          );
        }

        const customer = await strapi
          .documents('api::customer.customer')
          .findFirst({
            filters: {
              users_permissions_user: {
                id: { $eq: userId },
              },
            },
          });

        if (!customer) {
          return ctx.notFound('Customer profile not found.');
        }

        const cart = await strapi
          .documents('api::cart.cart')
          .findFirst({
            filters: {
              customer: {
                id: { $eq: customer.id },
              },
              cart_status: {
                $eq: 'active',
              },
            },
          });

        if (!cart) {
          return ctx.notFound('Active cart not found.');
        }

        const cartItem = await strapi
          .documents('api::cart-item.cart-item')
          .findOne({
            documentId: itemDocumentId,
            populate: {
              cart: true,
              product: true,
              product_variant: true,
            },
          });

        if (!cartItem) {
          return ctx.notFound('Cart item not found.');
        }

        if (cartItem.cart?.documentId !== cart.documentId) {
          return ctx.forbidden(
            'You are not allowed to update this cart item.'
          );
        }

        const productDocumentId = cartItem.product?.documentId;

        if (!productDocumentId) {
          return ctx.badRequest('Cart item has no valid product.');
        }

        const product = await strapi
          .documents('api::product.product')
          .findOne({
            documentId: productDocumentId,
            status: 'published',
            populate: {
              inventory: true,
              product_variants: true,
            },
          });

        if (!product || !product.publishedAt) {
          return ctx.badRequest(
            'Product is unavailable or unpublished.'
          );
        }

        if (product.requiresQuotations) {
          return ctx.badRequest(
            'This product requires a quotation and cannot remain in the priced cart.'
          );
        }

        if (cart.currency !== product.currency) {
          return ctx.badRequest(
            'Product currency does not match cart currency.'
          );
        }

        let variant: any = null;

        const variantDocumentId =
          cartItem.product_variant?.documentId;

        if (variantDocumentId) {
          variant = await strapi
            .documents('api::product-variant.product-variant')
            .findOne({
              documentId: variantDocumentId,
              status: 'published',
              populate: {
                product: true,
                inventory: true,
              },
            });

          if (
            !variant ||
            !variant.publishedAt ||
            !variant.isActive
          ) {
            return ctx.badRequest(
              'Product variant is unavailable or inactive.'
            );
          }

          if (variant.product?.documentId !== product.documentId) {
            return ctx.badRequest(
              'Cart item variant does not belong to its product.'
            );
          }
        }

        if (
          !variant &&
          (product.product_variants ?? []).length > 0
        ) {
          return ctx.badRequest(
            'Please select a product variant.'
          );
        }

        const unitPrice =
          variant?.price != null ? variant.price : product.price;

        if (!Number.isInteger(unitPrice) || unitPrice < 0) {
          return ctx.badRequest(
            'Product has an invalid price configuration.'
          );
        }

        const inventory = variant
          ? variant.inventory ?? null
          : product.inventory ?? null;

        if (!inventory) {
          return ctx.badRequest(
            'Inventory is not configured for this product.'
          );
        }

        const availableStock =
          inventory.quantity - inventory.reservedQuantity;

        const allowBackorder =
          inventory.allowBackorder === true;

        if (!allowBackorder && quantity > availableStock) {
          return ctx.conflict(
            `Insufficient stock. Available quantity: ${Math.max(
              availableStock,
              0
            )}.`
          );
        }

        const updatedItem = await strapi
          .documents('api::cart-item.cart-item')
          .update({
            documentId: cartItem.documentId,
            data: {
              quantity,
              unitPrice,
            },
            populate: {
              product: true,
              product_variant: true,
            },
          });

        ctx.status = 200;

        return {
          success: true,
          message: 'Cart item quantity updated successfully.',
          data: updatedItem,
        };
      } catch (error) {
        strapi.log.error('Update cart item error:', error);

        return ctx.internalServerError(
          'Unable to update cart item.'
        );
      }
    },

    // ==========================================
    // REMOVE CART ITEM
    // ==========================================
    async removeMyCartItem(ctx) {
      try {
        const userId = ctx.state.user?.id;

        if (!userId) {
          return ctx.unauthorized('Authentication required.');
        }

        const itemDocumentId = ctx.params.documentId;

        if (
          !itemDocumentId ||
          typeof itemDocumentId !== 'string'
        ) {
          return ctx.badRequest(
            'Valid cart item documentId is required.'
          );
        }

        const customer = await strapi
          .documents('api::customer.customer')
          .findFirst({
            filters: {
              users_permissions_user: {
                id: { $eq: userId },
              },
            },
          });

        if (!customer) {
          return ctx.notFound('Customer profile not found.');
        }

        const cart = await strapi
          .documents('api::cart.cart')
          .findFirst({
            filters: {
              customer: {
                id: { $eq: customer.id },
              },
              cart_status: {
                $eq: 'active',
              },
            },
          });

        if (!cart) {
          return ctx.notFound('Active cart not found.');
        }

        const cartItem = await strapi
          .documents('api::cart-item.cart-item')
          .findOne({
            documentId: itemDocumentId,
            populate: {
              cart: true,
            },
          });

        if (!cartItem) {
          return ctx.notFound('Cart item not found.');
        }

        if (cartItem.cart?.documentId !== cart.documentId) {
          return ctx.forbidden(
            'You are not allowed to remove this cart item.'
          );
        }

        await strapi
          .documents('api::cart-item.cart-item')
          .delete({
            documentId: cartItem.documentId,
          });

        ctx.status = 200;

        return {
          success: true,
          message: 'Cart item removed successfully.',
          data: {
            documentId: itemDocumentId,
          },
        };
      } catch (error) {
        strapi.log.error('Remove cart item error:', error);

        return ctx.internalServerError(
          'Unable to remove cart item.'
        );
      }
    },

    // ==========================================
    // CLEAR ENTIRE CART
    // ==========================================
    async clearMyCart(ctx) {
      try {
        const userId = ctx.state.user?.id;

        if (!userId) {
          return ctx.unauthorized('Authentication required.');
        }

        const customer = await strapi
          .documents('api::customer.customer')
          .findFirst({
            filters: {
              users_permissions_user: {
                id: { $eq: userId },
              },
            },
          });

        if (!customer) {
          return ctx.notFound('Customer profile not found.');
        }

        const cart = await strapi
          .documents('api::cart.cart')
          .findFirst({
            filters: {
              customer: {
                id: { $eq: customer.id },
              },
              cart_status: {
                $eq: 'active',
              },
            },
          });

        if (!cart) {
          return ctx.notFound('Active cart not found.');
        }

        let deletedCount = 0;

        while (true) {
          const cartItems = await strapi
            .documents('api::cart-item.cart-item')
            .findMany({
              filters: {
                cart: {
                  id: { $eq: cart.id },
                },
              },
              pagination: {
                page: 1,
                pageSize: 100,
              },
            });

          if (!cartItems.length) {
            break;
          }

          for (const item of cartItems) {
            await strapi
              .documents('api::cart-item.cart-item')
              .delete({
                documentId: item.documentId,
              });

            deletedCount++;
          }
        }

        ctx.status = 200;

        return {
          success: true,
          message: 'Cart cleared successfully.',
          data: {
            cartDocumentId: cart.documentId,
            deletedCount,
          },
        };

      } catch (error) {
        strapi.log.error('Clear cart error:', error);

        return ctx.internalServerError(
          'Unable to clear cart.'
        );
      }
    },

  })
);
