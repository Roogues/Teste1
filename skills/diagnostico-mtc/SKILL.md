---
name: diagnostico-mtc
description: Diagnóstico em Medicina Chinesa pelo pulso, pela língua e pelas síndromes Zang Fu, montado sobre o acervo do terapeuta (Auteroche, Bob Flaws, Jeremy Ross, Mai Jing, Sionneau, Kirschbaum). Use sempre que o usuário descrever achados de pulso (posição 1/2/3, cun/guan/chi, em corda, escorregadio, fino, profundo, rápido, sem força…), língua (fissura, marcas de dente, revestimento) ou sintomas de um paciente e quiser a diferenciação de padrões; pedir hipóteses diagnósticas em MTC; perguntar qual síndrome Zang Fu explica um quadro; ler as respostas do questionário de anamnese ou montar perguntas dirigidas para uma queixa; conferir um diagnóstico contra o pulso esperado; resolver pulso que contradiz o sintoma; ou citar síndromes como Yang do Rim vazio, estagnação do Qi do Fígado, Fígado e Baço em dissonância. Vale mesmo quando a pessoa não diz "diagnóstico" e só cola o pulso e a queixa. Devolve hipóteses ranqueadas com fonte e página, perguntas de desempate e alertas, sempre para o terapeuta validar.
---

# Diagnóstico em Medicina Chinesa — pulso, língua e Zang Fu

Esta skill transforma achados clínicos (pulso, língua, sintomas, contexto) em **hipóteses de padrão ranqueadas**, cada uma com a fonte. A base são **13 fichas**: 7 sobre o pulso e 6 sobre as síndromes dos Zang Fu. Elas foram escritas a partir do acervo do terapeuta e conferidas autor contra autor. Junto delas há **5 notas de acervo** (`references/acervo/`): a decisão sobre a fonte de língua, o mapa do Ross, o índice de sintomas do Sionneau, o *Pi Wei Lun* e como o terapeuta escolhe a técnica. E há o **questionário de anamnese** revisado (`references/interrogatorio/`), com as perguntas e a leitura de cada resposta. Quem decide é sempre o terapeuta. A skill organiza o raciocínio, aponta o que falta perguntar e mostra onde os autores discordam.

**Como as fichas falam:** "eu" é quem escreveu a ficha; "ele" e "decisão dele" são o terapeuta. Quando uma ficha diz "decisão dele de 06/12/2026", trate como regra fixa. O inverso também vale: **observação sobre o jeito dele de trabalhar não vira regra sem ele dizer que é regra** (`acervo/tecnicas-do-tiago.md`).

## Princípios, e por que existem

1. **Tudo com fonte.** Cada afirmação clínica leva a ficha e o autor, e também a página quando a ficha dá. Se a ficha dá só a faixa de páginas, cite a faixa. O acervo nasceu com a regra "o que não tinha fonte, não entrou", e o terapeuta confere pelo livro. Afirmação sem página não tem como ser checada.
   - Se a pergunta sai do que as fichas cobrem, diga **"fora do acervo"**.
   - Se ajudar, dê conhecimento geral de MTC, mas separado e marcado como "sem fonte conferida". Nunca o misture com o que tem ficha.

2. **Divergência se mostra, não se resolve.** Onde Auteroche, Flaws, Ross e Mai Jing dizem coisas diferentes, apresente cada versão com a fonte. Escolher entre elas é decisão clínica do terapeuta. As divergências conhecidas já estão marcadas nas fichas (⚠, 🔴, ⬜).

3. **Nenhum sinal fecha diagnóstico sozinho.** Os três autores dizem isso com as próprias palavras (Pulso 5 ②e). O pulso confirma ou questiona o quadro, mas não o substitui. Uma hipótese precisa do conjunto: pulso, língua, sintomas e evolução.

4. **A saída é técnica e única.** Ela é escrita para o terapeuta, no vocabulário da MTC. Correspondência ocidental e prognóstico entram quando a ficha os dá, como informação clínica.

