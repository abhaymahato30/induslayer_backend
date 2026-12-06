export default {
  routes: [
    {
      method: 'GET',
      path: '/cart/my-cart',
      handler: 'api::cart.cart.myCart',
    },
    {
      method: 'POST',
      path: '/cart/my-cart',
      handler: 'api::cart.cart.createMyCart',
    },
  ],
};