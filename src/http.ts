import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';

/** Erro com status HTTP. O handler global transforma isso em resposta JSON. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Valida `data` com o schema do zod; se falhar, responde 400 com a lista de problemas. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'corpo'}: ${issue.message}`)
      .join('; ');
    throw new HttpError(400, details);
  }
  return result.data;
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, 'Rota não encontrada.'));
}

/** Handler global de erros: nunca devolve stack trace nem detalhes internos. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  // Erros do body parser (JSON quebrado, corpo grande demais).
  const e = err as { type?: string };
  if (e?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'JSON inválido.' });
    return;
  }
  if (e?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Corpo da requisição grande demais.' });
    return;
  }

  console.error(err);
  res.status(500).json({ error: 'Erro interno.' });
}
