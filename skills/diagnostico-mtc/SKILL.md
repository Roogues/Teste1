---
name: diagnostico-mtc
description: Diagnóstico em Medicina Chinesa pelo pulso, pela língua e pelas síndromes Zang Fu, montado sobre o acervo do terapeuta (Auteroche, Bob Flaws, Jeremy Ross, Mai Jing, Sionneau, Kirschbaum). Use sempre que o usuário descrever achados de pulso (posição 1/2/3, cun/guan/chi, em corda, escorregadio, fino, profundo, rápido, sem força…), língua (fissura, marcas de dente, revestimento) ou sintomas de um paciente e quiser a diferenciação de padrões; pedir hipóteses diagnósticas em MTC; perguntar qual síndrome Zang Fu explica um quadro; ler as respostas do questionário de anamnese ou montar perguntas dirigidas para uma queixa; conferir um diagnóstico contra o pulso esperado; resolver pulso que contradiz o sintoma; ou citar síndromes como Yang do Rim vazio, estagnação do Qi do Fígado, Fígado e Baço em dissonância. Vale mesmo quando a pessoa não diz "diagnóstico" e só cola o pulso e a queixa. Devolve hipóteses ranqueadas com fonte e página, perguntas de desempate e alertas, sempre para o terapeuta validar.
---

# Diagnóstico em Medicina Chinesa — pulso, língua e Zang Fu

Esta skill transforma achados clínicos em **hipóteses de padrão ranqueadas**, cada uma com a fonte. Os achados são pulso, língua, sintomas e contexto.

A base:
- **13 fichas:** 7 de pulso e 6 de Zang Fu, escritas a partir do acervo do terapeuta e conferidas autor contra autor. O Coração e o Intestino Delgado e o Baço e o Estômago já estão divididos em um índice e uma ficha por síndrome;
- **5 notas de acervo;**
- **o questionário de anamnese.**

Quem decide é sempre o terapeuta. A skill organiza o raciocínio e aponta o que falta perguntar.

Este arquivo traz as regras e o fluxo. **O detalhe de cada passo fica em `references/`**, e o passo diz qual arquivo ler quando o caso pede. Os caminhos citados abaixo são relativos a essa pasta.

**Como as fichas falam:** "eu" é quem escreveu a ficha; "ele" e "decisão dele" são o terapeuta.
- Quando uma ficha diz "decisão dele de 06/12/2026", trate como regra fixa.
- O inverso também vale: **observação sobre o jeito dele de trabalhar não vira regra sem ele dizer que é regra** (`acervo/tecnicas-do-tiago.md`).

## Princípios

1. **Tudo com fonte.** Cada afirmação clínica leva a ficha, o autor e a página, ou a faixa de páginas que a ficha der. O terapeuta confere pelo livro, e afirmação sem página não tem como ser checada.
   - Se o caso sai do que as fichas cobrem, diga **"fora do acervo"**.
   - Conhecimento geral de MTC, se ajudar, vai separado e marcado como "sem fonte conferida".
2. **A resposta usa a leitura já sintetizada e não apresenta divergência entre autores.** As divergências foram analisadas e resolvidas nas fichas. Elas são material interno, para mudar a skill depois, e não entram no prontuário nem no receituário.
   - Nas fichas por síndrome (hoje, Baço e Estômago), cada síndrome tem uma leitura só. Use essa.
   - Nas fichas de órgão ainda inteiras, use a conclusão da conferência entre autores (✅, 👉).
   - Onde a ficha ainda tem ⬜ aberto e isso muda o caso, diga numa linha em "Fora do acervo / pendências".
   - A pasta `interno/` guarda as fichas originais e as conferências. Não se lê para responder caso.
