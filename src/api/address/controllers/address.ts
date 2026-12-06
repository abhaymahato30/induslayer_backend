
/**
 * Address controller
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::address.address',
  ({ strapi }) => ({
    // Get logged-in customer's addresses
    async findMyAddresses(ctx) {
      const userId = ctx.state.user?.id;

      if (!userId) {
        return ctx.unauthorized('Authentication required');
      }

      const customer = await strapi
        .documents('api::customer.customer')
        .findFirst({
          filters: {
            users_permissions_user: {
              id: { $eq: userId },
            },
          },
        });

      if (!customer) {
        return ctx.notFound('Customer profile not found');
      }

      const addresses = await strapi
        .documents('api::address.address')
        .findMany({
          filters: {
            customer: {
              documentId: { $eq: customer.documentId },
            },
          },
        });

      ctx.body = { data: addresses };
    },

    // Add address for logged-in customer
    async createMyAddress(ctx) {
      const userId = ctx.state.user?.id;

      if (!userId) {
        return ctx.unauthorized('Authentication required');
      }

      const customer = await strapi
        .documents('api::customer.customer')
        .findFirst({
          filters: {
            users_permissions_user: {
              id: { $eq: userId },
            },
          },
        });

      if (!customer) {
        return ctx.notFound('Customer profile not found');
      }

      const body = ctx.request.body;

      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return ctx.badRequest('Invalid request body');
      }

      const allowedFields = [
        'fullName',
        'phone',
        'addressLine1',
        'addressLine2',
        'city',
        'state',
        'postalCode',
        'country',
        'addressType',
        'isDefault',
      ];

      const data: Record<string, unknown> = {};

      for (const field of allowedFields) {
        if (body[field] !== undefined) {
          data[field] = body[field];
        }
      }

      const requiredFields = [
        'fullName',
        'phone',
        'addressLine1',
        'city',
        'state',
        'postalCode',
      ];

      for (const field of requiredFields) {
        if (
          typeof data[field] !== 'string' ||
          !(data[field] as string).trim()
        ) {
          return ctx.badRequest(`${field} is required`);
        }

        data[field] = (data[field] as string).trim();
      }

      const optionalTextFields = ['addressLine2', 'country'];

      for (const field of optionalTextFields) {
        if (data[field] !== undefined) {
          if (typeof data[field] !== 'string') {
            return ctx.badRequest(`${field} must be text`);
          }

          data[field] = (data[field] as string).trim();
        }
      }

      if (
        data.addressType !== undefined &&
        !['billing', 'shipping', 'both'].includes(
          data.addressType as string
        )
      ) {
        return ctx.badRequest('Invalid address type');
      }

      if (
        data.isDefault !== undefined &&
        typeof data.isDefault !== 'boolean'
      ) {
        return ctx.badRequest('isDefault must be true or false');
      }

      // Unset previous default addresses
      if (data.isDefault === true) {
        const existingAddresses = await strapi
          .documents('api::address.address')
          .findMany({
            filters: {
              customer: {
                documentId: { $eq: customer.documentId },
              },
              isDefault: true,
            },
          });

        for (const address of existingAddresses) {
          await strapi
            .documents('api::address.address')
            .update({
              documentId: address.documentId,
              data: { isDefault: false },
            });
        }
      }

      const address = await strapi
        .documents('api::address.address')
        .create({
          data: {
            ...data,
            customer: customer.documentId,
          } as any,
        });

      ctx.status = 201;
      ctx.body = { data: address };
    },

    // Update logged-in customer's own address
    async updateMyAddress(ctx) {
      const userId = ctx.state.user?.id;
      const documentId = ctx.params.documentId;

      if (!userId) {
        return ctx.unauthorized('Authentication required');
      }

      if (!documentId) {
        return ctx.badRequest('Address document ID is required');
      }

      const customer = await strapi
        .documents('api::customer.customer')
        .findFirst({
          filters: {
            users_permissions_user: {
              id: { $eq: userId },
            },
          },
        });

      if (!customer) {
        return ctx.notFound('Customer profile not found');
      }

      const address = await strapi
        .documents('api::address.address')
        .findFirst({
          filters: {
            documentId: { $eq: documentId },
            customer: {
              documentId: { $eq: customer.documentId },
            },
          },
        });

      if (!address) {
        return ctx.notFound('Address not found');
      }

      const body = ctx.request.body;

      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return ctx.badRequest('Invalid request body');
      }

      const allowedFields = [
        'fullName',
        'phone',
        'addressLine1',
        'addressLine2',
        'city',
        'state',
        'postalCode',
        'country',
        'addressType',
        'isDefault',
      ];

      const data: Record<string, unknown> = {};

      for (const field of allowedFields) {
        if (body[field] !== undefined) {
          data[field] = body[field];
        }
      }

      if (Object.keys(data).length === 0) {
        return ctx.badRequest('No valid fields provided');
      }

      const requiredFields = [
        'fullName',
        'phone',
        'addressLine1',
        'city',
        'state',
        'postalCode',
      ];

      for (const field of requiredFields) {
        if (data[field] !== undefined) {
          if (
            typeof data[field] !== 'string' ||
            !(data[field] as string).trim()
          ) {
            return ctx.badRequest(`${field} cannot be empty`);
          }

          data[field] = (data[field] as string).trim();
        }
      }

      for (const field of ['addressLine2', 'country']) {
        if (data[field] !== undefined) {
          if (typeof data[field] !== 'string') {
            return ctx.badRequest(`${field} must be text`);
          }

          data[field] = (data[field] as string).trim();
        }
      }

      if (
        data.addressType !== undefined &&
        !['billing', 'shipping', 'both'].includes(
          data.addressType as string
        )
      ) {
        return ctx.badRequest('Invalid address type');
      }

      if (
        data.isDefault !== undefined &&
        typeof data.isDefault !== 'boolean'
      ) {
        return ctx.badRequest('isDefault must be true or false');
      }

      // If making this address default, unset other defaults
      if (data.isDefault === true) {
        const existingAddresses = await strapi
          .documents('api::address.address')
          .findMany({
            filters: {
              customer: {
                documentId: { $eq: customer.documentId },
              },
              isDefault: true,
            },
          });

        for (const existingAddress of existingAddresses) {
          if (existingAddress.documentId !== documentId) {
            await strapi
              .documents('api::address.address')
              .update({
                documentId: existingAddress.documentId,
                data: { isDefault: false },
              });
          }
        }
      }

      const updatedAddress = await strapi
        .documents('api::address.address')
        .update({
          documentId,
          data,
        });

      if (!updatedAddress) {
        return ctx.notFound('Address could not be updated');
      }

      ctx.body = { data: updatedAddress };
    },
    async deleteMyAddress(ctx) {
  try {
    const userId = ctx.state.user?.id;

    if (!userId) {
      return ctx.unauthorized('Authentication required');
    }

    const customer = await strapi
      .documents('api::customer.customer')
      .findFirst({
        filters: {
          users_permissions_user: {
            id: userId,
          },
        },
      });

    if (!customer) {
      return ctx.notFound('Customer profile not found');
    }

    const address = await strapi
      .documents('api::address.address')
      .findFirst({
        filters: {
          documentId: ctx.params.documentId,
          customer: {
            documentId: customer.documentId,
          },
        },
      });

    if (!address) {
      return ctx.notFound('Address not found');
    }

    await strapi.documents('api::address.address').delete({
      documentId: address.documentId,
    });

    return ctx.send({
      message: 'Address deleted successfully',
    });
  } catch (error) {
    strapi.log.error('Delete address error:', error);
    return ctx.internalServerError('Unable to delete address');
  }
},
  })
);
