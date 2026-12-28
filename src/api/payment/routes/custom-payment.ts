export default {
  routes: [
    {
      method: 'POST',
      path: '/payments/create-order',
      handler: 'payment.createPaymentOrder',
      config: {
        auth: {
          scope: [],
        },
        policies: [],
        middlewares: [],
      },
    },
    {
      method: 'POST',
      path: '/payments/verify-payment',
      handler: 'verification.verifyPayment',
      config: {
        auth: {
          scope: [],
        },
        policies: [],
        middlewares: [],
      },
    },
  ],
};