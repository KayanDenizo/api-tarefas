import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config';
import type { Db } from './db';
import { HttpError } from './http';

export interface AuthUser {
  id: number;
  role: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export function signToken(userId: number): string {
  // O token só leva o id. Papel (role) e existência do usuário são lidos do
  // banco a cada requisição, então nada que esteja no token dá poder extra.
  return jwt.sign({ sub: String(userId) }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });
}

/** Exige `Authorization: Bearer <token>` válido e carrega o usuário em req.user. */
export function makeRequireAuth(db: Db) {
  const findUser = db.prepare('SELECT id, role FROM users WHERE id = ?');

  return (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new HttpError(401, 'Token ausente.');
    }

    let userId: number;
    try {
      // `algorithms` fixo: recusa tokens "alg: none" e troca de algoritmo.
      const payload = jwt.verify(header.slice('Bearer '.length), config.jwtSecret, {
        algorithms: ['HS256'],
      });
      if (typeof payload === 'string' || !payload.sub) throw new Error('payload inválido');
      userId = Number(payload.sub);
    } catch {
      throw new HttpError(401, 'Token inválido ou expirado.');
    }

    const user = findUser.get(userId) as AuthUser | undefined;
    if (!user) {
      throw new HttpError(401, 'Token inválido ou expirado.');
    }

    req.user = user;
    next();
  };
}
