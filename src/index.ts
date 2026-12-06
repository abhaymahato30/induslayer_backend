import type { Core } from '@strapi/strapi';

export default {
  register() {},

  bootstrap({ strapi }: { strapi: Core.Strapi }) {
    strapi.db.lifecycles.subscribe({
      models: ['plugin::users-permissions.user'],

      async afterCreate(event: any) {
        const user = event.result;

        if (!user?.id) return;

        try {
          const existingProfiles = await strapi
            .documents('api::customer.customer')
            .findMany({
              filters: {
                users_permissions_user: {
                  id: { $eq: user.id },
                },
              },
            });

          if (existingProfiles.length > 0) return;

          await strapi.documents('api::customer.customer').create({
            data: {
              fullName:
                user.username || user.email?.split('@')[0] || 'Customer',
              isActive: true,
              users_permissions_user: user.id,
            },
          });

          strapi.log.info(
            `Customer profile created for user ${user.id}`
          );
        } catch (error) {
          strapi.log.error(
            `Customer profile creation failed for user ${user.id}:`,
            error
          );
        }
      },
    });
  },
};