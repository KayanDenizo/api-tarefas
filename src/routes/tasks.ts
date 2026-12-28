import { Router } from 'express';
import type { Db } from '../db';
import { HttpError, parse } from '../http';
import { createTaskSchema, idParamSchema, listQuerySchema, updateTaskSchema } from '../schemas';

interface TaskRow {
  id: number;
  title: string;
  description: string;
  done: number;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id, title, description, done, created_at, updated_at';

/** Formato público da tarefa: sem user_id e com `done` booleano. */
function toDto(row: TaskRow) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    done: row.done === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/*
 * REGRA DESTE ARQUIVO: toda consulta filtra por `user_id`, que vem do token
 * (req.user), nunca do corpo ou da URL. Estar logado não basta: a tarefa
 * precisa ser do usuário. Se não for, a resposta é 404 (não 403), para nem
 * confirmar que aquele id existe na conta de outra pessoa.
 */
export function tasksRouter(db: Db) {
  const router = Router();

  const listAll = db.prepare(
    `SELECT ${COLUMNS} FROM tasks WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?`,
  );
  const listByDone = db.prepare(
    `SELECT ${COLUMNS} FROM tasks WHERE user_id = ? AND done = ? ORDER BY id DESC LIMIT ? OFFSET ?`,
  );
  const insert = db.prepare('INSERT INTO tasks (user_id, title, description) VALUES (?, ?, ?)');
  const findOwned = db.prepare(`SELECT ${COLUMNS} FROM tasks WHERE id = ? AND user_id = ?`);
  const removeOwned = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?');

  function getOwnedOr404(id: number, userId: number): TaskRow {
    const row = findOwned.get(id, userId) as TaskRow | undefined;
    if (!row) throw new HttpError(404, 'Tarefa não encontrada.');
    return row;
  }

  router.get('/', (req, res) => {
    const userId = req.user!.id;
    const { done, limit, offset } = parse(listQuerySchema, req.query);

    const rows = (
      done === undefined
        ? listAll.all(userId, limit, offset)
        : listByDone.all(userId, done ? 1 : 0, limit, offset)
    ) as TaskRow[];

    res.json(rows.map(toDto));
  });

  router.post('/', (req, res) => {
    const userId = req.user!.id;
    const { title, description } = parse(createTaskSchema, req.body);

    const info = insert.run(userId, title, description);
    const created = getOwnedOr404(Number(info.lastInsertRowid), userId);
    res.status(201).json(toDto(created));
  });

  router.get('/:id', (req, res) => {
    const id = parse(idParamSchema, req.params.id);
    res.json(toDto(getOwnedOr404(id, req.user!.id)));
  });

  router.patch('/:id', (req, res) => {
    const userId = req.user!.id;
    const id = parse(idParamSchema, req.params.id);
    const body = parse(updateTaskSchema, req.body);

    getOwnedOr404(id, userId);

    // Só estes três campos podem mudar, escolhidos um a um (lista fixa no código).
    const sets: string[] = [];
    const values: Array<string | number> = [];
    if (body.title !== undefined) {
      sets.push('title = ?');
      values.push(body.title);
    }
    if (body.description !== undefined) {
      sets.push('description = ?');
      values.push(body.description);
    }
    if (body.done !== undefined) {
      sets.push('done = ?');
      values.push(body.done ? 1 : 0);
    }
    sets.push("updated_at = datetime('now')");

    db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).run(
      ...values,
      id,
      userId,
    );

    res.json(toDto(getOwnedOr404(id, userId)));
  });

  router.delete('/:id', (req, res) => {
    const id = parse(idParamSchema, req.params.id);
    const info = removeOwned.run(id, req.user!.id);
    if (info.changes === 0) throw new HttpError(404, 'Tarefa não encontrada.');
    res.status(204).end();
  });

  return router;
}
