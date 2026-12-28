import { z } from 'zod';

/*
 * Todos os schemas usam strictObject: qualquer campo que não esteja na lista
 * é rejeitado com 400. Isso impede "mass assignment" (ex.: alguém mandar
 * { "role": "admin" } no cadastro ou { "user_id": 1 } numa tarefa).
 */

export const credentialsSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  // 72 é o limite de bytes que o bcrypt considera de verdade.
  password: z.string().min(8, 'mínimo de 8 caracteres').max(72, 'máximo de 72 caracteres'),
});

export const createTaskSchema = z.strictObject({
  title: z.string().trim().min(1, 'obrigatório').max(120),
  description: z.string().trim().max(2000).default(''),
});

export const updateTaskSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(2000).optional(),
    done: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'envie pelo menos um campo para atualizar',
  });

export const idParamSchema = z.coerce.number().int().positive();

export const listQuerySchema = z.strictObject({
  done: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});
