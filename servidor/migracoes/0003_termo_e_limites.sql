-- Versão do termo que a pessoa aceitou e quando. Vazio = ainda não aceitou.
ALTER TABLE pessoas ADD COLUMN termo_versao TEXT NOT NULL DEFAULT '';
ALTER TABLE pessoas ADD COLUMN termo_em TEXT;

-- Quantas cenas cada pessoa pediu à IA por dia. Não guarda o que foi enviado.
CREATE TABLE uso_ia (
  pessoa TEXT NOT NULL,
  dia TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (pessoa, dia)
);
