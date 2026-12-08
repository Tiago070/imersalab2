# 0002. Formato aberto `tour.json` com JSON Schema

- Status: Aceita
- Data: 2026-12-08

## Contexto

Na versão anterior, os ambientes do Campus Ceres estavam misturados ao código (`data/ambientes.js`) e ao banco. Não havia separação entre plataforma e conteúdo, então um segundo tour exigiria copiar o site inteiro. O público-alvo do ImersaLab são instituições que querem criar seus próprios tours.

## Decisão

Cada tour é um único `tour.json` com cenas, pontos, categorias, roteiros e campos de acessibilidade, descrito por um JSON Schema 2020-12 público (`schema/tour.schema.json`). Regras que o schema não expressa (ids únicos, ligações entre cenas) ficam em `src/shared/integrity.js`, usado igualmente no Node, no validador e no editor. O build falha se algum tour for inválido.

## Alternativas consideradas

- **Formatos de ferramentas existentes (ThingLink, Marzipano, Pannellum):** não têm campos para audiodescrição revisada, som ambiente ou vibração, e prendem o conteúdo a uma ferramenta.
- **Banco de dados:** desnecessário sem backend (ADR 0001).

## Consequências

- Um tour novo é um arquivo novo; o player não muda.
- Qualquer pessoa pode validar, gerar ou converter tours com ferramentas comuns de JSON.
- O schema passa a ser um contrato: mudanças incompatíveis exigem nova versão (`version`) e migração.