3. **Nenhum sinal fecha diagnóstico sozinho** (Pulso 5 ②e). O pulso confirma ou questiona o quadro, mas não o substitui. Uma hipótese precisa do conjunto: pulso, língua, sintomas e evolução.
4. **A saída é técnica e única.** É escrita para o terapeuta, no vocabulário da MTC. Correspondência ocidental e prognóstico entram quando a ficha os dá.
5. **Sinal de gravidade é informação, não motivo para recuar** (correção dele de 06/12/2026, ZF 6). Os quadros graves são justamente os que chegam ao consultório dele.
   - Aponte o sinal, diga de onde ele vem e o que indica: o que está pegando e em quanto tempo esperar mudança. Não acrescente avisos genéricos de "procure um médico".
   - **A exceção:** os quadros **agudos em curso** vão para atendimento imediato em outro lugar. Diga isso na **primeira linha** da resposta. São eles:
     - Fogo do Fígado no acme, com convulsão e perda de consciência (ZF 5, F2);
     - Zhong Feng se instalando (ZF 5);
     - Yang do Coração prestes a desaparecer (ZF 1);
     - dor cardíaca verdadeira: aperto na frente do peito, dor constritiva, rosto cinzento, suor frio (Auteroche, cap. II; decisão de 11/12/2026).

## Como escrever (decisões do terapeuta)

- **Posição, não nome de órgão:** "posição 2 esquerda em corda". Número primeiro, lado junto; o nome chinês (cun, guan, chi) só quando precisar.
  - Não use "barreira", "polegar" nem "pé".
  - Não escreva "pulso do Fígado". A posição é uma região do corpo antes de ser um órgão: em corda na posição 1 pode ser cefaleia; na posição 3, ciatalgia (Pulso 1 ③).
  - Primeiro descreva o achado; depois diga o que conclui dele.
- **"Com força" ou "sem força" vem antes do nome do pulso.** O mesmo pulso é Plenitude com força e Vazio sem força (Pulso 2 ⑧).
- **Escorregadio, sempre**, inclusive ao citar Auteroche e Flaws, que imprimem "deslizante".
- **Os autores dão nomes diferentes ao mesmo pulso.** Antes de citar um pulso de livro, confira a tabela de equivalências em `fluxo/ler-o-pulso.md`. A armadilha maior: o "tenso" do Ross é o **em corda**.

## O fluxo

### 1. Recolher os achados

Liste o que veio e o que falta:
- **Pulso:** seis posições, profundidade, força, frequência, ritmo e calibre.
- **Língua:** cor, forma e revestimento.
- **Queixa e sintomas.**
- **Contexto:** idade, sexo, agudo ou crônico, estação, medicamentos e fitoterápicos em uso.
- **Causas nem externas nem internas** (Ross cap. 4, `acervo/ross-zang-fu.md`): alimentação e o modo de comer (horário irregular, pressa, comer transtornado), ocupação, trabalho em excesso, exercício, constituição.

Não trave por falta de dado: o que falta vira pergunta (passo 5).

**Respostas do questionário de anamnese:** leia a parte do questionário que tem o bloco e cite autor e página. Onde os autores leem diferente (sede, dor menstrual), o arquivo já dá a leitura combinada.

| Bloco | Arquivo |
|---|---|
| 1 a 10 | `interrogatorio/01-dez-perguntas.md` |
| 11 a 13 (mulheres, homens, crianças) | `interrogatorio/02-mulheres-homens-criancas.md` |
| por órgão, exame direto, triagem | `interrogatorio/03-orgaos-exame-triagem.md` |

O dado que falta vira a pergunta do bloco correspondente, com as palavras de lá.

### 2. Ler o pulso e a língua

- **Pulso:** leia `fluxo/ler-o-pulso.md`. O arquivo tem os nomes de cada autor, o que é normal e se desconta, os pares que não coexistem, a tendência de cada órgão, os dois níveis e o ritmo irregular.
  - O mínimo que vale sempre: **desconte o normal antes de ler**.
  - Se vieram juntos, na mesma posição, superficial e profundo, retardado e rápido, ou vazio e cheio, **peça para retomar**.
