import { apiError, apiResponse } from '@/lib/utils';

/** A message that is safe and useful to show the person who made the request. */
export class StudioError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Run a set of named actions for one POST route, refusing requests sent from other websites. */
export async function runAction(request, actions, context) {
  try {
    const site = request.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin') return apiError('Request refused', 403);
    if (!(request.headers.get('content-type') || '').startsWith('application/json')) return apiError('Request refused', 415);
    const body = await request.json();
    const name = body?.action;
    if (typeof name !== 'string' || !Object.hasOwn(actions, name)) return apiError('Unknown action', 400);
    return apiResponse((await actions[name](body, context)) || {});
  } catch (error) {
    if (error instanceof StudioError) return apiError(error.message, error.status);
    if (error instanceof SyntaxError) return apiError('Invalid request', 400);
    if (error?.code === 'P2002') return apiError('Someone already did this. Refresh the page and check', 409);
    console.error('Studio action failed:', error);
    return apiError('Something went wrong. Try again', 500);
  }
}
