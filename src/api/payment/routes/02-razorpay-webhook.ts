export default {
  routes: [
    {
      method: 'POST',
      path: '/payments/webhook',
      handler: 'webhook.razorpayWebhook',
      config: {
        auth: false,
        policies: [],
        middlewares: [],
      },
    },
  ],
};