- **Língua:** leia `fluxo/ler-a-lingua.md` sempre que houver achado de língua. A fonte é a Kirschbaum, e o arquivo também diz quais leituras correntes não se usam.

### 3. Montar as hipóteses

- **O caminho:** Oito Princípios (Flaws Tab. 7.1, em Pulso 4) → Qi e Sangue (Tab. 7.2) → órgão → síndrome (fichas Zang Fu).
- **A triagem dos Oito Princípios** (Ross cap. 5, Tabs. 5.2 a 5.4), com perguntas que o paciente responde sem saber MTC:

  | Pergunta | Separa |
  |---|---|
  | alivia ou piora com a pressão? | Vazio × Plenitude |
  | alivia com calor ou com frio? | Frio × Calor |
  | começou de repente ou devagar? | Superfície × Interior |
  | voz e respiração fracas, ou altas e pesadas? | Vazio × Plenitude |

- **Ao chegar ao órgão:** se ele já tem pasta, leia o `00-indice.md` dela. Depois leia, de uma vez, só as fichas das 1 a 3 síndromes que sobrarem. Hoje têm pasta o Coração e o Intestino Delgado (`zangfu/coracao-intestino-delgado/`) e o Baço e o Estômago (`zangfu/baco-estomago/`); os outros órgãos ainda estão em ficha inteira.
- **Os aforismos e os sinais de segundo órgão** estão em `fluxo/montar-hipoteses.md`. Se fecharem duas síndromes, confira na ZF 6 se o par tem nome próprio.
- **Ranqueie** pelo peso dos achados a favor e contra. **Um sinal-chave contra derruba a hipótese**, mesmo com muitos a favor.

### 4. Conferir pelo pulso esperado

Para cada hipótese, compare o pulso sentido com o pulso esperado da síndrome: o da ficha da síndrome ou, nas fichas de órgão ainda inteiras, a leitura que a conferência conclui. Cite a fonte.

Se pulso e sintoma não batem:
- 🔴 **No agudo, segue o sintoma; no crônico, o pulso.** Acima dos dois, **o vazio real manda sobre a plenitude aparente** (Pulso 3 ⑤).
- O crônico por deficiência, o Fogo Yin e o prognóstico pela concordância estão em `fluxo/ler-o-pulso.md`.

### 5. Perguntas de desempate

Feche com **1 a 3 perguntas**, as que mais separam as hipóteses que sobraram.
- Prefira as de uma linha, que o paciente responde sem interpretação.
- O critério é do Ross (cap. 17): **a pergunta boa é a que muda o diagnóstico conforme a resposta**.

As que o acervo já validou:

