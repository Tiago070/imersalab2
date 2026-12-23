-- Tours feitos no painel. O conteúdo (tour.json, fotos e sons) fica no R2; aqui, só o necessário para listar e decidir.
CREATE TABLE tours (
  id TEXT PRIMARY KEY,
  dono TEXT NOT NULL REFERENCES pessoas (id),
  titulo TEXT NOT NULL DEFAULT '',
  instituicao TEXT NOT NULL DEFAULT '',
  capa TEXT NOT NULL DEFAULT '',
  cenas INTEGER NOT NULL DEFAULT 0,
  revisao INTEGER NOT NULL DEFAULT 0,  -- aumenta a cada gravação; evita que uma aba sobrescreva outra
  rascunho TEXT,                       -- chave do rascunho no R2
  versao INTEGER,                      -- versão no ar, ou nulo
  pendente INTEGER,                    -- versão à espera de aprovação, ou nulo
  aprovado INTEGER NOT NULL DEFAULT 0, -- depois da primeira aprovação, publica direto
  suspenso INTEGER NOT NULL DEFAULT 0, -- tirado do ar pelo administrador
  recado TEXT NOT NULL DEFAULT '',     -- por que foi devolvido ou suspenso
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX tours_dono ON tours (dono);

CREATE TABLE versoes (
  tour TEXT NOT NULL REFERENCES tours (id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  por TEXT NOT NULL,
  em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (tour, n)
);

CREATE TABLE arquivos (
  chave TEXT PRIMARY KEY,
  tour TEXT NOT NULL REFERENCES tours (id) ON DELETE CASCADE,
  bytes INTEGER NOT NULL,
  em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX arquivos_tour ON arquivos (tour);
