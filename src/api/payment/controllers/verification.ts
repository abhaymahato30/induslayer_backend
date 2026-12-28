import { factories } from '@strapi/strapi';

import {
  verifyRazorpaySignature,
} from '../../../utils/razorpay';

import {
  synchronizePayment,
  PaymentSyncError,
  failPayment,
} from '../../../utils/paymentSettlement';

export default factories.createCoreController(
  'api::payment.payment',
  ({ strapi }) => ({
    async verifyPayment(ctx) {
      const userId = ctx.state.user?.id;

      if (!userId) {
        return ctx.unauthorized(
          'Authentication required.'
        );
      }

      const body = ctx.request.body;

      const allowedFields = [
        'orderDocumentId',
        'razorpay_order_id',
        'razorpay_payment_id',
        'razorpay_signature',
      ];

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some(
          (key) => !allowedFields.includes(key)
        )
      ) {
        return ctx.badRequest(
          'Invalid request body.'
        );
      }

      const {
        orderDocumentId,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      } = body;

      if (
        typeof orderDocumentId !== 'string' ||
        !orderDocumentId.trim() ||
        typeof razorpay_order_id !== 'string' ||
        !/^order_[a-zA-Z0-9]+$/.test(razorpay_order_id) ||
        typeof razorpay_payment_id !== 'string' ||
        !/^pay_[a-zA-Z0-9]+$/.test(razorpay_payment_id) ||
        typeof razorpay_signature !== 'string' ||
        !/^[a-fA-F0-9]{64}$/.test(razorpay_signature)
      ) {
        return ctx.badRequest(
          'Valid payment verification fields are required.'
        );
      }

      try {
        // Retrieve the authenticated customer.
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
          failPayment(
            404,
            'Customer profile not found.'
          );
        }

        if (customer.isActive === false) {
          failPayment(
            403,
            'Customer account is inactive.'
          );
        }

        // Verify order ownership.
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
          failPayment(404, 'Order not found.');
        }

        // Retrieve the corresponding payment.
        const payment = await strapi
          .documents('api::payment.payment')
          .findFirst({
            filters: {
              gatewayOrderId: {
                $eq: razorpay_order_id,
              },
              order: {
                id: { $eq: order.id },
              },
            },
          });

        if (!payment || !payment.gatewayOrderId) {
          failPayment(
            404,
            'Payment order not found.'
          );
        }

        // Verify signature using the stored gateway order ID.
        const validSignature = verifyRazorpaySignature(
          payment.gatewayOrderId,
          razorpay_payment_id,
          razorpay_signature
        );

        if (!validSignature) {
          failPayment(
            400,
            'Invalid payment signature.'
          );
        }

        // Reuse shared payment synchronization.
        const result = await synchronizePayment(
          strapi,
          {
            orderId: order.id,
            paymentRecordId: payment.id,
            gatewayOrderId: payment.gatewayOrderId,
            gatewayPaymentId: razorpay_payment_id,
            event: 'captured',
          }
        );

        if (result.outcome !== 'captured') {
          failPayment(
            409,
            'Payment verification is incomplete.'
          );
        }

        ctx.status = 200;

        ctx.body = {
          success: true,
          message: result.alreadyVerified
            ? 'Payment already verified.'
            : 'Payment verified successfully.',
          data: {
            orderDocumentId: order.documentId,
            paymentReference: payment.paymentReference,
            gatewayOrderId: razorpay_order_id,
            gatewayPaymentId: razorpay_payment_id,
            paymentStatus: 'captured',
            orderPaymentStatus: 'paid',
            orderStatus: result.orderStatus,
            requiresReview: ![
              'confirmed',
              'processing',
              'shipped',
              'delivered',
            ].includes(result.orderStatus),
          },
        };
      } catch (error) {
        if (error instanceof PaymentSyncError) {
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

        strapi.log.error(
          'Payment verification failed.'
        );

        return ctx.internalServerError(
          'Unable to verify payment.'
        );
      }
    },
  })
);