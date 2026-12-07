/* Fala Aí! — app de inglês offline. Sem dependências: tudo salvo no localStorage. */
(() => {
  'use strict';
  const COURSE = window.COURSE;
  const DIALOGUES = window.DIALOGUES;
  const $ = (s, el = document) => el.querySelector(s);
  const app = $('#app');
  const DAY = 86400000;
  const SRS_DAYS = [0, 1, 3, 7, 14, 30, 60];

  // ---------- estado ----------
  const KEY = 'falaai-v1';
  const today = () => new Date().toISOString().slice(0, 10);
  const fresh = () => ({
    xp: 0, streak: 0, lastDay: null, goal: 30, history: {},
    units: {}, srs: {}, dialogues: {}, mistakes: {},
    settings: { rate: 0.9, accent: 'en-US', sound: true, speech: true },
  });
  let S;
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch { S = fresh(); }
  S.settings = Object.assign(fresh().settings, S.settings);
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));

  const todayXp = () => S.history[today()] || 0;
  function addXp(n) {
    const d = today();
    S.xp += n;
    S.history[d] = (S.history[d] || 0) + n;
    if (S.lastDay !== d) {
      const y = new Date(Date.now() - DAY).toISOString().slice(0, 10);
      S.streak = S.lastDay === y ? S.streak + 1 : 1;
      S.lastDay = d;
    }
    save();
  }
  function liveStreak() {
    if (!S.lastDay) return 0;
    const y = new Date(Date.now() - DAY).toISOString().slice(0, 10);
    return S.lastDay === today() || S.lastDay === y ? S.streak : 0;
  }

  // ---------- utilidades ----------
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.random() * a.length | 0];
  const first = s => s.split('|')[0];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CONTR = { "i'm": 'i am', "you're": 'you are', "he's": 'he is', "she's": 'she is', "it's": 'it is', "we're": 'we are', "they're": 'they are', "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'cannot', "won't": 'will not', "i'll": 'i will', "let's": 'let us', "what's": 'what is', "that's": 'that is', "isn't": 'is not', "aren't": 'are not' };
  function norm(s) {
    s = s.toLowerCase().replace(/[’`]/g, "'").normalize('NFD').replace(/[̀-ͯ]/g, '');
    s = s.replace(/[a-z]+'[a-z]+/g, w => CONTR[w] || w);
    return s.replace(/[^a-z0-9' ]/g, ' ').replace(/'/g, '').replace(/\s+/g, ' ').trim();
  }
  const tokens = s => s.replace(/[.,!?]/g, '').split(/\s+/).filter(Boolean);
  function similarity(a, b) {
    const A = norm(a).split(' '), B = norm(b).split(' ');
    const m = A.map(() => Array(B.length + 1).fill(0));
    let best = 0;
    for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) {
      const v = A[i] === B[j] ? (i && j ? m[i - 1][j] : 0) + 1 : Math.max(i ? m[i - 1][j + 1] : 0, m[i][j]);
      m[i][j + 1] = v; best = Math.max(best, v);
    }
    return best / Math.max(A.length, B.length);
  }

  // todas as palavras com referência à unidade
  const ALL = [];
  COURSE.forEach((u, ui) => u.words.forEach((w, wi) => ALL.push({ key: u.id + ':' + wi, unit: ui, en: w[0], pt: w[1], e: w[2], ex: w[3], exPt: w[4] })));
  const wordByKey = Object.fromEntries(ALL.map(w => [w.key, w]));

  // ---------- áudio ----------
  let voices = [];
  const hasTTS = 'speechSynthesis' in window;
  function loadVoices() { if (hasTTS) voices = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); }
  if (hasTTS) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  function voiceFor() {
    const acc = S.settings.accent.toLowerCase();
    const match = voices.filter(v => v.lang.toLowerCase().replace('_', '-') === acc);
    const local = match.filter(v => v.localService);
    return local[0] || match[0] || voices.find(v => v.localService) || voices[0];
  }
  function say(text, slow) {
    if (!hasTTS) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(first(text).replace(/\|.*/, ''));
    const v = voiceFor(); if (v) u.voice = v;
    u.lang = v ? v.lang : S.settings.accent;
    u.rate = slow ? 0.6 : S.settings.rate;
    speechSynthesis.speak(u);
  }
  let actx;
  function beep(ok) {
    if (!S.settings.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const notes = ok ? [660, 880] : [300, 220];
      notes.forEach((f, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = ok ? 'sine' : 'triangle'; o.frequency.value = f;
        const t = actx.currentTime + i * 0.11;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.2);
      });
    } catch { /* sem áudio */ }
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canSpeak = () => SR && S.settings.speech && navigator.onLine;

  // ---------- navegação ----------
  let tab = 'learn';
  let session = null; // lição em andamento
  const TABS = [['learn', '🏠', 'Aprender'], ['review', '🃏', 'Revisar'], ['talk', '💬', 'Conversar'], ['dict', '📖', 'Palavras'], ['me', '👤', 'Perfil']];

  function render() {
    if (session) return renderExercise();
    const views = { learn: viewLearn, review: viewReview, talk: viewTalk, dict: viewDict, me: viewMe };
    app.innerHTML = `
      <header class="top">
        <div class="brand">Fala Aí<span>!</span></div>
        <div class="stats">
          <span title="Sequência de dias">🔥 ${liveStreak()}</span>
          <span title="XP total">⭐ ${S.xp}</span>
          <span title="Palavras para revisar" class="${dueWords().length ? 'hot' : ''}">🃏 ${dueWords().length}</span>
        </div>
      </header>
      <main class="view">${views[tab]()}</main>
      <nav class="tabs">${TABS.map(([id, i, l]) => `<button data-tab="${id}" class="${tab === id ? 'on' : ''}"><span>${i}</span>${l}</button>`).join('')}</nav>`;
    window.scrollTo(0, 0);
  }

  app.addEventListener('click', e => {
    const t = e.target.closest('[data-act],[data-tab]');
    if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; dlg = null; render(); return; }
    const fn = ACTIONS[t.dataset.act];
    if (fn) fn(t.dataset.arg, t, e);
  });

  // ---------- Aprender ----------
  const unitState = i => S.units[COURSE[i].id] || { level: 0, best: 0 };
  const unlocked = i => i === 0 || unitState(i - 1).level >= 1;
  function viewLearn() {
    const goalPct = Math.min(100, Math.round(todayXp() / S.goal * 100));
    let lastLevel = '';
    const path = COURSE.map((u, i) => {
      const st = unitState(i), open = unlocked(i);
      const head = u.level !== lastLevel ? `<div class="lvl">Nível ${u.level}</div>` : '';
      lastLevel = u.level;
      const crowns = [1, 2, 3].map(n => `<i class="${st.level >= n ? 'on' : ''}">★</i>`).join('');
      return `${head}<button class="unit ${open ? '' : 'locked'} ${st.level >= 3 ? 'done' : ''}" data-act="${open ? 'openUnit' : 'locked'}" data-arg="${i}" style="--off:${[0, 40, 60, 40, 0, -40, -60, -40][i % 8]}px">
        <span class="bubble">${open ? u.icon : '🔒'}</span>
        <span class="uname">${u.title}</span>
        <span class="crowns">${crowns}</span>
      </button>`;
    }).join('');
    return `
      <section class="card goal">
        <div class="row"><b>Meta de hoje</b><span>${todayXp()} / ${S.goal} XP</span></div>
        <div class="bar"><div style="width:${goalPct}%"></div></div>
        ${goalPct >= 100 ? '<p class="muted">Meta cumprida! 🎉 Continue se quiser.</p>' : `<p class="muted">${dueWords().length ? `Você tem ${dueWords().length} palavras para revisar.` : 'Escolha uma unidade e comece!'}</p>`}
      </section>
      <div class="path">${path}</div>`;
  }

  function sheetUnit(i) {
    const u = COURSE[i], st = unitState(i);
    const labels = ['Começar', 'Praticar (nível 2)', 'Dominar (nível 3)', 'Praticar de novo'];
    openSheet(`
      <div class="sheet-head"><span class="big">${u.icon}</span><div><h2>${u.title}</h2><p class="muted">${u.level} · ${u.words.length} palavras · ${u.sentences.length} frases</p></div></div>
      <div class="tip">💡 ${u.tip}</div>
      <div class="chips">${u.words.map(w => `<button class="chip" data-act="say" data-arg="${esc(w[0])}">${w[2]} ${first(w[0])}</button>`).join('')}</div>
      <button class="btn primary" data-act="start" data-arg="${i}">${labels[Math.min(st.level, 3)]}</button>`);
  }

  // ---------- geração de exercícios ----------
  function distractors(correct, pool, n, field) {
    const seen = new Set([norm(first(correct[field]))]);
    const out = [];
    for (const w of shuffle(pool)) {
      const k = norm(first(w[field]));
      if (seen.has(k)) continue;
      seen.add(k); out.push(w);
      if (out.length >= n) break;
    }
    return out;
  }
  function buildLesson(ui, mode) {
    const u = COURSE[ui], st = unitState(ui);
    const words = u.words.map((w, wi) => wordByKey[u.id + ':' + wi]);
    const pool = ALL.filter(w => w.unit <= Math.max(ui, 1) + 1);
    const ex = [];
    const ttsOk = hasTTS && voices.length > 0;

    if (mode === 'review') {
      const due = shuffle(dueWords()).slice(0, 10).map(k => wordByKey[k]);
      due.forEach(w => ex.push(wordExercise(w, ALL, ttsOk, 2)));
      if (due.length >= 4) ex.splice(Math.min(4, ex.length), 0, { t: 'match', words: shuffle(due).slice(0, 5) });
      return ex;
    }

    const level = st.level;
    const ws = shuffle(words);
    if (level === 0) {
      // apresenta as palavras em grupos e já pergunta
      for (let i = 0; i < ws.length; i += 3) {
        const grp = ws.slice(i, i + 3);
        grp.forEach(w => ex.push({ t: 'intro', w }));
        grp.forEach(w => ex.push(wordExercise(w, pool, ttsOk, 0)));
      }
      ex.push({ t: 'match', words: shuffle(words).slice(0, 5) });
      shuffle(u.sentences).slice(0, 3).forEach(s => ex.push(sentenceExercise(s, u, ttsOk, 0)));
    } else {
      ws.slice(0, 6).forEach(w => ex.push(wordExercise(w, pool, ttsOk, level)));
      ex.push({ t: 'match', words: shuffle(words).slice(0, 5) });
      shuffle(u.sentences).slice(0, level >= 2 ? 5 : 4).forEach(s => ex.push(sentenceExercise(s, u, ttsOk, level)));
      // revisão das unidades anteriores
      const prev = ALL.filter(w => w.unit < ui);
      shuffle(prev).slice(0, 2).forEach(w => ex.push(wordExercise(w, pool, ttsOk, level)));
      return [ex[0], ...shuffle(ex.slice(1))];
    }
    return ex;
  }
  function wordExercise(w, pool, ttsOk, level) {
    const types = ['en_pt', 'pt_en', 'fill'];
    if (ttsOk) types.push('listen');
    if (level >= 1) types.push('type', 'type');
    if (level >= 2 && canSpeak()) types.push('speak_word');
    let t = pick(types);
    if (t === 'fill' && !blankable(w)) t = 'en_pt';
    if (t === 'type' || t === 'speak_word') return { t, w };
    const field = t === 'en_pt' ? 'pt' : 'en';
    return { t, w, opts: shuffle([w, ...distractors(w, pool, 3, field)]) };
  }
  function blankable(w) { return new RegExp('\\b' + first(w.en).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(w.ex); }
  function sentenceExercise(s, u, ttsOk, level) {
    const types = ['build_en', 'build_pt'];
    if (ttsOk) types.push('listen_build');
    if (level >= 1) types.push('type_sentence');
    if (canSpeak()) types.push('speak');
    const t = pick(types);
    const others = COURSE.flatMap(c => c.sentences).filter(x => x !== s);
    if (t === 'build_en' || t === 'listen_build') {
      const extra = shuffle(others.flatMap(o => tokens(o[0]))).filter(x => !tokens(s[0]).map(norm).includes(norm(x)));
      return { t, s, tiles: shuffle([...tokens(s[0]), ...[...new Set(extra)].slice(0, 3)]) };
    }
    if (t === 'build_pt') {
      const extra = shuffle(others.flatMap(o => tokens(o[1]))).filter(x => !tokens(s[1]).map(norm).includes(norm(x)));
      return { t, s, tiles: shuffle([...tokens(s[1]), ...[...new Set(extra)].slice(0, 3)]) };
    }
    return { t, s };
  }

  // ---------- sessão ----------
  function start(ui, mode) {
    const list = buildLesson(ui, mode);
    if (!list.length) return toast('Nada para revisar agora!');
    session = { ui, mode, list, i: 0, total: list.filter(x => x.t !== 'intro').length, correct: 0, wrong: 0, answered: false, picked: [], mistakes: [] };
    closeSheet();
    render();
  }
  const cur = () => session.list[session.i];

  const PROMPTS = {
    intro: 'Nova palavra', en_pt: 'Qual é a tradução?', pt_en: 'Como se diz em inglês?', listen: 'O que você ouviu?',
    fill: 'Complete a frase', type: 'Escreva em inglês', speak_word: 'Fale em inglês', match: 'Ligue os pares',
    build_en: 'Traduza para o inglês', build_pt: 'Traduza para o português', listen_build: 'Monte o que você ouviu',
    type_sentence: 'Escreva esta frase em inglês', speak: 'Leia em voz alta',
  };

  function renderExercise() {
    const x = cur();
    const done = session.list.slice(0, session.i).filter(y => y.t !== 'intro').length;
    const pct = Math.round(done / session.list.filter(y => y.t !== 'intro').length * 100);
    let body = '', check = true;
    const opts = (arr, label, sub) => `<div class="opts">${arr.map((o, k) => `<button class="opt" data-act="choose" data-arg="${k}"><span class="n">${k + 1}</span>${label(o)}${sub ? `<small>${sub(o)}</small>` : ''}</button>`).join('')}</div>`;

    switch (x.t) {
      case 'intro':
        body = `<div class="intro"><div class="emoji">${x.w.e}</div>
          <button class="speak-big" data-act="say" data-arg="${esc(x.w.en)}">🔊 ${esc(first(x.w.en))}</button>
          <p class="pt">${esc(x.w.pt)}</p>
          ${x.w.en.includes('|') ? `<p class="muted">Também: ${x.w.en.split('|').slice(1).join(', ')}</p>` : ''}
          <div class="example" data-act="say" data-arg="${esc(x.w.ex)}">🔊 <b>${esc(x.w.ex)}</b><br><span>${esc(x.w.exPt)}</span></div></div>`;
        check = false;
        setTimeout(() => say(x.w.en), 250);
        break;
      case 'en_pt':
        body = `<div class="q"><button class="speak" data-act="say" data-arg="${esc(x.w.en)}">🔊</button><span class="word">${esc(first(x.w.en))}</span></div>${opts(x.opts, o => esc(o.pt))}`;
        setTimeout(() => say(x.w.en), 250);
        break;
      case 'pt_en':
        body = `<div class="q"><span class="emoji-s">${x.w.e}</span><span class="word">${esc(x.w.pt)}</span></div>${opts(x.opts, o => esc(first(o.en)))}`;
        break;
      case 'listen':
        body = `<div class="q center"><button class="speak-big" data-act="say" data-arg="${esc(x.w.en)}">🔊</button><button class="speak slow" data-act="saySlow" data-arg="${esc(x.w.en)}">🐢</button></div>${opts(x.opts, o => esc(first(o.en)))}`;
        setTimeout(() => say(x.w.en), 250);
        break;
      case 'fill': {
        const re = new RegExp('\\b' + first(x.w.en).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
        body = `<div class="q col"><p class="sentence">${esc(x.w.ex).replace(re, '<span class="blank">_____</span>')}</p><p class="muted">${esc(x.w.exPt)}</p></div>${opts(x.opts, o => esc(first(o.en)))}`;
        break;
      }
      case 'type':
        body = `<div class="q"><span class="emoji-s">${x.w.e}</span><span class="word">${esc(x.w.pt)}</span></div>
          <input class="answer" id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Digite em inglês…">`;
        break;
      case 'type_sentence':
        body = `<div class="q col"><p class="sentence">${esc(x.s[1])}</p></div>
          <textarea class="answer" id="ans" rows="2" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Digite em inglês…"></textarea>`;
        break;
      case 'build_en': case 'build_pt': case 'listen_build': {
        const src = x.t === 'build_en' ? `<p class="sentence">${esc(x.s[1])}</p>` : x.t === 'build_pt' ? `<p class="sentence"><button class="speak" data-act="say" data-arg="${esc(x.s[0])}">🔊</button> ${esc(x.s[0])}</p>` : `<div class="center"><button class="speak-big" data-act="say" data-arg="${esc(x.s[0])}">🔊</button><button class="speak slow" data-act="saySlow" data-arg="${esc(x.s[0])}">🐢</button></div>`;
        body = `<div class="q col">${src}</div>
          <div class="line" id="line">${session.picked.map((k, n) => `<button class="tile" data-act="untile" data-arg="${n}">${esc(x.tiles[k])}</button>`).join('')}</div>
          <div class="bank">${x.tiles.map((w, k) => `<button class="tile ${session.picked.includes(k) ? 'used' : ''}" data-act="tile" data-arg="${k}">${esc(w)}</button>`).join('')}</div>`;
        if (x.t !== 'build_en') setTimeout(() => { if (session && cur() === x && !session.picked.length) say(x.s[0]); }, 250);
        break;
      }
      case 'match': {
        if (!x.state) {
          x.state = { left: shuffle(x.words), right: shuffle(x.words), done: new Set(), sel: null, errors: 0 };
        }
        const st = x.state;
        const col = (arr, side) => arr.map(w => `<button class="m ${st.done.has(w.key) ? 'ok' : ''} ${st.sel && st.sel.side === side && st.sel.key === w.key ? 'sel' : ''}" data-act="match" data-arg="${side}:${w.key}" ${st.done.has(w.key) ? 'disabled' : ''}>${side === 'l' ? esc(first(w.en)) : esc(w.pt)}</button>`).join('');
        body = `<div class="match"><div>${col(st.left, 'l')}</div><div>${col(st.right, 'r')}</div></div>`;
        check = false;
        break;
      }
      case 'speak': case 'speak_word': {
        const txt = x.t === 'speak' ? x.s[0] : first(x.w.en);
        body = `<div class="q col"><p class="sentence"><button class="speak" data-act="say" data-arg="${esc(txt)}">🔊</button> ${esc(txt)}</p>${x.t === 'speak' ? `<p class="muted">${esc(x.s[1])}</p>` : `<p class="muted">${x.w.e} ${esc(x.w.pt)}</p>`}</div>
          <div class="center"><button class="mic" id="mic" data-act="listen">🎤</button><p class="muted" id="heard">Toque no microfone e fale</p></div>
          <button class="link" data-act="skipSpeak">Não posso falar agora</button>`;
        check = false;
        break;
      }
    }

    app.innerHTML = `
      <div class="lesson">
        <header class="lhead"><button class="x" data-act="quit" aria-label="Sair">✕</button><div class="bar"><div style="width:${pct}%"></div></div></header>
        <main class="ex"><h2 class="prompt">${PROMPTS[x.t]}</h2>${body}</main>
        <footer class="foot" id="foot">
          ${x.t === 'intro' ? '<button class="btn primary" data-act="next">Continuar</button>' : check ? '<button class="btn primary" id="checkBtn" data-act="check" disabled>Verificar</button>' : ''}
        </footer>
      </div>`;
    const ans = $('#ans');
    if (ans) {
      ans.focus();
      ans.addEventListener('input', () => { $('#checkBtn').disabled = !ans.value.trim(); });
      ans.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (ans.value.trim()) ACTIONS.check(); } });
    }
    if (session.picked.length && $('#checkBtn')) $('#checkBtn').disabled = false;
  }

  function answerText(x) {
    switch (x.t) {
      case 'en_pt': return x.w.pt;
      case 'pt_en': case 'listen': case 'fill': case 'type': case 'speak_word': return first(x.w.en);
      case 'build_pt': return x.s[1];
      default: return x.s[0];
    }
  }
  function grade(x) {
    if (['en_pt', 'pt_en', 'listen', 'fill'].includes(x.t)) return x.opts[session.choice] === x.w;
    if (x.t === 'type') {
      const v = norm($('#ans').value);
      return x.w.en.split('|').some(a => norm(a) === v || (norm(a).length > 5 && lev(norm(a), v) <= 1));
    }
    if (x.t === 'type_sentence') {
      const v = norm($('#ans').value), a = norm(x.s[0]);
      return v === a || lev(a, v) <= Math.floor(a.length / 15);
    }
    if (x.t.startsWith('build') || x.t === 'listen_build') {
      const target = x.t === 'build_pt' ? x.s[1] : x.s[0];
      return norm(session.picked.map(k => x.tiles[k]).join(' ')) === norm(target);
    }
    return false;
  }
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }

  function feedback(ok, extra = '') {
    const x = cur();
    session.answered = true;
    beep(ok);
    if (ok) session.correct++;
    else {
      session.wrong++;
      session.list.push(Object.assign({}, x, { state: null, retry: true }));
      if (x.w) { S.mistakes[x.w.key] = (S.mistakes[x.w.key] || 0) + 1; srsMark(x.w.key, false); }
      session.mistakes.push(x);
    }
    if (ok && x.w && session.mode === 'review') srsMark(x.w.key, true);
    const praise = pick(['Muito bem!', 'Excelente!', 'Mandou bem!', 'Perfeito!', 'Isso aí!', 'Great job!', 'Awesome!']);
    const ans = answerText(x);
    const enAns = ['build_pt', 'en_pt'].includes(x.t) ? (x.w ? x.w.en : x.s[0]) : ans;
    $('#foot').className = 'foot ' + (ok ? 'good' : 'bad');
    $('#foot').innerHTML = `
      <div class="fb"><b>${ok ? '✅ ' + praise : '❌ Resposta correta:'}</b>
      ${ok ? '' : `<p>${esc(ans)}</p>`}${extra}
      ${x.w ? `<p class="muted small">${x.w.e} ${esc(first(x.w.en))} = ${esc(x.w.pt)}</p>` : ''}</div>
      <button class="btn ${ok ? 'primary' : 'danger'}" data-act="next" id="nextBtn">Continuar</button>`;
    if (!ok || x.t === 'build_en' || x.t === 'type_sentence') say(enAns);
    $('#nextBtn').focus();
    app.querySelectorAll('.opt,.tile,#ans').forEach(b => { b.disabled = true; });
  }

  // ---------- revisão espaçada ----------
  function srsAdd(key) { if (!S.srs[key]) S.srs[key] = { box: 1, due: Date.now() + DAY }; }
  function srsMark(key, ok, easy) {
    const c = S.srs[key] || { box: 0, due: 0 };
    c.box = ok ? Math.min(SRS_DAYS.length - 1, c.box + (easy ? 2 : 1)) : Math.max(0, c.box - 2);
    c.due = Date.now() + SRS_DAYS[c.box] * DAY - 3600000;
    S.srs[key] = c; save();
  }
  function dueWords() { const now = Date.now(); return Object.keys(S.srs).filter(k => wordByKey[k] && S.srs[k].due <= now); }

  function finish() {
    const { ui, mode, correct, wrong } = session;
    const acc = Math.round(correct / Math.max(1, correct + wrong) * 100);
    let xp = 10 + Math.round(session.total * 0.8) + (wrong === 0 ? 5 : 0);
    let msg = '';
    if (mode === 'review') {
      xp = 5 + correct;
    } else {
      const u = COURSE[ui];
      const st = Object.assign({ level: 0, best: 0 }, S.units[u.id]);
      const before = st.level;
      st.level = Math.min(3, st.level + 1);
      st.best = Math.max(st.best, acc);
      S.units[u.id] = st;
      u.words.forEach((_, wi) => srsAdd(u.id + ':' + wi));
      if (st.level > before) msg = st.level === 1 && COURSE[ui + 1] ? `🔓 Unidade "${COURSE[ui + 1].title}" liberada!` : `★ ${u.title}: nível ${st.level} de 3`;
    }
    const goalBefore = todayXp() >= S.goal;
    addXp(xp);
    const goalNow = !goalBefore && todayXp() >= S.goal;
    const mistakes = [...new Map(session.mistakes.map(m => [m.w ? m.w.key : m.s[0], m])).values()];
    session = null;
    app.innerHTML = `
      <div class="finish">
        <div class="trophy">${acc >= 90 ? '🏆' : acc >= 70 ? '🎉' : '💪'}</div>
        <h1>${acc >= 90 ? 'Incrível!' : acc >= 70 ? 'Lição completa!' : 'Bom treino!'}</h1>
        <div class="kpis"><div><b>+${xp}</b><span>XP</span></div><div><b>${acc}%</b><span>acertos</span></div><div><b>🔥 ${liveStreak()}</b><span>dias</span></div></div>
        ${msg ? `<p class="badge">${msg}</p>` : ''}
        ${goalNow ? '<p class="badge gold">🎯 Meta diária cumprida!</p>' : ''}
        ${mistakes.length ? `<div class="card left"><b>Para prestar atenção:</b>${mistakes.map(m => `<p class="row-say" data-act="say" data-arg="${esc(m.w ? m.w.en : m.s[0])}">🔊 ${esc(m.w ? first(m.w.en) + ' — ' + m.w.pt : m.s[0] + ' — ' + m.s[1])}</p>`).join('')}</div>` : ''}
        <button class="btn primary" data-act="home">Continuar</button>
      </div>`;
    if (acc >= 70) confetti();
  }

  function confetti() {
    const c = document.createElement('div'); c.className = 'confetti';
    const colors = ['#58cc02', '#1cb0f6', '#ffc800', '#ff4b4b', '#ce82ff'];
    c.innerHTML = Array.from({ length: 60 }, () => `<i style="left:${Math.random() * 100}%;background:${pick(colors)};animation-delay:${Math.random() * 0.6}s;animation-duration:${1.6 + Math.random()}s;transform:rotate(${Math.random() * 360}deg)"></i>`).join('');
    document.body.appendChild(c); setTimeout(() => c.remove(), 3200);
  }

  // ---------- Revisar ----------
  let flash = null;
  function viewReview() {
    const due = dueWords(), learned = Object.keys(S.srs).length;
    const boxes = [0, 0, 0, 0, 0, 0, 0];
    Object.values(S.srs).forEach(c => boxes[c.box]++);
    const weak = Object.entries(S.mistakes).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => wordByKey[k]).filter(Boolean);
    return `
      <h1>Revisar</h1>
      <p class="muted">A revisão espaçada traz cada palavra de volta pouco antes de você esquecer.</p>
      <section class="card">
        <div class="kpis"><div><b>${due.length}</b><span>para hoje</span></div><div><b>${learned}</b><span>aprendidas</span></div><div><b>${boxes[5] + boxes[6]}</b><span>dominadas</span></div></div>
        <div class="boxes">${boxes.slice(1).map((n, i) => `<div><i style="height:${learned ? 8 + n / learned * 80 : 8}px"></i><span>${n}</span></div>`).join('')}</div>
        <p class="muted small center">Força da memória →</p>
      </section>
      ${learned ? `
        <button class="btn primary" data-act="flashStart" ${due.length ? '' : 'disabled'}>🃏 Cartões (${due.length})</button>
        <button class="btn" data-act="reviewQuiz" ${due.length ? '' : 'disabled'}>🎯 Quiz de revisão</button>
        <button class="btn ghost" data-act="flashAll">Praticar todas as palavras</button>
        ${!due.length ? '<p class="muted center">Tudo revisado por hoje! Volte amanhã. ✨</p>' : ''}
        ${weak.length ? `<h3>Palavras que você mais erra</h3><div class="chips">${weak.map(w => `<button class="chip" data-act="say" data-arg="${esc(w.en)}">${w.e} ${esc(first(w.en))} · ${esc(w.pt)}</button>`).join('')}</div>` : ''}
      ` : '<div class="empty">📚<p>Complete sua primeira lição para começar a revisar.</p></div>'}`;
  }
  function renderFlash() {
    const k = flash.list[flash.i], w = wordByKey[k];
    openSheet(`
      <p class="muted center">${flash.i + 1} de ${flash.list.length}</p>
      <div class="flash ${flash.flipped ? 'flipped' : ''}" data-act="flip">
        <div class="face front"><div class="emoji">${w.e}</div><b>${esc(first(w.en))}</b><small>toque para virar</small></div>
        <div class="face back"><small>${w.e} ${esc(first(w.en))}</small><b>${esc(w.pt)}</b><p>${esc(w.ex)}</p><small>${esc(w.exPt)}</small></div>
      </div>
      <button class="btn ghost" data-act="say" data-arg="${esc(w.en)}">🔊 Ouvir</button>
      ${flash.flipped ? `<div class="grade3">
        <button class="btn danger" data-act="flashGrade" data-arg="0">Errei</button>
        <button class="btn" data-act="flashGrade" data-arg="1">Lembrei</button>
        <button class="btn primary" data-act="flashGrade" data-arg="2">Fácil</button></div>` : '<button class="btn primary" data-act="flip">Mostrar resposta</button>'}`, true);
    if (!flash.flipped) say(w.en);
  }

  // ---------- Conversar ----------
  let dlg = null;
  function viewTalk() {
    if (dlg) return viewDialogue();
    return `
      <h1>Conversar</h1>
      <p class="muted">Situações do dia a dia. Escolha a resposta certa e ouça a pronúncia.</p>
      ${DIALOGUES.map(d => `<button class="card item" data-act="dlgStart" data-arg="${d.id}">
        <span class="big">${d.icon}</span><span><b>${d.title}</b><br><small class="muted">${d.desc}</small></span>
        <span class="tag">${S.dialogues[d.id] ? '✓ ' + S.dialogues[d.id] + '%' : 'Novo'}</span></button>`).join('')}
      <section class="card">
        <b>🗣️ Treino de pronúncia livre</b>
        <p class="muted small">Digite qualquer frase em inglês para ouvir.</p>
        <div class="row"><input id="free" class="answer" placeholder="How are you doing today?"><button class="btn primary small" data-act="sayFree">🔊</button></div>
      </section>`;
  }
  function viewDialogue() {
    const d = DIALOGUES.find(x => x.id === dlg.id);
    const msgs = dlg.log.map(m => `<div class="msg ${m.me ? 'me' : 'them'}" data-act="say" data-arg="${esc(m.en)}">${m.me ? '' : '<span class="avatar">🧑</span>'}<div><p>${esc(m.en)}</p>${m.pt && dlg.showPt ? `<small>${esc(m.pt)}</small>` : ''}</div></div>`).join('');
    const turn = d.turns[dlg.step];
    let foot = '';
    if (!turn) {
      const pct = Math.round(dlg.ok / Math.max(1, dlg.ok + dlg.bad) * 100);
      foot = `<div class="card center"><b>Conversa concluída! ${pct}% de acertos</b><br><button class="btn primary" data-act="dlgEnd">Voltar</button></div>`;
    } else if (turn.you) {
      if (!dlg.opts) dlg.opts = shuffle(turn.you);
      foot = `<p class="muted small">Sua vez — escolha a melhor resposta:</p>${dlg.opts.map((o, k) => `<button class="opt ${dlg.wrong.includes(k) ? 'wrong' : ''}" data-act="dlgPick" data-arg="${k}" ${dlg.wrong.includes(k) ? 'disabled' : ''}>${esc(o.en)}</button>`).join('')}
        ${dlg.why ? `<p class="why">💡 ${esc(dlg.why)}</p>` : ''}`;
    }
    return `
      <div class="dlg-head"><button class="x" data-act="dlgEnd">←</button><b>${d.icon} ${d.title}</b>
        <label class="toggle small"><input type="checkbox" data-act="dlgPt" ${dlg.showPt ? 'checked' : ''}> PT</label></div>
      <div class="chat">${msgs}</div>
      <div class="dlg-foot">${foot}</div>`;
  }
  function dlgAdvance() {
    const d = DIALOGUES.find(x => x.id === dlg.id);
    while (d.turns[dlg.step] && d.turns[dlg.step].them) {
      const t = d.turns[dlg.step];
      dlg.log.push({ en: t.them, pt: t.pt });
      say(t.them);
      dlg.step++;
    }
    render();
    const c = $('.chat'); if (c) c.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  // ---------- Palavras ----------
  let query = '';
  function viewDict() {
    const q = norm(query);
    const list = ALL.filter(w => !q || norm(w.en).includes(q) || norm(w.pt).includes(q));
    const by = {};
    list.forEach(w => (by[w.unit] = by[w.unit] || []).push(w));
    return `
      <h1>Palavras</h1>
      <input id="q" class="answer search" placeholder="🔍 Buscar em inglês ou português" value="${esc(query)}">
      <div id="dictList">${Object.entries(by).map(([ui, ws]) => `
        <h3>${COURSE[ui].icon} ${COURSE[ui].title} ${unlocked(+ui) ? '' : '<small class="muted">🔒</small>'}</h3>
        ${ws.map(w => `<div class="word-row" data-act="say" data-arg="${esc(w.en)}">
          <span class="e">${w.e}</span><span><b>${esc(w.en.split('|').join(' / '))}</b><br><small class="muted">${esc(w.pt)}</small></span>
          <span class="lv">${S.srs[w.key] ? '●'.repeat(Math.max(1, Math.ceil(S.srs[w.key].box / 2))) : ''}</span>🔊</div>`).join('')}`).join('') || '<p class="muted center">Nada encontrado.</p>'}</div>`;
  }
  app.addEventListener('input', e => {
    if (e.target.id === 'q') {
      query = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos);
    }
  });

  // ---------- Perfil ----------
  function viewMe() {
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * DAY); const k = d.toISOString().slice(0, 10); return { k, xp: S.history[k] || 0, l: 'DSTQQSS'[d.getDay()] }; });
    const max = Math.max(S.goal, ...days.map(d => d.xp));
    const unitsDone = COURSE.filter((_, i) => unitState(i).level >= 1).length;
    const st = S.settings;
    return `
      <h1>Perfil</h1>
      <section class="card">
        <div class="kpis"><div><b>🔥 ${liveStreak()}</b><span>dias seguidos</span></div><div><b>⭐ ${S.xp}</b><span>XP total</span></div><div><b>${unitsDone}/${COURSE.length}</b><span>unidades</span></div></div>
        <div class="week">${days.map(d => `<div><i style="height:${6 + d.xp / max * 90}px" class="${d.xp >= S.goal ? 'hit' : ''}"></i><span>${d.l}</span></div>`).join('')}</div>
        <p class="muted small center">XP dos últimos 7 dias</p>
      </section>
      <section class="card settings">
        <h3>Ajustes</h3>
        <label>Meta diária
          <select data-set="goal">${[10, 20, 30, 50, 80].map(n => `<option value="${n}" ${S.goal === n ? 'selected' : ''}>${n} XP ${({ 10: '· leve', 30: '· normal', 50: '· sério', 80: '· intenso' })[n] || ''}</option>`).join('')}</select></label>
        <label>Sotaque
          <select data-set="accent"><option value="en-US" ${st.accent === 'en-US' ? 'selected' : ''}>🇺🇸 Americano</option><option value="en-GB" ${st.accent === 'en-GB' ? 'selected' : ''}>🇬🇧 Britânico</option></select></label>
        <label>Velocidade da fala
          <select data-set="rate">${[[0.7, 'Lenta'], [0.9, 'Normal'], [1.05, 'Rápida']].map(([v, l]) => `<option value="${v}" ${st.rate === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="toggle"><input type="checkbox" data-set="sound" ${st.sound ? 'checked' : ''}> Efeitos sonoros</label>
        <label class="toggle"><input type="checkbox" data-set="speech" ${st.speech ? 'checked' : ''}> Exercícios de fala (microfone)</label>
        <button class="btn ghost small" data-act="say" data-arg="Hello! This is how I sound.">🔊 Testar voz</button>
        ${!hasTTS ? '<p class="warn">Seu navegador não tem voz sintetizada; os exercícios de áudio ficam ocultos.</p>' : !voices.length ? '<p class="warn">Nenhuma voz em inglês encontrada. No Android, instale o pacote de voz inglês em Configurações → Idioma → Conversão de texto em voz.</p>' : ''}
        ${SR ? '<p class="muted small">🎤 Os exercícios de fala usam o reconhecimento de voz do navegador e só aparecem quando há internet.</p>' : ''}
      </section>
      <section class="card">
        <h3>Funciona offline</h3>
        <p class="muted small" id="offline">${'serviceWorker' in navigator ? 'Depois de abrir uma vez, o app funciona sem internet. Para instalar: no menu do navegador, toque em “Adicionar à tela inicial”.' : 'Seu navegador não suporta modo offline.'}</p>
        ${installEvt ? '<button class="btn primary" data-act="install">📲 Instalar app</button>' : ''}
      </section>
      <section class="card">
        <h3>Dados</h3>
        <div class="row wrap"><button class="btn ghost small" data-act="export">⬇️ Exportar progresso</button><button class="btn ghost small" data-act="import">⬆️ Importar</button><button class="btn danger small" data-act="reset">Apagar tudo</button></div>
      </section>`;
  }
  app.addEventListener('change', e => {
    const k = e.target.dataset.set;
    if (k) {
      const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (k === 'goal') S.goal = +v;
      else S.settings[k] = k === 'rate' ? +v : v;
      save();
      if (k === 'accent') say('Hello! This is how I sound.');
    }
    if (e.target.dataset.act === 'dlgPt') { dlg.showPt = e.target.checked; render(); }
  });

  // ---------- sheet / toast ----------
  function openSheet(html, keep) {
    let sh = $('#sheet');
    if (!sh) {
      sh = document.createElement('div'); sh.id = 'sheet';
      sh.addEventListener('click', e => { if (e.target === sh) { closeSheet(); flash = null; render(); } });
      document.body.appendChild(sh);
      sh.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (t && ACTIONS[t.dataset.act]) ACTIONS[t.dataset.act](t.dataset.arg, t, e); });
    }
    sh.innerHTML = `<div class="sheet">${keep ? '' : ''}<button class="x close" data-act="closeSheet">✕</button>${html}</div>`;
    sh.className = 'open';
  }
  function closeSheet() { const sh = $('#sheet'); if (sh) sh.remove(); }
  function toast(m) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = m;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2400);
  }

  // ---------- ações ----------
  let rec = null;
  const ACTIONS = {
    openUnit: i => sheetUnit(+i),
    locked: () => toast('Complete a unidade anterior para liberar 🔒'),
    say: a => say(a),
    saySlow: a => say(a, true),
    sayFree: () => { const v = $('#free').value.trim(); if (v) say(v); },
    start: i => start(+i, 'learn'),
    reviewQuiz: () => start(0, 'review'),
    closeSheet: () => { closeSheet(); flash = null; render(); },
    home: () => { tab = 'learn'; render(); },
    quit: () => { if (confirm('Sair da lição? O progresso desta lição será perdido.')) { window.speechSynthesis?.cancel(); session = null; render(); } },
    choose: k => {
      if (session.answered) return;
      session.choice = +k;
      app.querySelectorAll('.opt').forEach((b, n) => b.classList.toggle('sel', n === +k));
      $('#checkBtn').disabled = false;
      const x = cur();
      if (x.t === 'pt_en' || x.t === 'fill') say(x.opts[k].en);
    },
    tile: k => {
      if (session.answered) return;
      k = +k; if (session.picked.includes(k)) return;
      session.picked.push(k);
      const x = cur(); if (x.t !== 'build_pt') say(x.tiles[k]);
      renderExercise();
    },
    untile: n => { if (session.answered) return; session.picked.splice(+n, 1); renderExercise(); },
    check: () => {
      if (session.answered) return;
      const x = cur();
      if (['en_pt', 'pt_en', 'listen', 'fill'].includes(x.t)) {
        const ok = grade(x);
        app.querySelectorAll('.opt').forEach((b, n) => { if (x.opts[n] === x.w) b.classList.add('right'); else if (n === session.choice && !ok) b.classList.add('wrong'); });
        return feedback(ok);
      }
      const ok = grade(x);
      let extra = '';
      if (ok && x.t === 'type') { const v = norm($('#ans').value); if (!x.w.en.split('|').some(a => norm(a) === v)) extra = `<p>Quase! A grafia certa é <b>${esc(first(x.w.en))}</b>.</p>`; }
      if (ok && x.t === 'type_sentence' && norm($('#ans').value) !== norm(x.s[0])) extra = `<p>Pequeno erro de digitação: <b>${esc(x.s[0])}</b></p>`;
      feedback(ok, extra);
    },
    next: () => {
      window.speechSynthesis?.cancel();
      session.i++; session.answered = false; session.picked = []; session.choice = null;
      if (session.i >= session.list.length) return finish();
      renderExercise();
    },
    match: arg => {
      const x = cur(), st = x.state;
      const [side, key] = arg.split(':').length === 3 ? [arg[0], arg.slice(2)] : arg.split(':');
      if (side === 'l') say(wordByKey[key].en);
      if (!st.sel || st.sel.side === side) { st.sel = { side, key }; return renderExercise(); }
      if (st.sel.key === key) {
        st.done.add(key); beep(true); st.sel = null;
        if (st.done.size === x.words.length) {
          session.correct += st.errors ? 0 : 1; if (st.errors) session.wrong++;
          setTimeout(() => { if (session && cur() === x) ACTIONS.next(); }, 500);
        }
        return renderExercise();
      }
      st.errors++; beep(false); st.sel = null;
      renderExercise();
      app.querySelectorAll('.m:not(.ok)').forEach(b => { b.classList.add('shake'); });
    },
    listen: () => {
      const x = cur();
      if (!SR) return;
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = S.settings.accent; rec.interimResults = true; rec.maxAlternatives = 3;
      const target = x.t === 'speak' ? x.s[0] : first(x.w.en);
      $('#mic').classList.add('on'); $('#heard').textContent = 'Ouvindo…';
      let finalTxt = '';
      rec.onresult = e => {
        const r = e.results[e.results.length - 1];
        finalTxt = [...r].map(a => a.transcript).sort((a, b) => similarity(b, target) - similarity(a, target))[0];
        $('#heard').textContent = '“' + finalTxt + '”';
      };
      rec.onerror = ev => { $('#heard').textContent = ev.error === 'not-allowed' ? 'Permita o microfone para usar este exercício.' : 'Não consegui ouvir. Tente de novo.'; };
      rec.onend = () => {
        rec = null; const mic = $('#mic'); if (mic) mic.classList.remove('on');
        if (!finalTxt || session.answered) return;
        const sim = similarity(finalTxt, target);
        if (sim >= 0.75) feedback(true, `<p>Você disse: “${esc(finalTxt)}”</p>`);
        else $('#heard').innerHTML = `Ouvi “${esc(finalTxt)}”. Tente de novo! <br><small>${Math.round(sim * 100)}% parecido</small>`;
      };
      rec.start();
    },
    skipSpeak: () => { if (rec) rec.stop(); session.total--; ACTIONS.next(); },
    // flashcards
    flashStart: () => { flash = { list: shuffle(dueWords()), i: 0, flipped: false, ok: 0 }; renderFlash(); },
    flashAll: () => { flash = { list: shuffle(Object.keys(S.srs)).slice(0, 20), i: 0, flipped: false, ok: 0, practice: true }; renderFlash(); },
    flip: () => { if (!flash.flipped) { flash.flipped = true; renderFlash(); } },
    flashGrade: g => {
      g = +g;
      const k = flash.list[flash.i];
      if (!flash.practice) srsMark(k, g > 0, g === 2);
      if (g === 0) { flash.list.push(k); S.mistakes[k] = (S.mistakes[k] || 0) + 1; } else flash.ok++;
      flash.i++; flash.flipped = false;
      if (flash.i >= flash.list.length) {
        const n = flash.ok; flash = null; closeSheet(); addXp(Math.max(3, Math.round(n / 2)));
        toast(`Revisão concluída! +${Math.max(3, Math.round(n / 2))} XP`); confetti(); render();
      } else renderFlash();
    },
    // diálogos
    dlgStart: id => { dlg = { id, step: 0, log: [], ok: 0, bad: 0, wrong: [], showPt: true, opts: null }; dlgAdvance(); },
    dlgPick: k => {
      const o = dlg.opts[+k];
      if (o.ok) {
        beep(true); dlg.ok++; dlg.log.push({ en: o.en, me: true }); say(o.en);
        dlg.step++; dlg.opts = null; dlg.wrong = []; dlg.why = null;
        setTimeout(dlgAdvance, 1400 + o.en.length * 30);
        render();
      } else { beep(false); dlg.bad++; dlg.wrong.push(+k); dlg.why = o.why; render(); }
    },
    dlgEnd: () => {
      if (dlg && !DIALOGUES.find(x => x.id === dlg.id).turns[dlg.step]) {
        const pct = Math.round(dlg.ok / Math.max(1, dlg.ok + dlg.bad) * 100);
        S.dialogues[dlg.id] = Math.max(S.dialogues[dlg.id] || 0, pct);
        addXp(10);
      }
      window.speechSynthesis?.cancel(); dlg = null; render();
    },
    dlgPt: () => {},
    // dados
    install: async () => { if (installEvt) { installEvt.prompt(); installEvt = null; render(); } },
    export: () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' }));
      a.download = `falaai-progresso-${today()}.json`; a.click();
    },
    import: () => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
      i.onchange = async () => {
        try { const d = JSON.parse(await i.files[0].text()); if (typeof d.xp !== 'number') throw 0; S = Object.assign(fresh(), d); save(); toast('Progresso importado!'); render(); }
        catch { toast('Arquivo inválido.'); }
      };
      i.click();
    },
    reset: () => { if (confirm('Apagar todo o progresso? Isso não pode ser desfeito.')) { S = fresh(); save(); render(); } },
  };

  // teclado: 1-4 para opções, Enter para verificar/continuar
  document.addEventListener('keydown', e => {
    if (!session || e.target.matches('input,textarea')) return;
    const x = cur();
    if (/^[1-4]$/.test(e.key) && x.opts && !session.answered) ACTIONS.choose(+e.key - 1);
    if (e.key === 'Enter') {
      const b = $('#nextBtn') || ($('#foot [data-act="next"]')) || ($('#checkBtn:not([disabled])'));
      if (b) { e.preventDefault(); b.click(); }
    }
  });

  // ---------- PWA ----------
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab === 'me' && !session) render(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.addEventListener('online', () => document.body.classList.remove('offline'));
  window.addEventListener('offline', () => document.body.classList.add('offline'));
  if (!navigator.onLine) document.body.classList.add('offline');

  // usado pelos testes automatizados
  window.__falaai = { exercise: () => session && cur(), state: () => S };

  render();
})();
