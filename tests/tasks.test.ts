import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { bearer, registerAndLogin, setup } from './helpers';

describe('autenticação nas rotas de tarefas', () => {
  it('exige token', async () => {
    const { app } = setup();
    expect((await request(app).get('/tasks')).status).toBe(401);
  });

  it('recusa token adulterado, expirado, "alg none" e de usuário que não existe', async () => {
    const { app, db } = setup();
    const ana = await registerAndLogin(app, 'ana@exemplo.com');

    const adulterado = ana.token.slice(0, -2) + 'xx';
    const expirado = jwt.sign({ sub: String(ana.id) }, config.jwtSecret, { algorithm: 'HS256', expiresIn: -10 });
    const semAssinatura = jwt.sign({ sub: String(ana.id) }, '', { algorithm: 'none' });

    db.prepare('DELETE FROM users WHERE id = ?').run(ana.id);
    const usuarioApagado = ana.token;

    for (const token of [adulterado, expirado, semAssinatura, usuarioApagado]) {
      const res = await request(app).get('/tasks').set(bearer(token));
      expect(res.status).toBe(401);
    }
  });
});

describe('CRUD de tarefas', () => {
  it('cria, lista, busca, atualiza e apaga', async () => {
    const { app } = setup();
    const { token } = await registerAndLogin(app, 'ana@exemplo.com');

    const created = await request(app)
      .post('/tasks')
      .set(bearer(token))
      .send({ title: '  Estudar Node  ', description: 'Capítulo de Express' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ title: 'Estudar Node', description: 'Capítulo de Express', done: false });
    expect(created.body).not.toHaveProperty('user_id');
    const id = created.body.id;

    const list = await request(app).get('/tasks').set(bearer(token));
    expect(list.body).toHaveLength(1);

    const one = await request(app).get(`/tasks/${id}`).set(bearer(token));
    expect(one.body.id).toBe(id);

    const updated = await request(app).patch(`/tasks/${id}`).set(bearer(token)).send({ done: true });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ title: 'Estudar Node', done: true });

    const removed = await request(app).delete(`/tasks/${id}`).set(bearer(token));
    expect(removed.status).toBe(204);
    expect((await request(app).get(`/tasks/${id}`).set(bearer(token))).status).toBe(404);
  });

  it('filtra por done e pagina', async () => {
    const { app } = setup();
    const { token } = await registerAndLogin(app, 'ana@exemplo.com');

    for (const title of ['a', 'b', 'c']) {
      await request(app).post('/tasks').set(bearer(token)).send({ title });
    }
    await request(app).patch('/tasks/1').set(bearer(token)).send({ done: true });

    const done = await request(app).get('/tasks?done=true').set(bearer(token));
    const pending = await request(app).get('/tasks?done=false').set(bearer(token));
    const page = await request(app).get('/tasks?limit=2&offset=1').set(bearer(token));

    expect(done.body.map((t: { title: string }) => t.title)).toEqual(['a']);
    expect(pending.body).toHaveLength(2);
    expect(page.body).toHaveLength(2);
  });
});

describe('autorização por recurso (IDOR)', () => {
  it('um usuário não vê, edita nem apaga a tarefa de outro, e a tarefa continua intacta', async () => {
    const { app } = setup();
    const ana = await registerAndLogin(app, 'ana@exemplo.com');
    const bia = await registerAndLogin(app, 'bia@exemplo.com');

    const anaTask = await request(app).post('/tasks').set(bearer(ana.token)).send({ title: 'Privada da Ana' });
    const id = anaTask.body.id;

    // Bia tenta trocar o id na URL.
    const read = await request(app).get(`/tasks/${id}`).set(bearer(bia.token));
    const edit = await request(app).patch(`/tasks/${id}`).set(bearer(bia.token)).send({ title: 'Hackeada' });
    const del = await request(app).delete(`/tasks/${id}`).set(bearer(bia.token));

    // 404 (e não 403): nem confirma que o id existe na conta de outra pessoa.
    expect([read.status, edit.status, del.status]).toEqual([404, 404, 404]);

    const stillThere = await request(app).get(`/tasks/${id}`).set(bearer(ana.token));
    expect(stillThere.body.title).toBe('Privada da Ana');

    const biaList = await request(app).get('/tasks').set(bearer(bia.token));
    expect(biaList.body).toEqual([]);
  });

  it('não deixa escolher o dono da tarefa pelo corpo (mass assignment)', async () => {
    const { app, db } = setup();
    const ana = await registerAndLogin(app, 'ana@exemplo.com');
    const bia = await registerAndLogin(app, 'bia@exemplo.com');

    const create = await request(app)
      .post('/tasks')
      .set(bearer(ana.token))
      .send({ title: 'Tentando empurrar para a Bia', user_id: bia.id });
    expect(create.status).toBe(400);

    const own = await request(app).post('/tasks').set(bearer(ana.token)).send({ title: 'Minha' });
    const steal = await request(app)
      .patch(`/tasks/${own.body.id}`)
      .set(bearer(ana.token))
      .send({ user_id: bia.id });
    expect(steal.status).toBe(400);

    const row = db.prepare('SELECT user_id FROM tasks WHERE id = ?').get(own.body.id) as { user_id: number };
    expect(row.user_id).toBe(ana.id);
  });
});

describe('validação de entrada', () => {
  it('recusa título vazio, id inválido, PATCH vazio e filtros desconhecidos', async () => {
    const { app } = setup();
    const { token } = await registerAndLogin(app, 'ana@exemplo.com');

    const empty = await request(app).post('/tasks').set(bearer(token)).send({ title: '   ' });
    const badId = await request(app).get('/tasks/abc').set(bearer(token));
    const emptyPatch = await request(app).patch('/tasks/1').set(bearer(token)).send({});
    const badQuery = await request(app).get('/tasks?limit=1000').set(bearer(token));
    const unknownQuery = await request(app).get('/tasks?orderBy=id').set(bearer(token));

    expect([empty.status, badId.status, emptyPatch.status, badQuery.status, unknownQuery.status]).toEqual([
      400, 400, 400, 400, 400,
    ]);
  });

  it('responde 404 em JSON para rota inexistente', async () => {
    const { app } = setup();
    const res = await request(app).get('/nada');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Rota não encontrada.' });
  });
});
