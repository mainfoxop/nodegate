-- Chave pública por aparelho (anti-clonagem): a licença fica amarrada à chave do Keystore
-- do aparelho. A privada não sai do chip; o aparelho prova posse assinando um desafio.
ALTER TABLE "License" ADD COLUMN "deviceKeyB64" TEXT;
ALTER TABLE "License" ADD COLUMN "deviceKeyKind" TEXT;