5. **Sinal de gravidade é informação, não motivo para recuar.** O terapeuta corrigiu isso na ficha Zang Fu 6 (correção de 06/12/2026): os quadros graves são justamente os que chegam ao consultório dele. Aponte o sinal, diga de onde ele vem e o que indica (o que está pegando e em quanto tempo esperar mudança). Não acrescente avisos genéricos de "procure um médico".
   - A exceção são os quadros **agudos em curso** que a própria ficha marca como atendimento imediato em outro lugar: Zang Fu 5 F2, Fogo no acme com convulsão e perda de consciência; Zhong Feng instalando-se; Yang do Coração prestes a desaparecer. Por decisão dele de 11/12/2026, entra também a **dor cardíaca verdadeira** do Auteroche: aperto na frente do peito, dor constritiva, rosto cinzento, suor frio (`interrogatorio/`, bloco 6). Nesses casos, diga isso com clareza, na primeira linha.

6. **O que não se usa, por decisão dele.**
   - **Maciocia**, nem como fonte nem como segunda opinião (decisão de 18/11/2026). Ele põe a opinião dele com o peso do clássico, sem aviso (`acervo/lingua-maciocia-vs-kirschbaum.md`). Se o usuário trouxer uma leitura do Maciocia, diga que ela está fora do acervo e dê a da fonte adotada.
   - **Fórmulas de fitoterapia chinesa**, de qualquer livro (Sionneau, Ross, *Pi Wei Lun*). A fitoterapia dele é a ocidental, pela skill `fitoterapia-ocidental`. Desses livros se usa a teoria e o raciocínio.

## Como escrever (decisões do terapeuta)

- **Posição, não nome de órgão.** Escreva "posição 2 esquerda em corda": número primeiro, lado junto, nome chinês (cun, guan, chi) só quando precisar.
  - **Não use** "barreira", "polegar" nem "pé", que são as palavras dos livros.
  - **Não escreva** "pulso do Fígado". A posição é uma região do corpo antes de ser um órgão: em corda na posição 1 pode ser cefaleia; na posição 3, ciatalgia (Pulso 1 ③).
  - Primeiro descreva o achado; depois diga o que conclui dele.
- **"Com força" ou "sem força" vem antes do nome do pulso.** O mesmo pulso é Plenitude com força e Vazio sem força (Pulso 2 ⑧).
- **Escorregadio, sempre**, inclusive ao citar Auteroche e Flaws, que imprimem "deslizante".
- **Equivalências de tradução** (Pulso 4 e Apêndice):

  | Este material | Também aparece como |
  |---|---|
  | superficial (Fu), no Auteroche | **flutuante**, no Flaws — o mesmo pulso |
  | lento (Huan) | relaxado |
  | mole (Ru) | macio, úmido |
  | tenso (Jin), no Auteroche | **apertado** no Flaws, **duro** no Ross |
  | escorregadio (Hua) | deslizante |

- ⚠ **A armadilha do "tenso":** no **Ross**, "tenso" é o pulso **em corda (Xian)**, e não o Jin do Auteroche. Ao citar o Ross, escreva "em corda" e anote que no livro está "tenso". (Leitura ainda a confirmar no original inglês.)
- **Pontos:** as fichas convertem a notação do Auteroche, AM → VC e DM → VG. Essa leitura está **pendente de confirmação** pelo terapeuta. Ao citar ponto de VC ou VG vindo do Auteroche, avise uma vez na resposta.

## O fluxo

### 1. Recolher e normalizar os achados

Liste o que veio e o que falta. O ideal tem quatro partes:

- **Pulso:** as seis posições, profundidade, força, frequência, ritmo e calibre.
- **Língua:** cor, forma e revestimento.
- **Queixa e sintomas.**
- **Contexto:** idade, sexo, se o quadro é agudo ou crônico, estação, medicamentos e fitoterápicos em uso.
- **Causas que não são externas nem internas** (Ross cap. 4, `acervo/ross-zang-fu.md`): alimentação e **o modo de comer** (horário irregular, pressa, comer transtornado); ocupação, física e mental; trabalho em excesso; exercício de menos ou demais; constituição.

