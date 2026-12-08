import { AppError } from '../lib/errors.js';

/**
 * Validate request body, query, and params using Zod schemas.
 * @param {object} schemas
 * @param {import('zod').ZodTypeAny} [schemas.body]
 * @param {import('zod').ZodTypeAny} [schemas.query]
 * @param {import('zod').ZodTypeAny} [schemas.params]
 * @returns {import('express').RequestHandler}
 */
export function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      if (schemas.query) {
        req.validatedQuery = schemas.query.parse(req.query);
      }
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      next();
    } catch (err) {
      if (err?.name === 'ZodError') {
        return next(
          new AppError('VALIDATION_ERROR', 400, 'Invalid request data', {
            issues: err.issues,
          })
        );
      }
      next(err);
    }
  };
}
