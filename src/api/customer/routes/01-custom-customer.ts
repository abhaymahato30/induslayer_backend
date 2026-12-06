/**
 * Custom customer routes
 */

export default {
  routes: [
    {
      method: 'GET',
      path: '/customer/me',
      handler: 'api::customer.customer.me',
      info: {
        type: 'content-api',
      },
      config: {
        auth: {
          scope: [],
        },
      },
    },
    {
      method: 'PUT',
      path: '/customer/me',
      handler: 'api::customer.customer.updateMe',
      info: {
        type: 'content-api',
      },
      config: {
        auth: {
          scope: [],
        },
      },
    },
  ],
};