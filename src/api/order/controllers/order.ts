
import { factories } from '@strapi/strapi';
import { randomUUID } from 'node:crypto';

class CheckoutError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'CheckoutError';
    this.status = status;
  }
}

function fail(status: number, message: string): never {
  throw new CheckoutError(status, message);
}

export default factories.createCoreController(
  'api::order.order',
  ({ strapi }) => ({

    // ==========================================
    // GET CUSTOMER ORDERS
    // ==========================================

    async myOrders(ctx) {
      const userId = ctx.state.user?.id;

      if (!userId) {
        return ctx.unauthorized('Authentication required.');
      }

      try {
        const customer = await strapi
          .documents('api::customer.customer')
          .findFirst({
            filters: {
              users_permissions_user: {
                id: { $eq: userId },
              },
            },
          });

        if (!customer || !customer.isActive) {
          return ctx.forbidden('Customer account not found or inactive.');
        }

        const {
          page = '1',
          pageSize = '10',
          orderStatus,
          paymentStatus,
        } = ctx.query;

        const currentPage = Number(page);
        const limit = Number(pageSize);

        if (
          !Number.isInteger(currentPage) ||
          currentPage < 1 ||
          !Number.isInteger(limit) ||
          limit < 1 ||
          limit > 100
        ) {
          return ctx.badRequest('Invalid pagination parameters.');
        }

        const validOrderStatuses = [
          'pending',
          'confirmed',
          'processing',
          'shipped',
          'delivered',
          'cancelled',
        ];

        const validPaymentStatuses = [
          'pending',
          'paid',
          'failed',
          'refunded',
          'partially_refunded',
        ];

        if (
          orderStatus &&
          (typeof orderStatus !== 'string' ||
            !validOrderStatuses.includes(orderStatus))
        ) {
          return ctx.badRequest('Invalid orderStatus filter.');
        }

        if (
          paymentStatus &&
          (typeof paymentStatus !== 'string' ||
            !validPaymentStatuses.includes(paymentStatus))
        ) {
          return ctx.badRequest('Invalid paymentStatus filter.');
        }

        const filters: any = {
          customer: {
            id: { $eq: customer.id },
          },
        };

        if (orderStatus) {
          filters.orderStatus = { $eq: orderStatus };
        }

        if (paymentStatus) {
          filters.paymentStatus = { $eq: paymentStatus };
        }

        const [orders, total] = await Promise.all([
          strapi.documents('api::order.order').findMany({
            filters,
            sort: ['createdAt:desc'],
            pagination: {
              page: currentPage,
              pageSize: limit,
            },
            populate: {
              order_items: true,
            },
          }),

          strapi.documents('api::order.order').count({
            filters,
          }),
        ]);

        ctx.body = {
          data: orders,
          meta: {
            pagination: {
              page: currentPage,
              pageSize: limit,
              pageCount: Math.ceil(total / limit),
              total,
            },
          },
        };
      } catch (error) {
        strapi.log.error('Fetching customer orders failed:', error);
        return ctx.internalServerError('Unable to fetch orders.');
      }
    },

    // ==========================================
    // GET SINGLE CUSTOMER ORDER
    // ==========================================

    async myOrderDetails(ctx) {
      const userId = ctx.state.user?.id;
      const { documentId } = ctx.params;

      if (!userId) {
        return ctx.unauthorized('Authentication required.');
      }

      if (!documentId) {
        return ctx.badRequest('Order documentId is required.');
      }

      try {
        const customer = await strapi
          .documents('api::customer.customer')
          .findFirst({
            filters: {
              users_permissions_user: {
                id: { $eq: userId },
              },
            },
          });

        if (!customer || !customer.isActive) {
          return ctx.forbidden('Customer account not found or inactive.');
        }

        const order = await strapi
          .documents('api::order.order')
          .findFirst({
            filters: {
              documentId: { $eq: documentId },
              customer: {
                id: { $eq: customer.id },
              },
            },
            populate: {
              order_items: true,
            },
          });

        if (!order) {
          return ctx.notFound('Order not found.');
        }

        ctx.body = {
          data: order,
        };
      } catch (error) {
        strapi.log.error('Fetching order details failed:', error);
        return ctx.internalServerError('Unable to fetch order details.');
      }
    },

    // ==========================================
    // GET CUSTOMER ORDER STATUS
    // ==========================================

    async myOrderStatus(ctx) {
      const userId = ctx.state.user?.id;
      const { documentId } = ctx.params;

      if (!userId) {
        return ctx.unauthorized('Authentication required.');
      }

      if (!documentId) {
        return ctx.badRequest('Order documentId is required.');
      }

      try {
        const customer = await strapi
          .documents('api::customer.customer')
          .findFirst({
            filters: {
              users_permissions_user: {
                id: { $eq: userId },
              },
            },
          });

        if (!customer || !customer.isActive) {
          return ctx.forbidden('Customer account not found or inactive.');
        }

        const order = await strapi
          .documents('api::order.order')
          .findFirst({
            filters: {
              documentId: { $eq: documentId },
              customer: {
                id: { $eq: customer.id },
              },
            },
          });

        if (!order) {
          return ctx.notFound('Order not found.');
        }

        ctx.body = {
          data: {
            documentId: order.documentId,
            orderNumber: order.orderNumber,
            orderStatus: order.orderStatus,
            paymentStatus: order.paymentStatus,
            createdAt: order.createdAt,
            updatedAt: order.updatedAt,
          },
        };
      } catch (error) {
        strapi.log.error('Fetching order status failed:', error);
        return ctx.internalServerError('Unable to fetch order status.');
      }
    },

    // ==========================================
    // CHECKOUT
    // ==========================================

    async checkout(ctx) {
      const userId = ctx.state.user?.id;

      if (!userId) {
        return ctx.unauthorized('Authentication required.');
      }

      const body = ctx.request.body;

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some(
          (key) => !['addressDocumentId', 'checkoutToken'].includes(key)
        )
      ) {
        return ctx.badRequest('Invalid request body.');
      }

      const { addressDocumentId, checkoutToken } = body;

      if (
        typeof addressDocumentId !== 'string' ||
        !addressDocumentId.trim()
      ) {
        return ctx.badRequest('A valid addressDocumentId is required.');
      }

      if (
        typeof checkoutToken !== 'string' ||
        checkoutToken.trim().length < 8 ||
        checkoutToken.trim().length > 100
      ) {
        return ctx.badRequest(
          'checkoutToken must contain between 8 and 100 characters.'
        );
      }

      try {
        const result = await strapi.db.transaction(async ({ trx }) => {
          const customer = await strapi
            .documents('api::customer.customer')
            .findFirst({
              filters: {
                users_permissions_user: {
                  id: { $eq: userId },
                },
              },
            });

          if (!customer || !customer.isActive) {
            fail(403, 'Customer account not found or inactive.');
          }

          // Check whether this checkout token was already processed.
          const existingOrder = await strapi
            .documents('api::order.order')
            .findFirst({
              filters: {
                checkoutToken: { $eq: checkoutToken.trim() },
              },
              populate: {
                customer: true,
                order_items: true,
              },
            });

          if (existingOrder) {
            if (existingOrder.customer?.id !== customer.id) {
              fail(409, 'This checkout token has already been used.');
            }

            return {
              order: existingOrder,
              alreadyProcessed: true,
            };
          }

          // Verify that the address belongs to this customer.
          const address = await strapi
            .documents('api::address.address')
            .findFirst({
              filters: {
                documentId: { $eq: addressDocumentId.trim() },
                customer: {
                  id: { $eq: customer.id },
                },
              },
            });

          if (!address) {
            fail(404, 'Address not found for this customer.');
          }

          // Find the customer's active cart.
          const initialCart = await strapi
            .documents('api::cart.cart')
            .findFirst({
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

          if (!initialCart) {
            fail(404, 'No active cart found.');
          }

          if (!initialCart.cart_items?.length) {
            fail(400, 'Your cart is empty.');
          }

          // Lock cart row to prevent simultaneous checkout.
          const lockedCart = await trx('carts')
            .where({ id: initialCart.id })
            .forUpdate()
            .first();

          if (!lockedCart || lockedCart.cart_status !== 'active') {
            fail(409, 'This cart has already been processed.');
          }

          // Reload cart after acquiring the lock.
          const cart = await strapi
            .documents('api::cart.cart')
            .findOne({
              documentId: initialCart.documentId,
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

          if (!cart || cart.cart_status !== 'active') {
            fail(409, 'Cart is no longer available for checkout.');
          }

          const cartItems = cart.cart_items || [];

          if (cartItems.length === 0) {
            fail(400, 'Your cart is empty.');
          }

          const orderLines: any[] = [];
          let subtotal = 0;

          for (const item of cartItems) {
            const quantity = Number(item.quantity);

            if (!Number.isInteger(quantity) || quantity <= 0) {
              fail(400, 'Cart contains an invalid item quantity.');
            }

            const cartProduct = item.product;

            if (!cartProduct?.documentId) {
              fail(400, 'A product in your cart is no longer available.');
            }

            // Fetch the latest published product.
            const product = await strapi
              .documents('api::product.product')
              .findOne({
                documentId: cartProduct.documentId,
                status: 'published',
                populate: {
                  inventory: true,
                  product_variants: true,
                },
              });

            if (!product) {
              fail(409, 'A product in your cart is no longer available.');
            }

            if (product.requiresQuotations) {
              fail(400, `${product.name} requires a quotation.`);
            }

            const variants = product.product_variants || [];
            let variant: any = null;

            if (variants.length > 0) {
              const cartVariant = item.product_variant;

              if (!cartVariant?.documentId) {
                fail(400, `Select a variant for ${product.name}.`);
              }

              variant = await strapi
                .documents('api::product-variant.product-variant')
                .findOne({
                  documentId: cartVariant.documentId,
                  status: 'published',
                  populate: {
                    inventory: true,
                    product: true,
                  },
                });

              if (
                !variant ||
                !variant.isActive ||
                variant.product?.documentId !== product.documentId
              ) {
                fail(
                  409,
                  `The selected variant for ${product.name} is unavailable.`
                );
              }
            } else if (item.product_variant) {
              fail(409, `The selected variant for ${product.name} is invalid.`);
            }

            const unitPrice = Number(
              variant ? variant.price : product.price
            );

            if (!Number.isInteger(unitPrice) || unitPrice < 0) {
              fail(409, `Invalid current price for ${product.name}.`);
            }

            const inventory = variant
              ? variant.inventory
              : product.inventory;

            if (!inventory?.id) {
              fail(409, `Inventory is not configured for ${product.name}.`);
            }

            // Lock inventory and read the latest stock.
            const lockedInventory = await trx('inventories')
              .where({ id: inventory.id })
              .forUpdate()
              .first();

            if (!lockedInventory) {
              fail(409, `Inventory is unavailable for ${product.name}.`);
            }

            const available =
              Number(lockedInventory.quantity) -
              Number(lockedInventory.reserved_quantity);

            if (
              !lockedInventory.allow_backorder &&
              available < quantity
            ) {
              fail(409, `Insufficient stock for ${product.name}.`);
            }

            // Reserve inventory within the transaction.
            await trx('inventories')
              .where({ id: inventory.id })
              .update({
                reserved_quantity:
                  Number(lockedInventory.reserved_quantity) + quantity,
              });

            const lineTotal = unitPrice * quantity;

            if (!Number.isSafeInteger(lineTotal)) {
              fail(400, 'Order amount is too large.');
            }

            subtotal += lineTotal;

            if (!Number.isSafeInteger(subtotal)) {
              fail(400, 'Order subtotal is too large.');
            }

            orderLines.push({
              productName: product.name,
              sku: product.sku,
              variantSku: variant?.sku || null,
              variantSpecifications: variant
                ? {
                    material: variant.material,
                    size: variant.size,
                    color: variant.color,
                    finish: variant.finish,
                  }
                : null,
              quantity,
              unitPrice,
              taxAmount: 0,
              lineTotal,
              selectedMaterial:
                item.selectedMaterial || variant?.material || null,
              selectedSize: item.selectedSize || variant?.size || null,
              selectedColor: item.selectedColor || variant?.color || null,
              product: product.documentId,
              product_variant: variant?.documentId || null,
            });
          }

          // Create order.
          const order = await strapi
            .documents('api::order.order')
            .create({
              data: {
                orderNumber: `ORD-${randomUUID()}`,
                checkoutToken: checkoutToken.trim(),
                subtotal,
                taxAmount: 0,
                shippingAmount: 0,
                discountAmount: 0,
                totalAmount: subtotal,
                currency: cart.currency || 'INR',
                paymentStatus: 'pending',
                orderStatus: 'pending',
                deliveryAddressSnapshot: JSON.parse(
                  JSON.stringify({
                    fullName: address.fullName,
                    phone: address.phone,
                    addressLine1: address.addressLine1,
                    addressLine2: address.addressLine2,
                    city: address.city,
                    state: address.state,
                    postalCode: address.postalCode,
                    country: address.country,
                  })
                ),
                customer: customer.documentId,
                cart: cart.documentId,
              },
            });

          // Create historical order item snapshots.
          for (const line of orderLines) {
            await strapi
              .documents('api::order-item.order-item')
              .create({
                data: {
                  ...line,
                  order: order.documentId,
                },
              });
          }

          // Convert cart only after order creation succeeds.
          await strapi
            .documents('api::cart.cart')
            .update({
              documentId: cart.documentId,
              data: {
                cart_status: 'converted',
              },
            });

          const populatedOrder = await strapi
            .documents('api::order.order')
            .findOne({
              documentId: order.documentId,
              populate: {
                order_items: true,
              },
            });

          return {
            order: populatedOrder,
            alreadyProcessed: false,
          };
        });

        ctx.status = result.alreadyProcessed ? 200 : 201;

        ctx.body = {
          message: result.alreadyProcessed
            ? 'Checkout was already processed.'
            : 'Order created successfully.',
          data: result.order,
        };
      } catch (error: any) {
        if (error instanceof CheckoutError) {
          ctx.status = error.status;
          ctx.body = {
            data: null,
            error: {
              status: error.status,
              message: error.message,
            },
          };
          return;
        }

        strapi.log.error('Checkout failed:', error);

        ctx.status = 500;
        ctx.body = {
          data: null,
          error: {
            status: 500,
            message: 'Checkout failed. No order was created.',
          },
        };
      }
    },
  })
);
