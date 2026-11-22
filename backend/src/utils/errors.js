import { ZodError } from 'zod';

/** An error that maps straight to an HTTP response: { error: { code, message } }. */
export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) => new HttpError(400, 'VALIDATION_ERROR', message, details);
export const unauthorized = (message = 'Autentikasi diperlukan.') => new HttpError(401, 'UNAUTHORIZED', message);
export const forbidden = (code, message) => new HttpError(403, code, message);
export const notFound = (message = 'Data tidak ditemukan.') => new HttpError(404, 'NOT_FOUND', message);
export const conflict = (code, message, details) => new HttpError(409, code, message, details);

/** Parses `data` with a zod schema and turns a failure into a 400. */
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw badRequest(
    'Data yang dikirim belum sesuai.',
    result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
  );
}

/** Express error handler: the last middleware of the app. */
export function errorHandler(error, _req, res, _next) {
  if (error instanceof HttpError) {
    return res
      .status(error.status)
      .json({ error: { code: error.code, message: error.message, details: error.details } });
  }
  if (error instanceof ZodError) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Data yang dikirim belum sesuai.' } });
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Isi permintaan bukan JSON yang valid.' } });
  }
  console.error('Unhandled error:', error);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan di server.' } });
}
