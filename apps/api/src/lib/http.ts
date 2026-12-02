export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
export const notFound = (m = 'Não encontrado') => new HttpError(404, m, 'not_found');
export const forbidden = (m = 'Sem permissão') => new HttpError(403, m, 'forbidden');
export const badRequest = (m: string, code = 'bad_request') => new HttpError(400, m, code);
export const unauthorized = (m = 'Faça login') => new HttpError(401, m, 'unauthorized');
