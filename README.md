# estuda.

Seu espaço pessoal para estudar melhor.

Plataforma web de estudos, organização e produtividade acadêmica: planejamento, foco (Pomodoro), tarefas, anotações, revisão espaçada, metas, estatísticas e gamificação discreta. Interface inspirada no Notion, com paleta pastel, cards minimalistas e muito espaço em branco.

> Esta versão é uma demonstração completa com dados fictícios. Tudo é salvo no `localStorage` do navegador; nada é enviado a servidores.

## Rodando localmente

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # gera dist/
npm run preview    # serve o build
```

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4 (tokens de cor pastel em `src/index.css`)
- Zustand (estado + persistência local)
- Motion (microinterações), Recharts (gráficos), dnd-kit (arrastar e soltar), Tiptap (editor de notas), canvas-confetti

## Estrutura

```
src/
  components/      layout (sidebar/menu mobile), ui (progress, modal, toasts…), editor de notas, formulários de tarefa
  pages/           Landing, Login, Dashboard, Matérias, Planejamento, Tarefas, Anotações, Foco, Revisão, Progresso, Conquistas, Configurações
  store/           estado global (zustand) e seletores derivados
  data/seed.ts     dados fictícios de demonstração
  lib/             tipos, utilitários (streak, níveis, revisão espaçada, frases)
public/ingles/      app "Fala Aí!" para aprender inglês (PWA offline, sem build)
atc-voice/         projeto anterior deste repositório (PWA "ATC Voice"), preservado
```

## Rotas

| Rota | Página |
| --- | --- |
| `#/` | Landing page |
| `#/entrar` | Login (demo) |
| `#/app` | Dashboard |
| `#/app/materias`, `#/app/materias/:id` | Matérias e tópicos |
| `#/app/planejamento?tab=calendario\|lista\|kanban\|semana\|metas` | Meu Plano |
| `#/app/tarefas` | Tarefas e subtarefas |
| `#/app/anotacoes` | Editor de anotações |
| `#/app/foco` | Pomodoro |
| `#/app/revisao` | Revisão espaçada |
| `#/app/progresso` | Estatísticas |
| `#/app/conquistas` | Níveis e conquistas |
| `#/app/configuracoes` | Configurações |

O roteamento usa hash (`#/…`) e `base: './'`, então o build funciona em qualquer subpasta, incluindo GitHub Pages.

## Deploy

O workflow em `.github/workflows/deploy-pages.yml` faz o build e publica `dist/` no GitHub Pages a cada push em `main`. O site fica em `https://eliale27.github.io/stunning-octo-tribble/`.

## Fala Aí! — inglês offline

App separado em `public/ingles/`, publicado em `https://eliale27.github.io/stunning-octo-tribble/ingles/`. É HTML/CSS/JS puro, sem dependências, e funciona sem internet depois de aberto uma vez (service worker). Pode ser instalado no celular pelo menu do navegador, em "Adicionar à tela inicial".

- 13 unidades (A1 a B1) com vocabulário, frases e dicas de gramática; o conteúdo fica em `public/ingles/data.js`
- Exercícios: tradução, escuta, montar frases, completar, digitar, ligar pares e fala (o microfone precisa de internet)
- Revisão espaçada com cartões, diálogos com respostas comentadas, dicionário com áudio, meta diária e sequência de dias
- Progresso salvo no `localStorage`, com exportar e importar

Para testar localmente: `python3 -m http.server -d public/ingles 8000`. Ao alterar arquivos, aumente `CACHE` em `public/ingles/sw.js` para os aparelhos receberem a atualização.
