import { factories } from '@strapi/strapi';
import { randomUUID } from 'node:crypto';

import { getRazorpayClient } from '../../../utils/razorpay';

class PaymentError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'PaymentError';
    this.status = status;
  }
}

function fail(status: number, message: string): never {
  throw new PaymentError(status, message);
}

export default factories.createCoreController(
  'api::payment.payment',
  ({ strapi }) => ({

    // ==========================================
    // CREATE RAZORPAY PAYMENT ORDER
    // ==========================================

    async createPaymentOrder(ctx) {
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
          (key) => key !== 'orderDocumentId'
        )
      ) {
        return ctx.badRequest('Invalid request body.');
      }

      const { orderDocumentId } = body;

      if (
        typeof orderDocumentId !== 'string' ||
        !orderDocumentId.trim()
      ) {
        return ctx.badRequest(
          'A valid orderDocumentId is required.'
        );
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
          return ctx.forbidden(
            'Customer account not found or inactive.'
          );
        }

        const result = await strapi.db.transaction(
          async ({ trx }) => {

            // Verify customer ownership.
            const order = await strapi
              .documents('api::order.order')
              .findFirst({
                filters: {
                  documentId: {
                    $eq: orderDocumentId.trim(),
                  },
                  customer: {
                    id: { $eq: customer.id },
                  },
                },
              });

            if (!order) {
              fail(404, 'Order not found.');
            }

            // Lock order to serialize payment creation.
            const lockedOrder = await trx('orders')
              .where({ id: order.id })
              .forUpdate()
              .first();

            if (!lockedOrder) {
              fail(404, 'Order not found.');
            }

            if (lockedOrder.payment_status === 'paid') {
              fail(409, 'This order has already been paid.');
            }

            if (lockedOrder.order_status !== 'pending') {
              fail(409, 'This order cannot accept payments.');
            }

            if (
              !['pending', 'failed'].includes(
                lockedOrder.payment_status
              )
            ) {
              fail(409, 'Invalid order payment status.');
            }

            // Check reservation expiry.
            if (
              lockedOrder.reservation_expires_at &&
              new Date(
                lockedOrder.reservation_expires_at
              ).getTime() <= Date.now()
            ) {
              fail(409, 'Order reservation has expired.');
            }

            // Calculate amount using server-side order total.
            const totalAmount = lockedOrder.total_amount;
            const currency = lockedOrder.currency || 'INR';

            if (
              typeof totalAmount !== 'number' ||
              !Number.isSafeInteger(totalAmount) ||
              totalAmount < 1
            ) {
              fail(400, 'Invalid order amount.');
            }

            if (currency !== 'INR') {
              fail(400, 'Unsupported payment currency.');
            }

            // Convert rupees into paise.
            const amountInPaise = totalAmount * 100;

            if (
              !Number.isSafeInteger(amountInPaise) ||
              amountInPaise < 100
            ) {
              fail(400, 'Invalid Razorpay payment amount.');
            }

            const razorpay = getRazorpayClient();

            // Find an existing payment for this order.
            const existingPayment = await strapi
              .documents('api::payment.payment')
              .findFirst({
                filters: {
                  order: {
                    id: { $eq: order.id },
                  },
                },
                sort: ['createdAt:desc'],
              });

            if (existingPayment) {

              // Validate existing payment status.
              if (
                !existingPayment.paymentStatus ||
                ['authorized', 'captured', 'refunded'].includes(
                  existingPayment.paymentStatus
                )
              ) {
                fail(
                  409,
                  'An existing payment requires reconciliation.'
                );
              }

              if (!existingPayment.gatewayOrderId) {
                fail(
                  409,
                  'Existing payment order requires reconciliation.'
                );
              }

              // Fetch existing Razorpay order.
              const gatewayOrder = await razorpay.orders.fetch(
                existingPayment.gatewayOrderId
              );

              // Verify existing payment amount and currency.
              if (
                Number(gatewayOrder.amount) !== amountInPaise ||
                gatewayOrder.currency !== currency ||
                existingPayment.amount !== totalAmount ||
                existingPayment.currency !== currency
              ) {
                fail(
                  409,
                  'Existing payment amount does not match the order.'
                );
              }

              if (
                gatewayOrder.status === 'paid' ||
                Number(gatewayOrder.amount_paid) > 0
              ) {
                fail(
                  409,
                  'Payment already received. Verification required.'
                );
              }

              if (
                !['created', 'attempted'].includes(
                  gatewayOrder.status
                )
              ) {
                fail(409, 'Payment order cannot be reused.');
              }

              // Return existing reusable Razorpay order.
              return {
                alreadyCreated: true,
                paymentReference:
                  existingPayment.paymentReference,
                order_id: existingPayment.gatewayOrderId,
                amount: amountInPaise,
                currency,
              };
            }

            // Generate unique payment reference.
            const paymentReference = `PAY-${randomUUID()}`;

            // Create Razorpay order.
            const gatewayOrder = await razorpay.orders.create({
              amount: amountInPaise,
              currency,
              receipt: paymentReference,
              notes: {
                orderDocumentId: order.documentId,
              },
            });

            // Validate Razorpay response.
            if (
              !gatewayOrder.id ||
              Number(gatewayOrder.amount) !== amountInPaise ||
              gatewayOrder.currency !== currency
            ) {
              fail(500, 'Invalid payment gateway response.');
            }

            // Save payment in PostgreSQL.
            const payment = await strapi
              .documents('api::payment.payment')
              .create({
                data: {
                  paymentReference,
                  gatewayOrderId: gatewayOrder.id,
                  amount: totalAmount,
                  currency,
                  paymentStatus: 'created',
                  order: order.documentId,
                },
              });

            return {
              alreadyCreated: false,
              paymentReference: payment.paymentReference,
              order_id: gatewayOrder.id,
              amount: amountInPaise,
              currency,
            };
          }
        );

        // Return API response.
        ctx.status = result.alreadyCreated ? 200 : 201;

        ctx.body = {
          success: true,
          message: result.alreadyCreated
            ? 'Existing payment order retrieved.'
            : 'Payment order created successfully.',
          data: {
            paymentReference: result.paymentReference,
            order_id: result.order_id,
            amount: result.amount,
            currency: result.currency,
          },
        };

      } catch (error) {
        if (error instanceof PaymentError) {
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

const err = error as any;

console.error('PAYMENT ERROR DETAILS:', {
  name: err?.name,
  message: err?.message,
  statusCode: err?.statusCode,
  code: err?.code,
  gatewayErrorCode: err?.error?.code,
  gatewayDescription: err?.error?.description,
  stack: err?.stack,
});

        return ctx.internalServerError(
          'Unable to create payment order.'
        );
      }
    },
  })
);