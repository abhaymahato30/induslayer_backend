/**
 * payment router
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreRouter(
  'api::payment.payment',
  {
    except: [
      'find',
      'findOne',
      'create',
      'update',
      'delete',
    ],
  }
);