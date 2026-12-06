
export default {
  routes: [
    {
      method: 'POST',
      path: '/inventories/create',
      handler: 'inventory.createInventory',
      config: {
        auth: {
          scope: ['api::inventory.inventory.createInventory'],
        },
      },
    },
  ],
};
