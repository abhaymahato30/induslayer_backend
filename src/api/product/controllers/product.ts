
/**
 * product controller
 */
import { factories } from '@strapi/strapi';

const MAX_PAGE_SIZE = 100;

const isPositiveInteger = (value: unknown): boolean => {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0;
  }

  if (typeof value === 'string') {
    return /^[1-9]\d*$/.test(value) &&
      Number.isSafeInteger(Number(value));
  }

  return false;
};

export default factories.createCoreController(
  'api::product.product',
  () => ({
    async find(ctx) {
      // 1. Pagination validation
      const pagination = ctx.query?.pagination as
        | Record<string, unknown>
        | undefined;

      if (pagination !== undefined) {
        if (
          typeof pagination !== 'object' ||
          pagination === null ||
          Array.isArray(pagination)
        ) {
          return ctx.badRequest('Invalid pagination parameters');
        }

        const { page, pageSize } = pagination;

        if (
          page !== undefined &&
          !isPositiveInteger(page)
        ) {
          return ctx.badRequest(
            'Invalid pagination: page must be a positive integer'
          );
        }

        if (
          pageSize !== undefined &&
          !isPositiveInteger(pageSize)
        ) {
          return ctx.badRequest(
            'Invalid pagination: pageSize must be a positive integer'
          );
        }

        if (
          pageSize !== undefined &&
          Number(pageSize) > MAX_PAGE_SIZE
        ) {
          return ctx.badRequest(
            `Invalid pagination: pageSize cannot exceed ${MAX_PAGE_SIZE}`
          );
        }
      }

      // 2. Existing price filter validation
      const filters = ctx.query?.filters as
        | Record<string, unknown>
        | undefined;

      const priceFilters = filters?.price;

      if (
        priceFilters &&
        typeof priceFilters === 'object' &&
        !Array.isArray(priceFilters)
      ) {
        const numericOperators = [
          '$eq',
          '$ne',
          '$gt',
          '$gte',
          '$lt',
          '$lte',
        ];

        const operators = priceFilters as Record<string, unknown>;

        for (const operator of numericOperators) {
          const value = operators[operator];

          if (
            value !== undefined &&
            (value === '' ||
typeof value === 'boolean' ||
value === null ||
!Number.isFinite(Number(value)) ||
Number(value) < 0)
          ) {
            return ctx.badRequest(
              `Invalid price filter: ${operator} must be a valid number`
            );
          }
        }

  const between = operators.$between;

if (
  between !== undefined &&
  (
    !Array.isArray(between) ||
    between.length !== 2 ||
    between.some(
      (value) =>
        value === '' ||
        value === null ||
        typeof value === 'boolean' ||
        !Number.isFinite(Number(value)) ||
        Number(value) < 0
    ) ||
    Number(between[0]) > Number(between[1])
  )
) {
  return ctx.badRequest(
    'Invalid price filter: $between requires two valid numbers in ascending order'
  );
}
      }

      // 3. Continue with Strapi core controller
      return super.find(ctx);
    },
  })
);
