
export default {
  routes: [
    {
      method: 'GET',
      path: '/products/:documentId/availability',
      handler: 'availability.getAvailability',
      config: {
        auth: false,
      },
    },
  ],
};
