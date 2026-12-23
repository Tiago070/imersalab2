-- Pessoas que podem entrar no painel. O e-mail é sempre gravado em minúsculas.
CREATE TABLE pessoas (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL DEFAULT '',
  papel TEXT NOT NULL DEFAULT 'editor' CHECK (papel IN ('admin', 'editor')),
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Quem fez o quê. Guarda o id, não o e-mail: apagar a pessoa torna o registro anônimo.
CREATE TABLE registro (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  pessoa TEXT NOT NULL,
  acao TEXT NOT NULL,
  alvo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX registro_em ON registro (em);
