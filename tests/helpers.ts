import request from 'supertest';
import { createApp, type AppOptions } from '../src/app';
import { createDb } from '../src/db';

/** Cria um app novo com banco em memória (cada teste começa do zero). */
export function setup(options: AppOptions = {}) {
  const db = createDb(':memory:');
  const app = createApp(db, { authRateLimit: 1000, ...options });
  return { db, app };
}

export const PASSWORD = 'senha-forte-123';

/** Cadastra um usuário, faz login e devolve id + token. */
export async function registerAndLogin(app: ReturnType<typeof setup>['app'], email: string) {
  const reg = await request(app).post('/auth/register').send({ email, password: PASSWORD });
  const login = await request(app).post('/auth/login').send({ email, password: PASSWORD });
  return { id: reg.body.id as number, token: login.body.token as string };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
