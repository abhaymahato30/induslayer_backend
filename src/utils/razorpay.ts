import Razorpay from 'razorpay';
import { createHmac, timingSafeEqual } from 'node:crypto';

function getCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials are missing.');
  }

  if (!keyId.startsWith('rzp_test_')) {
    throw new Error('Only Razorpay test credentials are allowed.');
  }

  return { keyId, keySecret };
}

export function getRazorpayClient() {
  const { keyId, keySecret } = getCredentials();

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

// Verify the Checkout payment signature.
export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  if (
    typeof orderId !== 'string' ||
    typeof paymentId !== 'string' ||
    typeof signature !== 'string' ||
    !orderId ||
    !paymentId ||
    !/^[a-fA-F0-9]{64}$/.test(signature)
  ) {
    return false;
  }

  const { keySecret } = getCredentials();

  const expectedSignature = createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest();

  const receivedSignature = Buffer.from(signature, 'hex');

  return timingSafeEqual(
    expectedSignature,
    receivedSignature
  );
}

// Verify Razorpay webhook signature.
export function verifyRazorpayWebhookSignature(
  rawBody: string | Buffer,
  signature: string
): boolean {
  const webhookSecret =
    process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!webhookSecret) {
    throw new Error(
      'Razorpay webhook secret is missing.'
    );
  }

  if (
    typeof signature !== 'string' ||
    !/^[a-fA-F0-9]{64}$/.test(signature)
  ) {
    return false;
  }

  const expectedSignature = createHmac(
    'sha256',
    webhookSecret
  )
    .update(rawBody)
    .digest();

  const receivedSignature = Buffer.from(
    signature,
    'hex'
  );

  return timingSafeEqual(
    expectedSignature,
    receivedSignature
  );
}