Não trave por falta de dado: trabalhe com o que há e transforme o que falta em pergunta de desempate.

**Respostas do questionário de anamnese** (blocos 1 a 13, por órgão, triagem): leia `references/interrogatorio/questionario-de-anamnese.md`. Cada resposta tem a leitura com autor e página, e as divergências já estão marcadas (a sede, a dor menstrual). O dado que falta vira a pergunta do bloco correspondente, com as palavras de lá, que o paciente entende sem saber MTC.

Antes de interpretar, **desconte o que é normal** (Pulso 1 ⑥ ⑦; Pulso 2 ⑧):

- **Variações fisiológicas:** idade, sexo, peso, estatura, se comeu, bebeu, andou ou está com fome, e a estação.
- **Pulsos que não são doença:** pulso oblíquo ou invertido; lento calmo e regular; escorregadio em pessoa saudável ou em grávida.
- **Tomada:** precisa de pelo menos um minuto, com três pressões por posição.

### 2. Ler o pulso

- **Pulso associado é a soma literal dos sentidos** (Pulso 3 ② ③).
- **Pares que não coexistem:** superficial × profundo, retardado × rápido, vazio × cheio. Se vieram juntos na mesma posição, a tomada falhou ou mudou de posição. Peça para retomar antes de concluir (Pulso 3 ①).
- **Posição como região primeiro:** em corda ou apertado na posição 3 pode ser só ciática ou dor sacroilíaca. Não é obrigatoriamente Rim (Pulso 4 ②d).
- **Tendência natural de cada órgão** (Ross, Pulso 5 ②b):

  | Órgão | Tendência | Motivo |
  |---|---|---|
  | Rim | profundo | guarda o Jing |
  | Baço | vazio e médio | faz o Sangue |
  | Fígado | em corda | perde a soltura |
  | Coração | intermitente | é o ritmo |
  | Pulmão | superficial | é o Qi |

- **Três profundidades:** superficial é Qi, média é Sangue, profunda é Essência (Ross, Pulso 5 ②a).
- **Dois níveis por posição:** a víscera (Fu) no superficial e o órgão (Zang) no profundo. Essa leitura tem fonte clássica no Mai Jing (Pulso 6 ①).
  - Quando o achado for vazio ou cheio num nível de uma posição, consulte **as 24 combinações do Mai Jing** (Pulso 7). Elas trazem os sintomas e o canal a tratar.
  - ⬜ Qual correspondência o terapeuta usa na clínica ainda está pendente, então apresente a leitura em dois níveis como possibilidade, com a fonte.
- **Ritmo irregular** (atado, acelerado, periódico): decida por duas perguntas. A parada é regular? O pulso é rápido ou lento? (Pulso 2 ⑦)

### 2b. Ler a língua

🔒 **A fonte de língua é a Barbara Kirschbaum** (*Atlas of Chinese Tongue Diagnosis*, vol. 1), por decisão dele de 18/11/2026. As fichas de língua ainda não vieram. O que há são as leituras dela registradas em `acervo/lingua-maciocia-vs-kirschbaum.md`:

