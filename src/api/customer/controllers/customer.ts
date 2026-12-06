
/**
 * customer controller
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreController(
  'api::customer.customer',
  ({ strapi }) => ({
    // Get logged-in customer's profile
    async me(ctx) {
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

      ctx.body = {
        data: {
          id: customer.id,
          documentId: customer.documentId,
          fullName: customer.fullName,
          phone: customer.phone,
          companyName: customer.companyName,
          gstin: customer.gstin,
          customerType: customer.customerType,
        },
      };
    },

    // Update logged-in customer's profile
    async updateMe(ctx) {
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
        'companyName',
        'gstin',
        'customerType',
      ];

      const data: Record<string, unknown> = {};

      for (const field of allowedFields) {
        if (body[field] === undefined) continue;

        if (field === 'customerType') {
          if (!['individual', 'business'].includes(body[field])) {
            return ctx.badRequest('Invalid customer type');
          }

          data[field] = body[field];
          continue;
        }

        if (typeof body[field] !== 'string') {
          return ctx.badRequest(`${field} must be text`);
        }

        const value = body[field].trim();

        if (field === 'fullName' && !value) {
          return ctx.badRequest('Full name cannot be empty');
        }

        data[field] = value || null;
      }

      if (Object.keys(data).length === 0) {
        return ctx.badRequest('No valid fields provided');
      }

      const updatedCustomer = await strapi
        .documents('api::customer.customer')
        .update({
          documentId: customer.documentId,
          data,
        });

      if (!updatedCustomer) {
        return ctx.notFound('Customer profile could not be updated');
      }

      ctx.body = {
        data: {
          id: updatedCustomer.id,
          documentId: updatedCustomer.documentId,
          fullName: updatedCustomer.fullName,
          phone: updatedCustomer.phone,
          companyName: updatedCustomer.companyName,
          gstin: updatedCustomer.gstin,
          customerType: updatedCustomer.customerType,
        },
      };
    },
  })
);
