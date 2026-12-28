import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { signToken } from '../auth';
import { config } from '../config';
import type { Db } from '../db';
import { HttpError, parse } from '../http';
import { credentialsSchema } from '../schemas';

interface UserRow {
  id: number;
  email: string;
  password_hash: string;
}

export function authRouter(db: Db) {
  const router = Router();

  const insertUser = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)');
  const findByEmail = db.prepare('SELECT id, email, password_hash FROM users WHERE email = ?');

  // Hash "de mentira" usado quando o e-mail não existe, para o login levar
  // praticamente o mesmo tempo nos dois casos (dificulta descobrir e-mails cadastrados).
  const dummyHash = bcrypt.hashSync('senha-que-nunca-sera-usada', config.bcryptCost);

  router.post('/register', async (req, res) => {
    const { email, password } = parse(credentialsSchema, req.body);
    const passwordHash = await bcrypt.hash(password, config.bcryptCost);

    try {
      const info = insertUser.run(email, passwordHash);
      res.status(201).json({ id: Number(info.lastInsertRowid), email });
    } catch (err) {
      if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new HttpError(409, 'E-mail já cadastrado.');
      }
      throw err;
    }
  });

  router.post('/login', async (req, res) => {
    const { email, password } = parse(credentialsSchema, req.body);
    const user = findByEmail.get(email) as UserRow | undefined;

    const passwordOk = await bcrypt.compare(password, user?.password_hash ?? dummyHash);
    if (!user || !passwordOk) {
      // Mesma mensagem para "e-mail não existe" e "senha errada".
      throw new HttpError(401, 'E-mail ou senha incorretos.');
    }

    res.json({ token: signToken(user.id), expiresIn: config.jwtExpiresIn });
  });

  return router;
}