- **As bordas não se dividem por órgão.** Fígado e Vesícula ficam juntos no terço médio (Kirschbaum, PDF pág. 23). Marca de um lado só corresponde ao **lado do corpo**. ⛔ Não escreva "borda esquerda = Fígado, direita = Vesícula", que é do Maciocia.
- **Fissura central** é do Estômago e vem de **hábito alimentar**. Some quando o hábito muda. ⛔ Não use a "Heart crack" constitucional do Maciocia.
- **Marcas de dente:** quanto mais fundas e nítidas, mais sério o vazio do Qi de Estômago e Baço, **e do Yang de Baço e Rim**. Marcas desiguais, de um lado só, apontam o lado do corpo.
- **A população muda o que se vê:** fora da China, fissura por vazio de Yin é comum, e revestimento grosso e gorduroso é menos comum que nos atlas chineses.
- ⛔ **Também caiu com o Maciocia** o mapa "centro = Baço e Estômago".
- A língua que aparece **dentro de cada síndrome** nas fichas Zang Fu é a descrição do Auteroche e continua valendo como parte do quadro. ⬜ Se num caso uma leitura do Auteroche e uma da Kirschbaum se chocarem, mostre as duas (princípio 2).

### 3. Montar as hipóteses

Vá do geral ao particular. Ferramentas e aforismos:

- **O caminho:** Oito Princípios (Flaws Tab. 7.1, em Pulso 4) → Qi e Sangue (Tab. 7.2) → órgão → síndrome (fichas Zang Fu).
- **Triagem dos Oito Princípios pelo Ross** (cap. 5, Tab. 5.2 a 5.4; `acervo/ross-zang-fu.md`), com perguntas que o paciente responde sem saber MTC:

  | Pergunta | Separa |
  |---|---|
  | alivia ou piora com a pressão? | Vazio × Plenitude |
  | alivia com calor ou com frio? | Frio × Calor |
  | começou de repente ou devagar? | Superfície × Interior |
  | voz e respiração fracas, ou altas e pesadas? | Vazio × Plenitude |

- **Aforismos que orientam:**
  - "Se há Plenitude é Yang Ming, se há Vazio é Tai Yin": vazio puxa para o Baço, plenitude para o Estômago (ZF 2).
  - "Os Rins não têm a síndrome Plenitude": plenitude ali é da Bexiga ou é Fogo Vazio (ZF 4).
  - "Todo Fígado é em corda": sem corda, desconfie do Fígado; o que vem junto nomeia a síndrome (ZF 5).
  - "Todo o excedente do Fígado se transforma em Fogo": a escada estagnação → Fogo → Yang sobe → Vento. O degrau muda a conduta (ZF 5).
  - "O Baço é a origem das mucosidades, o Pulmão é o vaso que as conserva" (ZF 3).
  - A estase de sangue é plenitude na forma e vazio na origem (ZF 1).
- **Sinais de que entrou um segundo órgão** (ZF 6 ⑥):

  | Sinal | O que entrou |
  |---|---|
  | lombos e joelhos lassos | Rim |
  | diarreia junto com queixa de cima | Baço |
  | lábio e unha arroxeados | estase, e o quadro é grave |
  | flanco dolorido | Fígado |

  **Se fecharem duas síndromes, confira na ZF 6 se o par tem nome próprio.** Se tiver, o princípio de tratamento é o do par (não a soma dos dois), o livro diz qual é a origem, e os pontos são outros.
- **Ranqueie** pela quantidade e pelo peso dos achados a favor, e pelos achados contra. Uma hipótese com um sinal-chave contra (por exemplo, lombos lassos contra Fogo do Fígado puro) cai, mesmo com muitos sinais a favor.

### 4. Conferir pelo pulso esperado

Para cada hipótese, diga **que pulso cada autor espera**: Auteroche (fichas Zang Fu), Flaws Tab. 7.5 (Pulso 4 ①), Ross (as tabelas de conferência nas fichas Zang Fu; a Tab. 17.4 do Fígado está em Pulso 5 e ZF 5). Compare com o que foi sentido.

Se pulso e sintoma não batem:

