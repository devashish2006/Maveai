import { NextResponse } from 'next/server';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new HttpError(400, msg, details);
export const unauthorized = (msg = 'Not signed in') => new HttpError(401, msg);
export const forbidden = (msg = 'You do not have permission to do this') => new HttpError(403, msg);
export const notFound = (msg = 'Not found') => new HttpError(404, msg);

export function json(data, init) {
  return NextResponse.json(data, init);
}

// Wraps a route handler: converts thrown errors into JSON responses.
export function api(handler) {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (err) {
      if (err instanceof HttpError) {
        return NextResponse.json({ error: err.message, details: err.details }, { status: err.status });
      }
      if (err?.code === 'P2002') {
        return NextResponse.json(
          { error: 'A record with the same unique values already exists.', details: err.meta },
          { status: 409 }
        );
      }
      if (err?.code === 'P2025') {
        return NextResponse.json({ error: 'Record not found.' }, { status: 404 });
      }
      console.error('[api]', err);
      return NextResponse.json({ error: 'Unexpected server error. Please try again.' }, { status: 500 });
    }
  };
}

// Parses a JSON body against a zod schema; throws 400 with field errors.
export async function parseBody(request, schema) {
  let body;
  try {
    body = await request.json();
  } catch {
    throw badRequest('Request body must be valid JSON');
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      if (!fields[key]) fields[key] = issue.message;
    }
    const first = Object.entries(fields)[0];
    throw badRequest(first ? `${first[0]}: ${first[1]}` : 'Invalid input', fields);
  }
  return result.data;
}