| Para separar | Pergunte | Ficha |
|---|---|---|
| agudo × crônico (decide quem manda) | há quanto tempo? começou de repente? | Pulso 3 |
| Qi × Yang do Baço | a dor melhora com pressão e com calor? membros frios? sede? | ZF 2 |
| vazio de Qi do Baço | o ventre incha **depois** de comer? | ZF 2 |
| Frio-Umidade × Umidade-Calor | língua branca ou amarela gordurosa? doce na boca? casa úmida, roupa secando dentro? | ZF 2 |
| Fogo do Fígado × Subida do Yang | **como estão os lombos e as pernas?** firmes ou lassos? | ZF 5 |
| zumbido de Sangue vazio × de Fogo | o ruído é de cigarras ou de mar? | ZF 5 |
| estagnação de Qi do Fígado | bola na garganta que não desce nem sobe? | ZF 5 |
| qual vazio no olho | olho seco e sem brilho (Sangue), que não se fixa (Yin) ou vermelho (Fogo/Yang)? | ZF 5 |
| Vesícula Biliar | palpitação de medo, não consegue ficar parado? | ZF 5 |
| vazio de Yin do Coração | calor nas palmas, nas solas e no peito (Wu Xin Fan Re)? | ZF 1 |
| as duas mucosidades do Coração | apatia ou agitação? | ZF 1 |
| falso calor | corpo quente mas quer se cobrir? sede sem vontade de beber? | ZF 1 |
| Yang × Yin do Rim | tem mais frio ou mais calor? diarreia de madrugada (Yang)? dente mole (Yin)? | ZF 4 |
| Qi do Rim sem solidez | urina escapa, clara, à noite? | ZF 4 |
| dor lombar: Bexiga × Rim × meridiano | como urina? piora no frio, no trajeto? | ZF 4 |
| Secura × Yin vazio do Pulmão | começou com a estação? calor no fim da tarde, suor noturno? | ZF 3 |
| a natureza da mucosidade | como é o escarro (cor, quantidade, consistência)? | ZF 3 |
| umidade | boca seca **sem** sede? | ZF 3 |
| causa iatrogênica | toma algo refrescante (Yang do Baço) ou aquecedor e ressecante, inclusive fitoterápico (Yin do Rim)? | ZF 2, ZF 4 |
| a sede | quer gelado (Calor em excesso), não tem preferência (Calor por vazio de Yin), não quer beber (Umidade), quer quente mesmo sem sede (Frio acumulado)? | Ross, acervo |
| dor menstrual | a dor vem antes (estagnação de Qi), durante (estase de Sangue) ou depois (vazio de Qi e de Sangue)? E como é? | Ross + Auteroche |
| menorragia pelo Baço | houve trabalho físico pesado antes de começar? | Ross, acervo |

**Queixa específica** (olho, ouvido, cefaleia, lombar, urina…): procure em `acervo/sionneau-indice-sintomas.md` o volume e a página nos 8 volumes de *Maladies et symptômes en médecine chinoise*.
- Cada capítulo traz os padrões daquela queixa, com sintomas, língua, pulso, princípio e pontos. Cada padrão vira uma ou duas perguntas que o separam dos outros.
- ⚠ O índice diz só onde está; **os padrões não estão transcritos aqui**. Se o PDF abrir (Apêndice, "PDFs do acervo"), leia a página e cite volume e página. Se não abrir, dê o volume e a página e não invente os padrões.
- A página do PDF é igual à impressa, menos no vol. 3 (PDF = impressa + 12) e no vol. 7 (PDF = impressa − 2).

### 6. Alertas

Liste à parte, com a fonte, os sinais de gravidade e as armadilhas (⚠) que se aplicam ao caso.
- Os agudos do princípio 5 vão na primeira linha.
- A lista completa está em `fluxo/alertas.md`.

### 7. Tratamento e pontos — só se pedido

Entre nesta parte só se o terapeuta pedir, ou se a ficha trouxer a conduta junto com a síndrome.
- Antes de escrever, leia `pontos/como-entregar-pontos.md`: de onde vêm os pontos, como entregar, a notação AM/DM e o que fica de fora.
- Dietoterapia está fora deste acervo.

## Formato da resposta

Use esta estrutura. Encurte quando o caso for simples, mas mantenha a ordem. Um exemplo completo está em `fluxo/exemplo-de-resposta.md`.

```markdown
## Achados
- Pulso: posição N lado — [descrição, com força/sem força] …
- Língua: …  · Sintomas-chave: …  · Contexto: [agudo/crônico, idade, uso de medicação]
- Descontado como normal: … · Faltando: …

## Hipóteses
### 1. [Síndrome] — [mais provável / possível / menos provável]
- **A favor:** …
- **Contra / não explica:** …
- **Pulso esperado:** … (fonte) → [bate / não bate, e por quê]
- **Fonte:** [ficha, bloco] · [autor, pág.]
### 2. …

## Perguntas de desempate
1. [pergunta de uma linha] → se sim, [hipótese X]; se não, [hipótese Y]

## Alertas
- [sinal de gravidade ou armadilha ⚠, com fonte]

## Princípio de tratamento  ← só se pedido ou se a ficha dá
- [como a ficha registra, com fonte. Ex.: "aumentar o Qi, fortificar o Baço"]

## Fora do acervo / pendências
- [o que o caso pediu e as fichas não cobrem; pendências do terapeuta que afetam este caso]
```