- 🔴 **Agudo segue o sintoma; crônico segue o pulso.** E, acima dos dois, **o vazio real manda sobre a plenitude aparente**, venha de onde vier (Pulso 3 ⑤).
- **Em caso crônico por deficiência, não espere o pulso do livro**; o próprio Flaws avisa. A outra saída é o mecanismo do **Fogo Yin** (Pulso 4 ③). As duas leituras não se excluem.
  - O Fogo Yin vem do *Pi Wei Lun* de Li Dong-yuan (`acervo/pi-wei-lun.md`): calor que nasce do vazio do Baço, em paciente cansado que come mal, e que piora quando se tenta apagá-lo com frio. Pense nele quando o caso não fecha porque tem vazio e calor juntos.
  - ⬜ A formulação do *Pi Wei Lun* e a da transcrição do Flaws ainda não foram conferidas uma contra a outra.
- **Prognóstico pela concordância:** doença aguda pede pulso forte, crônica pede pulso fraco; o contrário é ruim (Pulso 3 ④).

### 5. Perguntas de desempate

Feche com **1 a 3 perguntas**, as que mais separam as hipóteses que sobraram. Prefira as de uma linha, que o paciente responde sem interpretação. O critério é do Ross (cap. 17): **a pergunta boa é a que muda o diagnóstico conforme a resposta**, e o médico experiente chega lá com poucas perguntas-chave. As que o acervo já validou:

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
| dor menstrual | a dor vem antes (estagnação de Qi), durante (estase de Sangue) ou depois (vazio de Qi e de Sangue)? | Ross, acervo |
| menorragia pelo Baço | houve trabalho físico pesado antes de começar? | Ross, acervo |

**Queixa específica** (olho, ouvido, cefaleia, lombar, urina…): procure a queixa em `acervo/sionneau-indice-sintomas.md`. Ele dá o volume e a página nos 8 volumes de *Maladies et symptômes en médecine chinoise*. Cada capítulo traz os padrões daquela queixa, com sintomas, língua, pulso, princípio e pontos.
- **O questionário dirigido sai da lista de padrões:** cada padrão vira uma ou duas perguntas que o separam dos outros.
- ⚠ O índice diz só onde está. **Os padrões não estão transcritos aqui.** Se o PDF abrir (veja Limites), leia a página e monte as perguntas a partir dela, citando volume e página. Se não abrir, dê o volume e a página e não invente os padrões.
- A página do PDF é igual à impressa, menos no vol. 3 (PDF = impressa + 12) e no vol. 7 (PDF = impressa − 2).

### 6. Alertas

Liste à parte, com a fonte, os sinais de gravidade que aparecerem (princípio 5):

- **No pulso** (Pulso 2 ⑧):
  - dispersado, sem vínculo
  - apressado, acima de 7 por ciclo
  - vasto em doença crônica de vazio
  - em corda, fino e firme "como gume de espada"
- 🔴 **Pulso superficial sem raiz em pessoa exausta**, o sinal mais sério da ZF 6. Não confundir com o superficial com força do Vento-Frio.
- **Lábio e unha arroxeados com edema**, ZF 6 nº 2.
- **Hemoptise no Yin de Pulmão e Rins vazio**, ZF 6 nº 4.
- **Yang do Coração prestes a desaparecer:** suor profuso, membros frios, lábios azulados, pulso tênue como se fosse parar (ZF 1).
- 🔴 **Dor cardíaca verdadeira:** aperto na frente do peito, dor constritiva, rosto cinzento, suor frio. Atendimento imediato em outro lugar (Auteroche, cap. II; decisão de 11/12/2026).
- **Vento do Fígado:** F1 pode dar Zhong Feng; F2 é agudo, febril e com perda de consciência, e a marca é a língua salpicada de pontos vermelhos (ZF 5).

Coloque também nos alertas as armadilhas que a ficha marca com ⚠ e que se aplicam ao caso. Exemplo: o falso calor da ZF 1, em que o corpo está quente mas a pessoa quer agasalho.

### 7. Princípio de tratamento e pontos — só como as fichas dão

Entre nesta parte só se o terapeuta pedir ou se a ficha trouxer a conduta junto com a síndrome. Use o princípio e os pontos **exatamente como a ficha registra**: a conduta do Auteroche, os canais e pontos do Mai Jing (Pulso 7). A regra das 24 é "vazio se trata no par, plenitude se trata em si mesma". Cite a fonte e não invente pontos.

