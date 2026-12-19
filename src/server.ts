// 1. IMPORTAR o Express
//    (o import já vem dos tipos que você instalou)

// 2. CRIAR a aplicação
//    Guarde numa constante chamada `app` o resultado de chamar a função `express`.

// 3. DEFINIR a rota GET /health
//    app.get(caminho, função)
//    A função recebe dois parâmetros: req (o pedido que chegou) e res (a resposta que você devolve).
//    Dentro dela, devolva o JSON { status: 'ok' } usando um método do `res`.

// 4. LIGAR o servidor
//    Descubra a porta: use process.env.PORT e, se não existir, use 3000.
//    Chame app.listen(porta, função) e, na função, mostre no console
//    em qual endereço o servidor está rodando.


import express from 'express';
const app = express();

app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
})

app.listen(3000, ()=> {
    console.log("Servidor ativo")
})