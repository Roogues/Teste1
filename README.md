# Aplicativos deste repositório

| Aplicativo | Onde | O que é |
|---|---|---|
| ⚒️ **AppForge** | [`index.html`](index.html) | Construtor visual de aplicativos |
| 🎮 **SuperNova** | [`snes/index.html`](snes/index.html) | Emulador de Super Nintendo com melhoria de imagem ([documentação](snes/README.md)) |

---

# ⚒️ AppForge — Construtor de Aplicativos

Um aplicativo para criar aplicativos: monte apps visualmente, sem escrever código, e exporte o resultado como um arquivo HTML independente.

## Como usar

Abra o arquivo `index.html` em qualquer navegador moderno. Não precisa de instalação, servidor ou dependências.

## Funcionalidades

- **Paleta de componentes** — título, parágrafo, botão, campo de texto, imagem, lista, cartão e divisor. Clique ou arraste para o canvas.
- **Canvas em formato de celular** — visualize o app em tempo real enquanto monta.
- **Inspetor de propriedades** — selecione um componente para editar texto, cores, tamanhos, ações de botão (mostrar mensagem ou abrir link) e mais.
- **Reordenar e excluir** — use os botões ▲ ▼ ✕ que aparecem no componente selecionado.
- **Personalização do app** — defina o nome e a cor principal na barra superior.
- **Testar** — abre o app gerado em uma nova aba.
- **Exportar** — gera o código HTML completo do app criado, com opção de copiar ou baixar o arquivo.
- **Salvar / Carregar** — o projeto fica salvo no navegador (localStorage).

## Estrutura

| Arquivo | Descrição |
|---|---|
| `index.html` | O construtor completo (HTML + CSS + JavaScript em um único arquivo) |

Os apps exportados também são arquivos únicos de HTML, prontos para compartilhar ou hospedar em qualquer lugar.