**Como entregar os pontos** (`acervo/tecnicas-do-tiago.md`). O terapeuta usa várias técnicas: MTC clássica pelos canais, Tung, auriculoterapia e craniopuntura. Ele escolhe caso a caso, pelo "caminho mais fácil, mais curto, por resultado mais óbvio".
- Dê por padrão **os pontos dos canais clássicos**, como a ficha ou o livro registra, porque vêm com livro e página.
- Diga que é **sugestão**, e ofereça numa linha o equivalente em outra técnica (Tung pela skill `tung-terapeutica`). Sem insistir e sem montar as quatro versões.
- Nunca escreva que ele "trabalha com X".
- O livro *Combinações dos Pontos de Acupuntura*, do Ross, serve de conferência, não de protocolo. Os pontos do Sionneau entram só lidos no livro, com volume e página.

**Fitoterapia chinesa não entra** (princípio 6). **Dietoterapia** está fora deste acervo; diga isso.

## Formato da resposta

Use esta estrutura. Encurte quando o caso for simples, mas mantenha a ordem.

```markdown
## Achados
- Pulso: posição N lado — [descrição, com força/sem força] …
- Língua: …  · Sintomas-chave: …  · Contexto: [agudo/crônico, idade, uso de medicação]
- Descontado como normal: … · Faltando: …

## Hipóteses
### 1. [Síndrome] — [mais provável / possível / menos provável]
- **A favor:** … 
- **Contra / não explica:** …
- **Pulso esperado:** Auteroche … · Flaws (Tab. 7.5) … · Ross … → [bate / não bate, e por quê]
- **Fonte:** [ficha, bloco] · [autor, pág.]
### 2. …

## Perguntas de desempate
1. [pergunta de uma linha] → se sim, [hipótese X]; se não, [hipótese Y]

## Alertas e divergências
- [sinal de gravidade ou armadilha ⚠, com fonte]
- [onde os autores divergem neste caso, cada um com a fonte]

## Princípio de tratamento  ← só se pedido ou se a ficha dá
- [como a ficha registra, com fonte]

## Fora do acervo / pendências
- [o que o caso pediu e as fichas não cobrem; pendências do terapeuta que afetam este caso]
```

**Exemplo (resumido).** Entrada: "Mulher, 52 anos. Posição 2 esquerda em corda, fina, rápida; posição 3 dos dois lados fina, sem força. Cefaleia que vai e vem, vertigem, zumbido, lombos fracos, calor nas mãos à noite. Língua vermelha, pouco revestimento."

```markdown
## Hipóteses
### 1. Subida do Yang do Fígado — mais provável
- **A favor:** em corda + fino + rápido; cefaleia momentânea; vertigem; lombos lassos; língua vermelha com pouco revestimento
- **Contra / não explica:** —
- **Pulso esperado:** Auteroche em corda, fino, rápido → bate. Flaws e Ross: sem entrada própria nas tabelas transcritas
- **Fonte:** Zang Fu 5, bloco E · Auteroche, livro págs. 343–359
### 2. Yin do Fígado e dos Rins vazio (síndrome complexa nº 5) — possível, pode ser a raiz da 1
- **A favor:** calor nas mãos à noite (parte do calor nos cinco centros); zumbido; lombos lassos; pulso fino e rápido
- **Falta confirmar:** flancos doloridos e zumbido "de cigarra", as marcas que a separam da nº 4
- **Fonte:** Zang Fu 6, nº 5 · Auteroche, livro págs. 360–374
### 3. Fogo do Fígado — menos provável
- **Contra:** lombos lassos e pulso fino denunciam vazio embaixo; a cefaleia não é contínua nem ardente
- **Fonte:** Zang Fu 5, tabela "o que separa D de E"

## Perguntas de desempate
1. O zumbido é de cigarras ou de mar? → cigarras puxa para o vazio (2); mar, para o Fogo (3)
2. Os flancos doem? → sim reforça a 2

## Alertas e divergências
- ⚠ Na 1, "a aparência da doença está no excesso de Yang, porém a realidade está no Vazio de Yin": dispersar piora (ZF 5, E)
```

