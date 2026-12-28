# API de Tarefas

API REST de tarefas com cadastro e login, feita com **Node.js, Express 5 e TypeScript**, banco SQLite, validação com Zod e testes com Vitest + Supertest.

Projeto de estudo, construído em público. O foco não é ter muitas funções, e sim fazer o básico direito, principalmente na segurança.

A tela que usa esta API está em [tarefas-web](https://github.com/KayanDenizo/tarefas-web), feita em React.

## Como rodar

Requer Node.js 22.12 ou mais novo.

```bash
npm install
cp .env.example .env     # depois preencha o JWT_SECRET (instruções dentro do arquivo)
npm run dev              # servidor em http://localhost:3000
```

Outros comandos:

```bash
npm test                 # roda os testes
npm run typecheck        # confere os tipos
npm run build && npm start   # versão compilada (produção)
```

Em desenvolvimento a API funciona sem `.env`, usando um segredo fixo de teste. Em produção (`NODE_ENV=production`) ela **se recusa a subir** sem um `JWT_SECRET` forte.

## Rotas

| Método | Rota | Auth | Descrição |
| --- | --- | --- | --- |
| GET | `/health` | não | Verifica se a API está no ar |
| POST | `/auth/register` | não | Cria conta (`email`, `password`) |
| POST | `/auth/login` | não | Devolve um token JWT (vale 1 hora) |
| GET | `/tasks` | sim | Lista as **suas** tarefas (`?done=true\|false&limit=20&offset=0`) |
| POST | `/tasks` | sim | Cria tarefa (`title`, `description` opcional) |
| GET | `/tasks/:id` | sim | Busca uma tarefa sua |
| PATCH | `/tasks/:id` | sim | Atualiza `title`, `description` e/ou `done` |
| DELETE | `/tasks/:id` | sim | Apaga uma tarefa sua |

Rotas com auth usam o cabeçalho `Authorization: Bearer <token>`.

Exemplo rápido:

```bash
curl -X POST localhost:3000/auth/register -H 'content-type: application/json' \
  -d '{"email":"voce@exemplo.com","password":"uma-senha-forte-123"}'

curl -X POST localhost:3000/auth/login -H 'content-type: application/json' \
  -d '{"email":"voce@exemplo.com","password":"uma-senha-forte-123"}'
# => {"token":"...","expiresIn":"1h"}

curl -X POST localhost:3000/tasks -H "authorization: Bearer SEU_TOKEN" \
  -H 'content-type: application/json' -d '{"title":"Estudar Express"}'
```

## Decisões de segurança

Cada item abaixo tem teste automatizado em `tests/`.

- **Autorização por recurso (evita IDOR).** Estar logado não basta: toda consulta de tarefa filtra por `user_id`, que vem do token e nunca do corpo ou da URL. Tarefa de outra pessoa responde `404`, para nem confirmar que o id existe.
- **Sem mass assignment.** Os schemas do Zod são estritos: qualquer campo fora da lista (`role`, `user_id`...) é recusado com `400`. No `PATCH`, os campos atualizáveis são escolhidos um a um no código.
- **Senhas com bcrypt**, nunca em texto puro. O login responde igual para "e-mail não existe" e "senha errada" e gasta tempo parecido nos dois casos.
- **JWT bem verificado.** Algoritmo fixo em HS256 (recusa `alg: none`), expiração de 1 hora, e o usuário é conferido no banco a cada requisição. O papel (`role`) nunca vem do token.
- **Limite de tentativas** em `/auth` (20 a cada 15 minutos por IP).
- **Cabeçalhos de segurança** com Helmet, incluindo uma Content Security Policy restritiva (`default-src 'none'`), e `x-powered-by` desligado.
- **Entrada validada e limitada:** corpo de no máximo 10 KB, ids e filtros validados, erros em JSON sem stack trace.

## O que ainda não tem (próximos passos)

- Recuperação de senha (quando entrar, será com link de uso único e com expiração).
- Refresh token e logout que invalida o token.
- Deploy e documentação OpenAPI.
- Atrás de proxy reverso (Heroku, Render, Nginx...), configurar `trust proxy` para o limite de tentativas enxergar o IP real.
- O cadastro responde `409` para e-mail repetido, o que permite descobrir e-mails cadastrados. É uma troca consciente por usabilidade; um produto maior pode preferir outro fluxo.
