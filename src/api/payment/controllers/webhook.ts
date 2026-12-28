import { factories } from '@strapi/strapi';

import {
  verifyRazorpayWebhookSignature,
} from '../../../utils/razorpay';

import {
  synchronizePayment,
} from '../../../utils/paymentSettlement';

export default factories.createCoreController(
  'api::payment.payment',
  ({ strapi }) => ({
    async razorpayWebhook(ctx) {
      const signature = ctx.get(
        'x-razorpay-signature'
      );

      if (!signature) {
        return ctx.badRequest(
          'Webhook signature is required.'
        );
      }

      // Access the original, unmodified request body.
      const parsedBody = ctx.request.body as
        | Record<symbol, unknown>
        | undefined;

      const request = ctx.request as typeof ctx.request & {
        rawBody?: unknown;
      };

      const rawBody =
        parsedBody?.[Symbol.for('unparsedBody')] ??
        request.rawBody;

      if (
        typeof rawBody !== 'string' &&
        !Buffer.isBuffer(rawBody)
      ) {
        return ctx.badRequest(
          'Raw webhook body is unavailable.'
        );
      }

      try {
        // Verify authenticity before processing the event.
        const validSignature =
          verifyRazorpayWebhookSignature(
            rawBody,
            signature
          );

        if (!validSignature) {
          return ctx.badRequest(
            'Invalid webhook signature.'
          );
        }

        const webhook = JSON.parse(
          typeof rawBody === 'string'
            ? rawBody
            : rawBody.toString('utf8')
        );

        const event = webhook?.event;

        // Only process supported payment events.
        if (
          event !== 'payment.captured' &&
          event !== 'payment.failed'
        ) {
          ctx.status = 200;

          ctx.body = {
            success: true,
            message: 'Unsupported event ignored.',
          };

          return;
        }

        const entity = webhook?.payload?.payment?.entity;

        const gatewayPaymentId = entity?.id;
        const gatewayOrderId = entity?.order_id;

        if (
          typeof gatewayPaymentId !== 'string' ||
          !/^pay_[a-zA-Z0-9]+$/.test(gatewayPaymentId)
        ) {
          return ctx.badRequest(
            'Invalid gateway payment ID.'
          );
        }

        // Ignore payments unrelated to gateway orders.
        if (!gatewayOrderId) {
          ctx.status = 200;

          ctx.body = {
            success: true,
            message: 'Payment without order ignored.',
          };

          return;
        }

        if (
          typeof gatewayOrderId !== 'string' ||
          !/^order_[a-zA-Z0-9]+$/.test(gatewayOrderId)
        ) {
          return ctx.badRequest(
            'Invalid gateway order ID.'
          );
        }

        // Find the local payment record.
        const payment = await strapi
          .documents('api::payment.payment')
          .findFirst({
            filters: {
              gatewayOrderId: {
                $eq: gatewayOrderId,
              },
            },
            populate: {
              order: true,
            },
          });

        const order = payment?.order;

        if (!payment || !order?.id) {
          strapi.log.warn(
            `Unmatched Razorpay webhook order: ${gatewayOrderId}`
          );

          ctx.status = 200;

          ctx.body = {
            success: true,
            message: 'Unmatched payment ignored.',
          };

          return;
        }

        // Reuse the existing payment synchronization logic.
        const result = await synchronizePayment(
          strapi,
          {
            orderId: order.id,
            paymentRecordId: payment.id,
            gatewayOrderId,
            gatewayPaymentId,
            event:
              event === 'payment.captured'
                ? 'captured'
                : 'failed',
          }
        );

        strapi.log.info(
          `Razorpay webhook processed: ${event}, outcome: ${result.outcome}`
        );

        ctx.status = 200;

        ctx.body = {
          success: true,
          event,
          outcome: result.outcome,
        };
      } catch (error) {
        strapi.log.error(
          'Razorpay webhook processing failed:',
          error instanceof Error
            ? error.message
            : 'Unknown error'
        );

        // Non-2xx response allows Razorpay to retry delivery.
        return ctx.internalServerError(
          'Unable to process webhook.'
        );
      }
    },
  })
);