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
public/ingles/      app "Inglês de Série": inglês por episódio de série (PWA offline, sem build)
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

## Inglês de Série — inglês com séries, offline

App separado em `public/ingles/`, publicado em `https://eliale27.github.io/stunning-octo-tribble/ingles/`. É feito em HTML, CSS e JS puros, sem dependências, para quem já tem a base do inglês. Depois de aberto uma vez, funciona sem internet (service worker) e pode ser instalado no celular em "Adicionar à tela inicial".

- Uma aula por episódio de Friends: temporadas 1 a 7 completas, com 170 episódios e 1360 expressões (phrasal verbs, gírias, expressões idiomáticas e vocabulário). Cada aula tem resumo, contexto cultural e frases de exemplo.
- Prática com significado, completar frases, digitar a expressão, montar frases, ditado e pronúncia (o microfone precisa de internet).
- Revisão espaçada com exercícios e cartões, glossário com filtro por tipo, meta diária e sequência de dias.
- Progresso salvo no `localStorage`, com exportar e importar.
- O conteúdo fica em `public/ingles/data.js`. Para adicionar uma temporada, inclua um novo objeto em `SEASONS`.

É um material de estudo não oficial: resumos e frases de exemplo são originais e não reproduzem o roteiro.

Para testar localmente: `python3 -m http.server -d public/ingles 8000`. Ao alterar arquivos, aumente `CACHE` em `public/ingles/sw.js` para os aparelhos receberem a atualização.
