/**
 * Custom address routes
 */

export default {
  routes: [
    {
      method: 'GET',
      path: '/customer/me/addresses',
      handler: 'api::address.address.findMyAddresses',
      info: { type: 'content-api' },
      config: {
        auth: { scope: [] },
      },
    },
    {
      method: 'POST',
      path: '/customer/me/addresses',
      handler: 'api::address.address.createMyAddress',
      info: { type: 'content-api' },
      config: {
        auth: { scope: [] },
      },
    },
    {
      method: 'PUT',
      path: '/customer/me/addresses/:documentId',
      handler: 'api::address.address.updateMyAddress',
      info: { type: 'content-api' },
      config: {
        auth: { scope: [] },
      },
    },
    {
  method: 'DELETE',
  path: '/customer/me/addresses/:documentId',
  handler: 'address.deleteMyAddress',
  config: {
    auth: { scope: [] },
  },
  info: { type: 'content-api' },
},
  ],
};