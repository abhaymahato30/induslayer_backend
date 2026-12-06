export default {
  routes: [
    {
      method: 'POST',
      path: '/checkout',
      handler: 'order.checkout',
      config: {
        auth: {
          scope: [],
        },
      },
    },
    {
      method: 'GET',
      path: '/orders/my-orders',
      handler: 'order.myOrders',
      config: {
        auth: {
          scope: [],
        },
      },
    },
    {
      method: 'GET',
      path: '/orders/my-orders/:documentId',
      handler: 'order.myOrderDetails',
      config: {
        auth: {
          scope: [],
        },
      },
    },
    {
      method: 'GET',
      path: '/orders/my-orders/:documentId/status',
      handler: 'order.myOrderStatus',
      config: {
        auth: {
          scope: [],
        },
      },
    },
  ],
};