## Mapa das referências

Leia só a ficha que o caso pede. Cada ficha tem de 130 a 260 linhas, começa pela fonte e termina num bloco "O que fica, na prática", que é o resumo para consulta rápida. Os caminhos são relativos a esta pasta.

| Arquivo | Leia quando |
|---|---|
| `references/00-como-usar-e-chaves.md` | quiser as 16 chaves do material reunidas, ou o significado das marcas 🔑 🔴 ⚠ ✅ ⬜ |
| `references/pulso/01-lugar-e-tecnica.md` | posições, correspondências (Figura 19, as tabelas do Auteroche e do Flaws), técnica da tomada, pulso normal, variações normais |
| `references/pulso/02-os-28-pulsos.md` | precisar da definição e do significado de um pulso (superficial, profundo, em corda, os três de ritmo irregular…) |
| `references/pulso/03-pulsos-associados-e-discordancia.md` | pulsos combinados, pares impossíveis, prognóstico, pulso × sintoma |
| `references/pulso/04-o-que-so-o-flaws-tem.md` | conferir síndrome → pulso (Tab. 7.1, 7.2, **7.5**); posições cubitais e as seis sensações anormais da posição 3; Fogo Yin |
| `references/pulso/05-o-ross-e-as-divergencias.md` | três profundidades, tendência de cada órgão, Tab. 17.4 do Fígado, a divergência sobre os dois níveis |
| `references/pulso/06-o-mai-jing-a-fonte.md` | o que o clássico diz sobre os dois níveis, a posição 3 direita (Porta do Infante, Ming Men, Triplo Aquecedor), o Pericárdio |
| `references/pulso/07-tabela-de-consulta-do-mai-jing.md` | achado de vazio ou cheio num nível de uma posição: as 24 combinações com sintomas e canal a tratar |
| `references/zangfu/01-coracao-e-intestino-delgado.md` | palpitação, insônia com sonhos, amnésia, dor no peito, afta com ardor urinário, mucosidades no Coração, estase |
| `references/zangfu/02-baco-e-estomago.md` | digestão, distensão, fezes, ptose e prolapso, sangramento por vazio, umidade, as quatro síndromes do Estômago |
| `references/zangfu/03-pulmao-e-intestino-grosso.md` | tosse, escarro, resfriado frequente, transpiração, secura, obstipação, diarreia por umidade-calor |
| `references/zangfu/04-rim-e-bexiga.md` | lombar, urina, edema, zumbido e surdez, impotência, ciclo menstrual por vazio, ossos e dentes |
| `references/zangfu/05-figado-e-vesicula-biliar.md` | pulso em corda, cefaleia, vertigem, irritabilidade, flanco, olhos, tremor e Vento, corrimento, medo e insegurança |
| `references/zangfu/06-sindromes-complexas.md` | quando duas síndromes coexistem ou aparece sinal de segundo órgão: as 12 combinações |
| `references/apendice-fontes-e-pendencias.md` | estado de cada fonte, conversão de página PDF ↔ livro, equivalências, pendências e correções desta versão |
| `references/acervo/lingua-maciocia-vs-kirschbaum.md` | qualquer leitura de língua: o que vale da Kirschbaum e o que caiu com o Maciocia |
| `references/acervo/ross-zang-fu.md` | onde fica cada assunto no livro do Ross; causas mistas; triagem dos Oito Princípios; perguntas-chave; tabelas de comparação (Vento, Umidade × Mucosidade) |
| `references/acervo/sionneau-indice-sintomas.md` | queixa específica: volume e página no Sionneau, para o questionário dirigido |
| `references/acervo/pi-wei-lun.md` | Baço fraco com calor junto, Fogo Yin, Estômago vazio causando sintoma longe dele |
| `references/acervo/tecnicas-do-tiago.md` | antes de sugerir pontos ou técnica |
| `references/interrogatorio/questionario-de-anamnese.md` | vieram respostas da anamnese, ou falta saber o que perguntar: as perguntas por bloco, a leitura de cada resposta (Auteroche cap. II, Ross caps. 4 e 5), as perguntas-chave por órgão e a triagem |