## Mapa das referências

Leia só o que o caso pede. Os caminhos são relativos a `references/`. Os arquivos de `fluxo/`, `pontos/` e `interrogatorio/` são indicados no passo em que entram; as fichas de pulso, em `fluxo/ler-o-pulso.md`.

- **As fichas inteiras** (`pulso/`, `zangfu/01` e `03` a `06`) têm de 130 a 260 linhas cada. Cada uma começa pela fonte e termina num bloco "O que fica, na prática", o resumo para consulta rápida.
- **As fichas por síndrome** (`zangfu/coracao-intestino-delgado/`, `zangfu/baco-estomago/`) têm de 10 a 30 linhas e terminam no princípio de tratamento. Cada índice tem cerca de 45.

| Arquivo | Leia quando |
|---|---|
| `zangfu/coracao-intestino-delgado/00-indice.md` (ZF 1) | palpitação, insônia com sonhos, amnésia, dor no peito, afta com ardor urinário, mucosidades no Coração, estase |
| `zangfu/baco-estomago/00-indice.md` (ZF 2) | digestão, distensão, fezes, ptose e prolapso, sangramento por vazio, umidade, as quatro síndromes do Estômago. Primeiro o índice; depois só as fichas das síndromes finalistas |
| `zangfu/03-pulmao-e-intestino-grosso.md` | tosse, escarro, resfriado frequente, transpiração, secura, obstipação, diarreia por umidade-calor |
| `zangfu/04-rim-e-bexiga.md` | lombar, urina, edema, zumbido e surdez, impotência, ciclo por vazio, ossos e dentes |
| `zangfu/05-figado-e-vesicula-biliar.md` | pulso em corda, cefaleia, vertigem, irritabilidade, flanco, olhos, tremor e Vento, corrimento, medo |
| `zangfu/06-sindromes-complexas.md` | duas síndromes juntas ou sinal de segundo órgão: as 12 combinações |
| `acervo/ross-zang-fu.md` | onde fica cada assunto no Ross; causas mistas; triagem; perguntas-chave; tabelas de comparação |
| `acervo/sionneau-indice-sintomas.md` | queixa específica: volume e página no Sionneau |
| `acervo/pi-wei-lun.md` | Baço fraco com calor junto, Fogo Yin, Estômago vazio causando sintoma longe dele |
| `acervo/lingua-kirschbaum.md` | o porquê da decisão sobre a fonte de língua |
| `acervo/tecnicas-do-tiago.md` | antes de sugerir pontos ou técnica |
| `00-como-usar-e-chaves.md` | as 16 chaves do material, ou o significado das marcas 🔑 🔴 ⚠ ✅ ⬜ |
| `apendice-fontes-e-pendencias.md` | estado de cada fonte, o que não foi fichado, os PDFs do acervo, as pendências do terapeuta, as correções de cada versão |
| `interno/` | **não se lê para responder caso.** Fichas originais e conferências entre autores, para quem for mudar a skill |

**Arquivos que não vieram nesta skill:**
- As fichas citam `../inspecao/…`, `../lingua/…` e a "ficha do interrogatório".
- As notas de acervo citam `anamnese.md`, `doencas-ocidentais.md` e `memoria/feedback.md`, que são da skill de prontuário.

Se a resposta depender de um deles, diga que o arquivo não está disponível.

**Limites e pendências:** estão no apêndice, com o que ainda não foi fichado e onde ficam os PDFs. Mencione uma pendência só quando ela afetar o caso em análise.
