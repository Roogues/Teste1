# Planejamento — Assistente de Diagnóstico em Medicina Chinesa

> Resumo do planejamento feito em sessão anterior, para continuidade em novos chats.
> Data: 06/07/2026

## Objetivo

Construir um **assistente de diagnóstico em Medicina Tradicional Chinesa (MTC)** para integração ao grupo de agentes de IA do usuário. Foco inicial em duas frentes:

1. **Acupuntura**
2. **Dietoterapia chinesa**

## Autores de referência

A base de conhecimento será construída a partir dos materiais destes autores:

- **Bob Flaws**
- **Jeremy Ross**
- **Philippe Sionneau**
- **Auteroche**
- **Ping Chen**
- **Michael Odoul**

O usuário mencionou ainda **mais dois materiais importantes** que serão enviados depois (ainda não identificados).

## Situação dos materiais (onde estão)

- **Pasta local no Windows**: `C:\Users\NoteBook\Documents\Medicina Chinesa\Autores` — contém os arquivos principais, mas **não é acessível em sessões remotas (nuvem)**. Só uma sessão local do Claude Code Desktop enxerga essa pasta.
- **Google Drive** (conta l.sayrus@gmail.com), pasta **"Medicina chinesa"** — acessível pelas sessões remotas. Já localizados:
  - `Atlas de medicina chinesa - Auteroche.pdf` (pasta raiz)
  - `A Essência da Medicina Chinesa - livro 1 - Philippe Sionneau.pdf` (subpasta **Livros**; há também uma cópia compartilhada "Cópia de Essência da Medicina Chinesa 1.pdf")
  - `Combinações dos Pontos de Acupuntura - Ross.pdf` (subpasta **Livros**)
  - `75464470-Treatise-on-the-Spleen-and-Stomach.pdf` (subpasta **Livros**; provável tradução do Pi Wei Lun por Bob Flaws — confirmar)
  - Subpastas de apoio: **Pulsologia** (3 apostilas), **Fito**, **Auriculo**, **Apostilas**
- **Faltando no Drive**: materiais de **Ping Chen** e **Michael Odoul**, e o restante da pasta local `Autores`.

### Pendência de acesso

Escolher um caminho para disponibilizar os arquivos que faltam:

1. Subir a pasta `Autores` para o Google Drive (recomendado — vira fonte permanente do projeto);
2. Anexar os PDFs diretamente no chat (testar; livros de 30–60 MB podem falhar);
3. Usar sessão **local** do Claude Code Desktop apontando para a pasta do Windows.

Obs.: será necessário autorizar a leitura do conteúdo dos arquivos pelo assistente (houve uma negação de permissão de leitura na sessão anterior, aguardando o usuário decidir o momento).

## Arquitetura proposta

### 1. Base de conhecimento (coração do projeto)

Não usar apenas RAG genérico sobre os PDFs — extrair **conhecimento estruturado** (JSON/YAML), porque diagnóstico em MTC é correspondência de padrões:

- **Padrões de desarmonia** (Zang-Fu, Oito Princípios, Substâncias Vitais, Cinco Movimentos): sinais e sintomas, língua, pulso, etiologia, princípio de tratamento — com citação de autor/obra.
- **Pontos de acupuntura**: funções, indicações, combinações clássicas (base: Jeremy Ross), contraindicações (ex.: pontos proibidos na gravidez).
- **Alimentos**: natureza térmica, sabor, tropismo de meridianos, ações energéticas, indicações e restrições por padrão.
- Texto corrido dos livros como camada complementar de RAG para nuances e casos clínicos.
- Toda conclusão do assistente deve **citar a fonte** (autor/obra) — essencial para credibilidade clínica.

### 2. Fluxo de diagnóstico (espelha os Quatro Exames — Si Zhen)

1. **Anamnese guiada** — perguntas clássicas (sono, digestão, transpiração, sede, dor, emoções...), língua e pulso informados pelo terapeuta.
2. **Diferenciação de padrões** — propor padrões candidatos **com grau de confiança**, listando sinais que confirmam/contradizem cada um; se faltar dado discriminante, o assistente pergunta (ex.: "sede de água fria ou quente?").
3. **Plano terapêutico** — princípio de tratamento → seleção de pontos com justificativa → recomendações dietéticas (incluir/evitar por padrão).

### 3. Integração com o grupo de agentes

Modelar como agente único com ferramentas **ou** mini-pipeline:

`anamnese → diferenciação → plano de acupuntura → dietoterapia → revisor`

O **revisor** valida coerência com a base dos autores antes de responder.

**Pendente definir**: qual plataforma orquestra o grupo de agentes do usuário (n8n, CrewAI, LangGraph, API da Claude direto...) — isso define o formato da integração (MCP server, API, etc.).

### 4. Segurança e qualidade

- **Red flags**: sinais que exigem encaminhamento médico convencional interrompem o fluxo com alerta.
- **Público-alvo**: começar como ferramenta de apoio ao **profissional** (não chatbot para paciente final).
- **Validação**: usar casos clínicos dos próprios livros como "gabarito" de teste (golden cases).
- **LGPD**: anonimização desde o início se houver dados reais de pacientes.

## Próximos passos

1. [ ] Usuário disponibiliza os arquivos que faltam (Drive, anexo ou sessão local) e autoriza a leitura.
2. [ ] Confirmar se o "Treatise on the Spleen and Stomach" é a tradução do Bob Flaws; identificar as obras exatas de Ping Chen e Michael Odoul.
3. [ ] Usuário envia os **2 materiais adicionais** que considera importantes.
4. [ ] Definir a plataforma de orquestração do grupo de agentes.
5. [ ] Testar a extração de texto dos PDFs (verificar se precisam de OCR).
6. [ ] Montar no repositório a estrutura do assistente: esquemas de dados (padrões, pontos, alimentos), fluxo de anamnese e contrato de integração — **pode começar antes dos livros**, já foi oferecido ao usuário.
7. [ ] Extrair e estruturar o conhecimento dos livros na base.
8. [ ] Construir o fluxo de diagnóstico e o pipeline de agentes.
9. [ ] Validar com casos clínicos dos autores.

## Contexto do repositório

- Repositório: `roogues/teste1` — branch de trabalho: `claude/confident-fermat-beh5hg`.
- O repositório contém também o **AppForge** (`index.html` + `README.md`), um construtor visual de apps de projeto anterior, sem relação com este assistente.
