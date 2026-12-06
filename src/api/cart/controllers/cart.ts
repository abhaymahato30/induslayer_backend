
import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::cart.cart',
  ({ strapi }) => ({

    // GET /api/cart/my-cart
    async myCart(ctx) {
      const userId = ctx.state.user?.id;

      if (!userId) {
        return ctx.unauthorized('Authentication required');
      }

      const customer = await strapi.documents(
        'api::customer.customer'
      ).findFirst({
        filters: {
          users_permissions_user: {
            id: { $eq: userId },
          },
        },
      });

      if (!customer) {
        return ctx.notFound('Customer profile not found');
      }

      const cart = await strapi.documents(
        'api::cart.cart'
      ).findFirst({
        filters: {
          customer: {
            id: { $eq: customer.id },
          },
          cart_status: { $eq: 'active' },
        },
        populate: {
          cart_items: {
            populate: {
              product: {
                populate: {
                  inventory: true,
                  product_variants: true,
                },
              },
              product_variant: {
                populate: {
                  inventory: true,
                  product: true,
                },
              },
            },
          },
        },
      });

      if (!cart) {
        return ctx.notFound('No active cart found');
      }

      let subtotal = 0;

      const items = (cart.cart_items ?? []).map((item: any) => {
        const product = item.product;
        const variant = item.product_variant;

        let unitPrice: number | null = null;
        let unavailableReason: string | null = null;

        if (!product) {
          unavailableReason = 'Product is unavailable or unpublished';
        } else if (product.requiresQuotations) {
          unavailableReason = 'This product requires a quotation';
        } else if (
     variant && !variant.isActive
     
        ) {
          unavailableReason = 'Product variant is inactive or unpublished';
        } else if (
          variant &&
          variant.product?.documentId !== product.documentId
        ) {
          unavailableReason = 'Product variant does not belong to this product';
        } else if (
          !variant &&
          (product.product_variants ?? []).length > 0
        ) {
          unavailableReason = 'Please select a product variant';
        } else {
          const currentPrice =
            variant?.price !== null && variant?.price !== undefined
              ? variant.price
              : product.price;

          if (
            typeof currentPrice !== 'number' ||
            !Number.isInteger(currentPrice) ||
            currentPrice < 0
          ) {
            unavailableReason = 'Current product price is not configured';
          } else {
            unitPrice = currentPrice;
          }
        }

        const inventory = variant
          ? variant.inventory ?? null
          : (product?.product_variants ?? []).length > 0
            ? null
            : product?.inventory ?? null;

        if (!unavailableReason && !inventory) {
          unavailableReason = 'Inventory is not configured for this product';
        }

        const availableStock = inventory
          ? Math.max(
              0,
              inventory.quantity - inventory.reservedQuantity
            )
          : null;

        if (
          !unavailableReason &&
          inventory &&
          availableStock !== null &&
          availableStock < item.quantity &&
          !inventory.allowBackorder
        ) {
          unavailableReason = 'Insufficient stock';
        }

        const isAvailable = unavailableReason === null;

        if (isAvailable && unitPrice !== null) {
          subtotal += unitPrice * item.quantity;
        }

        return {
          documentId: item.documentId,
          quantity: item.quantity,
          unitPrice,
          lineTotal:
            isAvailable && unitPrice !== null
              ? unitPrice * item.quantity
              : null,
          isAvailable,
          unavailableReason,
          product: product
            ? {
                documentId: product.documentId,
                name: product.name,
                sku: product.sku,
                currency: product.currency,
              }
            : null,
          variant: variant
            ? {
                documentId: variant.documentId,
                sku: variant.sku,
                material: variant.material,
                size: variant.size,
                color: variant.color,
                finish: variant.finish,
              }
            : null,
        };
      });

      ctx.body = {
        data: {
          documentId: cart.documentId,
          status: cart.cart_status,
          currency: cart.currency,
          itemCount: items.reduce(
            (total: number, item: any) => total + item.quantity,
            0
          ),
          subtotal,
          items,
        },
      };
    },

    // POST /api/cart/my-cart
    async createMyCart(ctx) {
      const userId = ctx.state.user?.id;

      if (!userId) {
        return ctx.unauthorized('Authentication required');
      }

      const customer = await strapi.documents(
        'api::customer.customer'
      ).findFirst({
        filters: {
          users_permissions_user: {
            id: { $eq: userId },
          },
        },
      });

      if (!customer) {
        return ctx.notFound('Customer profile not found');
      }

      // Find an existing active cart.
      const existingCart = await strapi.documents(
        'api::cart.cart'
      ).findFirst({
        filters: {
          customer: {
            id: { $eq: customer.id },
          },
          cart_status: { $eq: 'active' },
        },
      });

      if (existingCart) {
        ctx.status = 200;
        ctx.body = {
          data: {
            documentId: existingCart.documentId,
            status: existingCart.cart_status,
            currency: existingCart.currency,
            itemCount: 0,
            subtotal: 0,
            items: [],
            message: 'Active cart already exists',
          },
        };
        return;
      }

      // Create a new active cart.
      const newCart = await strapi.documents(
        'api::cart.cart'
      ).create({
        data: {
          cart_status: 'active',
          currency: 'INR',
          customer: {
            documentId: customer.documentId,
          },
        },
      });

      ctx.status = 201;
      ctx.body = {
        data: {
          documentId: newCart.documentId,
          status: newCart.cart_status,
          currency: newCart.currency,
          itemCount: 0,
          subtotal: 0,
          items: [],
          message: 'Cart created successfully',
        },
      };
    },

  })
);
