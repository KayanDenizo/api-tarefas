import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { PASSWORD, setup } from './helpers';

describe('POST /auth/register', () => {
  it('cria o usuário e não devolve a senha nem o hash', async () => {
    const { app, db } = setup();

    const res = await request(app).post('/auth/register').send({ email: 'Ana@Exemplo.com', password: PASSWORD });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(Number), email: 'ana@exemplo.com' });

    // A senha nunca é guardada em texto puro.
    const row = db.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
    expect(row.password_hash).not.toContain(PASSWORD);
  });

  it('recusa campos extras (mass assignment): role "admin" não passa', async () => {
    const { app, db } = setup();

    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'x@exemplo.com', password: PASSWORD, role: 'admin' });

    expect(res.status).toBe(400);
    expect(db.prepare('SELECT COUNT(*) AS n FROM users').get()).toEqual({ n: 0 });
  });

  it('recusa senha curta e e-mail inválido', async () => {
    const { app } = setup();

    const short = await request(app).post('/auth/register').send({ email: 'a@b.com', password: '123' });
    const badEmail = await request(app).post('/auth/register').send({ email: 'nao-e-email', password: PASSWORD });

    expect(short.status).toBe(400);
    expect(badEmail.status).toBe(400);
  });

  it('recusa e-mail repetido com 409', async () => {
    const { app } = setup();
    const body = { email: 'ana@exemplo.com', password: PASSWORD };

    await request(app).post('/auth/register').send(body);
    const again = await request(app).post('/auth/register').send(body);

    expect(again.status).toBe(409);
  });

  it('responde 400 (e não 500) para JSON quebrado', async () => {
    const { app } = setup();

    const res = await request(app)
      .post('/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"email": ');

    expect(res.status).toBe(400);
  });
});

describe('POST /auth/login', () => {
  it('devolve um token com as credenciais certas', async () => {
    const { app } = setup();
    await request(app).post('/auth/register').send({ email: 'ana@exemplo.com', password: PASSWORD });

    const res = await request(app).post('/auth/login').send({ email: 'ana@exemplo.com', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  it('usa a mesma resposta para senha errada e e-mail inexistente', async () => {
    const { app } = setup();
    await request(app).post('/auth/register').send({ email: 'ana@exemplo.com', password: PASSWORD });

    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ email: 'ana@exemplo.com', password: 'outra-senha-123' });
    const unknownEmail = await request(app)
      .post('/auth/login')
      .send({ email: 'ninguem@exemplo.com', password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('limita tentativas: depois do limite responde 429', async () => {
    const { app } = setup({ authRateLimit: 3 });
    const attempt = () =>
      request(app).post('/auth/login').send({ email: 'ana@exemplo.com', password: 'qualquer-senha-1' });

    const statuses = [];
    for (let i = 0; i < 4; i++) statuses.push((await attempt()).status);

    expect(statuses).toEqual([401, 401, 401, 429]);
  });
});

describe('cabeçalhos de segurança', () => {
  it('envia CSP restritiva e não revela o Express', async () => {
    const { app } = setup();

    const res = await request(app).get('/health');

    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
