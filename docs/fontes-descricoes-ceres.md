# Fontes e critérios das descrições do tour Campus Ceres

Os textos de cada cena (resumo, texto alternativo e audiodescrição) ficam em
`scripts/data/descricoes-ceres.json` e são aplicados ao tour com
`node scripts/aplicar-descricoes.mjs`. Cada cena indica no campo `fontes` de onde
vieram as informações do resumo. A audiodescrição descreve só o que aparece na foto.

**Situação:** todos os textos são rascunhos gerados com apoio de IA
(`reviewed: false`, `source: "ai"`). Precisam de revisão humana antes de serem
considerados prontos. Por isso a nota de acessibilidade do validador continua baixa
até a revisão: ela só conta audiodescrições revisadas.

## Fontes

- **F1** INSTITUTO FEDERAL GOIANO. Campus Ceres. *Projeto Pedagógico do Curso de
  Bacharelado em Sistemas de Informação*. Ceres, 2021. Disponível em:
  https://ifgoiano.edu.br/home/images/CER/Doc_cursos/Superior/SistemasInfo/PPC-Sistemas-de-Informao---Campus-Ceres---2021.pdf.
  Usado para: histórico (criação em 1993, inauguração em 1994, IF Goiano desde 2008),
  endereço na GO-154, área de 193 ha, laboratórios do Bloco C, salas do Bloco D,
  Bloco E e biblioteca de 800 m².
- **F2** INSTITUTO FEDERAL GOIANO. Campus Ceres. *Projeto Pedagógico do Curso Técnico
  em Agropecuária Integrado ao Ensino Médio*. Ceres, 2016. Disponível em:
  https://www.ifgoiano.edu.br/home/images/CER/Doc_cursos/Tecnicos/Agropecuaria/PPC_Tec_Agropec_Integ_EM_2016.pdf.
  Usado para: distância de cerca de 170 km de Goiânia.
- **F3** Documento interno do projeto "Estrutura do Tour Virtual: Hotspots" (textos de
  cada ambiente levantados pela equipe; não publicado).
- **F4** PARREIRA, Marlene Aparecida. *Trilhas ecológicas na formação de professores de
  Biologia*. Trabalho de Conclusão de Curso (Licenciatura em Ciências Biológicas),
  Instituto Federal Goiano, Campus Ceres, 2023. Disponível em:
  https://repositorio.ifgoiano.edu.br/bitstream/prefix/4037/1/TCC%20-%20Trilhas%20Ecologicas%20na%20forma%c3%a7%c3%a3o%20de%20prof%20de%20Biologia.pdf.
  Usado para: Trilha Curumim (230 m), Trilha Ver o Rio (cerca de 1.300 m), Córrego Azul
  e Rio Verde, fitofisionomias e criação das trilhas em 2005.
- **F5** FUNDAÇÃO DE AMPARO À PESQUISA DO ESTADO DE GOIÁS (FAPEG). Notícia sobre o Centro
  de Excelência em Bioinsumos (CEBIO). Disponível em: https://goias.gov.br/fapeg/?p=69760.
  Usado para: CEBIO coordenado pelo IF Goiano e unidade no Campus Ceres.
- **F6** Descrições da versão 2 do site, escritas pela equipe do projeto
  (`scripts/data/v2-ambientes.json`). Usado para: nomes completos de LabTI, LIMBIO,
  LABAM, GPSaCA e Fábrica de Software.

## Critérios da audiodescrição

Baseados na ABNT NBR 16452:2016 (Acessibilidade na comunicação: audiodescrição):

- descrever o que se vê, do geral para o particular, sem interpretar nem opinar;
- usar presente do indicativo e linguagem simples;
- dizer cores, materiais, posição dos elementos e presença de pessoas, sem identificar
  quem são;
- ler textos visíveis importantes (placas, cartazes);
- não repetir o que já está no resumo (função do local, cursos, dados históricos);
- frases curtas, que a voz sintética lê com pausas naturais. Média de 66 palavras por
  cena, máximo de 96.

## Pontos que precisam de conferência

1. **Bloco E:** o card atual do tour diz que os laboratórios ficam no térreo e as salas
   embaixo; o PPC de SI (F1, p. 35) diz que o térreo tem 6 salas e os laboratórios ficam
   no pavimento superior. O resumo novo evita dizer o andar até alguém confirmar.
2. **Laboratório de Dispositivos Móveis:** 120 m² no documento do projeto (F3) e
   121,05 m² no PPC (F1). Usei "cerca de 120 m²".
3. **Fruticultura e Área Experimental** usam a mesma foto 360. Vale fotografar a
   fruticultura ou unir as duas cenas.
4. Siglas sem nome completo confirmado (por exemplo CIPPI) ficaram sem expansão.
5. Números do documento do projeto (F3), como quantidade de computadores e lugares do
   auditório, não foram conferidos em fonte pública.

## Como revisar

Para cada cena, no `scripts/data/descricoes-ceres.json`:

- [ ] O resumo está correto e atual?
- [ ] A audiodescrição corresponde ao que a foto mostra?
- [ ] Algo importante da foto ficou de fora?

Depois de revisar, marque `reviewed: true` e `source: "human"` na cena dentro do
`tour.json` (o script de aplicação não sobrescreve cenas revisadas, a menos que seja
chamado com `--forcar`). Quando houver gravação (por exemplo no ElevenLabs), coloque o
endereço do arquivo em `a11y.audioDescription.audio`: o player toca a gravação no lugar
da voz sintética.
