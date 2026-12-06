/**
 * customer router
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreRouter('api::customer.customer', {
  except: ['find', 'findOne', 'create', 'update', 'delete'],
});