As fichas citam arquivos que **não vieram** nesta skill: `../inspecao/…`, `../lingua/…` e a "ficha do interrogatório" (o questionário em `interrogatorio/` cobre parte dela). As notas de acervo citam `anamnese.md`, `doencas-ocidentais.md` e `memoria/feedback.md`, que são da skill de prontuário. Se a resposta depender deles, diga que o arquivo não está disponível.

## Limites — o que está fora do acervo, por enquanto

- **Ainda não fichado:**
  - inspeção e língua (as fichas existem, mas não vieram; da língua há só as leituras da Kirschbaum em `acervo/`)
  - do interrogatório veio o questionário de anamnese revisado (`interrogatorio/`), não a ficha completa do capítulo
  - palpação do corpo (Auteroche, livro 234–236)
  - capítulos 5, 6 e 8 a 12 do Flaws
  - o índice completo do Mai Jing além das 24
- **Autores do acervo que não entraram:** Deadman, Ping Chen e Michel Odoul. **Sionneau, Kirschbaum e *Pi Wei Lun* entraram como mapa** (onde está cada coisa e para que serve), sem transcrição.
- **Fora do escopo desta skill:** seleção de pontos além do que a ficha ou o livro registra, e **dietoterapia chinesa**. São as próximas frentes do assistente.
- **PDFs do acervo:** ficam no computador do terapeuta, em `C:\Users\NoteBook\Documents\Medicina Chinesa\Autores\…`; a Kirschbaum ainda está em `Desktop\Downloads Livros\`. Se a sessão roda nesse computador e o arquivo abre, confira na página indicada.
  - Leem-se direto, pela camada de texto: Sionneau, Ross (a cópia `Zang Fu - Jeremy Ross.pdf`; a outra é escaneada), *Pi Wei Lun*, Kirschbaum e Mai Jing.
  - Leem-se por imagem, porque são escaneados: Auteroche e o livro de pulso do Flaws.
  - Se o arquivo não abrir, cite a página para ele conferir.

## Pendências que dependem do terapeuta

Mencione apenas quando afetarem o caso em análise:

1. **Qual correspondência de pulso ele usa na clínica**, agora que o Mai Jing confirmou a leitura em dois níveis (Pulso 5 e 6, Apêndice).
2. **AM = Vaso Concepção e DM = Vaso Governador** na notação do Auteroche. A leitura é coerente com todos os pontos citados, mas falta a legenda do livro (Apêndice).
3. **"Tenso" no Ross = em corda (Xian)**, a confirmar no original inglês; e o "flutuante" do Ross no Sangue do Fígado vazio, provável erro de OCR (ZF 5, nota ²).
4. **Fogo Yin:** a formulação do *Pi Wei Lun* (calor do vazio do Baço) e a da transcrição do Flaws ("fogo do Fígado de Li Dong-yuan e Zhu Dan-xi") ainda não foram conferidas uma contra a outra (Pulso 4 ③).
5. **Língua:** esta versão da skill usa a Kirschbaum para ler a língua como sinal e mantém a língua do Auteroche dentro das síndromes. O arranjo é desta skill, e falta ele confirmar.
6. **Vida sexual no questionário:** a leitura espera o Ross, *Zang Fu*, cap. 4 (PDF págs. 50 a 52), a ser transcrito numa sessão no computador dele, onde o PDF abre pela camada de texto (`interrogatorio/`, bloco 9.3).
