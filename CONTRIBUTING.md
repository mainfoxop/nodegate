# Como contribuir

Obrigado pelo interesse! Correções, melhorias de documentação, traduções e novos recursos são bem-vindos.

## Antes de começar

- Para mudanças grandes, abra uma *issue* primeiro e descreva a ideia — assim evitamos trabalho duplicado.
- Falhas de segurança **não** vão em issue pública: veja o [SECURITY.md](SECURITY.md).

## Ambiente de desenvolvimento

```bash
pnpm install
cp apps/api/.env.example apps/api/.env       # ajuste DATABASE_URL (PostgreSQL 16)
cp apps/relay/.env.example apps/relay/.env
pnpm --filter @nodegate/api exec prisma migrate dev
pnpm dev                                      # API :4000, relay :8795, painel :3000
```

Antes de enviar o pull request:

```bash
pnpm typecheck
pnpm test
```

## Estilo

- TypeScript estrito, sem `any` desnecessário; validação de entrada com `zod`.
- Textos da interface em **português do Brasil**.
- Commits pequenos e com mensagem clara do *porquê*.

## Cessão de direitos (CLA)

O NodeGate é distribuído sob a PolyForm Noncommercial e também sob **licença comercial**. Para podermos incluir a sua
contribuição nas duas, ao abrir um pull request você declara que:

1. a contribuição é de sua autoria (ou você tem o direito de enviá-la);
2. você concede à NodeGate uma licença perpétua, mundial, gratuita e irrevogável para usar, modificar, sublicenciar e
   distribuir a contribuição sob quaisquer termos, inclusive comerciais;
3. você mantém os seus direitos de autor sobre a contribuição.

Escreva no pull request: **"Li e aceito a cessão de direitos do CONTRIBUTING.md"**. Sem essa frase o PR não pode ser incorporado.
