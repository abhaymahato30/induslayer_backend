
export default {
  routes: [
    {
      method: 'POST',
      path: '/cart/my-cart/items',
      handler: 'api::cart-item.cart-item.addMyCartItem',
      config: {
        auth: {
          scope: [],
        },
      },
    },
    {
      method: 'PUT',
      path: '/cart/my-cart/items/:documentId',
      handler: 'api::cart-item.cart-item.updateMyCartItem',
      config: {
        auth: {
          scope: [],
        },
      },
    },
    {
      method: 'DELETE',
      path: '/cart/my-cart/items/:documentId',
      handler: 'api::cart-item.cart-item.removeMyCartItem',
      config: {
        auth: {
          scope: [],
        },
      },
    },
        {
      method: 'DELETE',
      path: '/cart/my-cart/items',
      handler: 'api::cart-item.cart-item.clearMyCart',
      config: {
        auth: { scope: [] },
      },
    },
  ],
};
