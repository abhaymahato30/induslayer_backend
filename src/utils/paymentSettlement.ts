import type { Core } from '@strapi/strapi';

import { getRazorpayClient } from './razorpay';

export class PaymentSyncError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

export function failPayment(
  status: number,
  message: string
): never {
  throw new PaymentSyncError(status, message);
}

type PaymentTarget = {
  orderId: number | string;
  paymentRecordId: number | string;
  gatewayOrderId: string;
  gatewayPaymentId: string;
  event: 'captured' | 'failed';
};

type PaymentSyncResult =
  | {
      outcome: 'captured';
      alreadyVerified: boolean;
      orderStatus: string;
    }
  | {
      outcome: 'failed' | 'ignored';
    };

export async function synchronizePayment(
  strapi: Core.Strapi,
  target: PaymentTarget
): Promise<PaymentSyncResult> {
  const razorpay = getRazorpayClient();

  // Retrieve the actual payment from Razorpay.
  const gatewayPayment =
    await razorpay.payments.fetch(
      target.gatewayPaymentId
    );

  // Validate gateway payment ownership.
  if (
    gatewayPayment.id !== target.gatewayPaymentId ||
    gatewayPayment.order_id !== target.gatewayOrderId
  ) {
    failPayment(
      400,
      'Payment does not match the order.'
    );
  }

  const captured =
    gatewayPayment.status === 'captured';

  const failed =
    gatewayPayment.status === 'failed';

  if (!captured && target.event === 'captured') {
    failPayment(
      409,
      'Payment has not been captured yet.'
    );
  }

  if (!captured && !failed) {
    return {
      outcome: 'ignored',
    };
  }

  if (
    captured &&
    Number(gatewayPayment.amount_refunded) !== 0
  ) {
    failPayment(
      409,
      'This payment has already been refunded fully or partially.'
    );
  }

  return strapi.db.transaction(
    async ({ trx }): Promise<PaymentSyncResult> => {
      // Lock order record first.
      const lockedOrder = await trx('orders')
        .where({
          id: target.orderId,
        })
        .forUpdate()
        .first();

      if (!lockedOrder) {
        failPayment(
          404,
          'Order is unavailable.'
        );
      }

      // Lock payment record second.
      const lockedPayment = await trx('payments')
        .where({
          id: target.paymentRecordId,
        })
        .forUpdate()
        .first();

      if (!lockedPayment) {
        failPayment(
          404,
          'Payment record is unavailable.'
        );
      }

      if (
        lockedPayment.gateway_order_id !==
        target.gatewayOrderId
      ) {
        failPayment(
          409,
          'Payment order has changed.'
        );
      }

      // Convert rupees into paise.
      const orderAmount =
        lockedOrder.total_amount;

      const expectedAmount =
        orderAmount * 100;

      // Validate amount and currency.
      if (
        !Number.isSafeInteger(orderAmount) ||
        orderAmount < 1 ||
        lockedPayment.amount !== orderAmount ||
        !Number.isSafeInteger(expectedAmount) ||
        Number(gatewayPayment.amount) !== expectedAmount ||
        lockedOrder.currency !== 'INR' ||
        lockedPayment.currency !== 'INR' ||
        gatewayPayment.currency !== 'INR'
      ) {
        failPayment(
          409,
          'Payment amount or currency mismatch.'
        );
      }

      const now = new Date();

      // Handle failed payment attempts.
      if (failed) {
        // Never overwrite captured payments.
        if (
          lockedOrder.order_status !== 'pending' ||
          !['pending', 'failed'].includes(
            lockedOrder.payment_status
          ) ||
          !['created', 'pending', 'failed'].includes(
            lockedPayment.payment_status
          ) ||
          lockedPayment.gateway_payment_id
        ) {
          return {
            outcome: 'ignored',
          };
        }

        // Ignore repeated failure events.
        if (
          lockedOrder.payment_status === 'failed' &&
          lockedPayment.payment_status === 'failed'
        ) {
          return {
            outcome: 'ignored',
          };
        }

        await trx('payments')
          .where({
            id: lockedPayment.id,
          })
          .update({
            payment_status: 'failed',
            failure_reason:
              'A Razorpay payment attempt failed.',
            updated_at: now,
          });

        await trx('orders')
          .where({
            id: lockedOrder.id,
          })
          .update({
            payment_status: 'failed',
            updated_at: now,
          });

        return {
          outcome: 'failed',
        };
      }

      // Prevent duplicate captured-payment processing.
      if (
        lockedPayment.payment_status === 'captured' &&
        lockedPayment.gateway_payment_id ===
          target.gatewayPaymentId &&
        lockedOrder.payment_status === 'paid'
      ) {
        return {
          outcome: 'captured',
          alreadyVerified: true,
          orderStatus: lockedOrder.order_status,
        };
      }

      if (lockedOrder.payment_status === 'paid') {
        failPayment(
          409,
          'Order has already been paid.'
        );
      }

      // Validate current order payment status.
      if (
        !['pending', 'failed'].includes(
          lockedOrder.payment_status
        )
      ) {
        failPayment(
          409,
          'Invalid order payment status.'
        );
      }

      // Validate current payment status.
      if (
        ![
          'created',
          'pending',
          'authorized',
          'failed',
        ].includes(
          lockedPayment.payment_status
        )
      ) {
        failPayment(
          409,
          'Invalid payment status.'
        );
      }

      // Prevent association with another captured payment.
      if (
        lockedPayment.gateway_payment_id &&
        lockedPayment.gateway_payment_id !==
          target.gatewayPaymentId
      ) {
        failPayment(
          409,
          'A different payment is already associated.'
        );
      }

      // Map Razorpay payment methods to our schema.
      const supportedMethods = [
        'upi',
        'card',
        'netbanking',
        'wallet',
      ];

      const paymentMethod =
        supportedMethods.includes(
          gatewayPayment.method
        )
          ? gatewayPayment.method
          : 'other';

      // Check inventory reservation expiry.
      const reservationExpired =
        lockedOrder.reservation_expires_at &&
        new Date(
          lockedOrder.reservation_expires_at
        ).getTime() <= now.getTime();

      // Confirm eligible pending orders only.
      const nextOrderStatus =
        lockedOrder.order_status === 'pending' &&
        !reservationExpired
          ? 'confirmed'
          : lockedOrder.order_status;

      // Record captured payment.
      await trx('payments')
        .where({
          id: lockedPayment.id,
        })
        .update({
          gateway_payment_id:
            target.gatewayPaymentId,

          payment_method:
            paymentMethod,

          payment_status:
            'captured',

          paid_at:
            now,

          failure_reason:
            null,

          updated_at:
            now,
        });

      // Update the order atomically.
      await trx('orders')
        .where({
          id: lockedOrder.id,
        })
        .update({
          payment_status: 'paid',
          order_status: nextOrderStatus,
          updated_at: now,
        });

      // Inventory remains reserved until fulfilment.

      return {
        outcome: 'captured',
        alreadyVerified: false,
        orderStatus: nextOrderStatus,
      };
    }
  );
}