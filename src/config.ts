import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 32) return secret;

  // Em produção, subir sem um segredo forte é um erro: melhor falhar na hora.
  if (isProd) {
    throw new Error('JWT_SECRET precisa ter pelo menos 32 caracteres em produção.');
  }

  // Valor fixo só para desenvolvimento e testes locais. Nunca use em produção.
  return 'segredo-apenas-para-desenvolvimento-local-0123456789';
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  dbPath: process.env.DB_PATH ?? './data/app.db',
  jwtSecret: getJwtSecret(),
  jwtExpiresIn: '1h' as const,
  // Custo do bcrypt: 12 em uso real; baixo nos testes para eles rodarem rápido.
  bcryptCost: isTest ? 4 : 12,
};
