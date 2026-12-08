/* Inglês de Série — aulas por episódio, offline. Sem dependências; progresso no localStorage. */
(() => {
  'use strict';
  const SEASONS = window.SEASONS, KINDS = window.KINDS;
  const $ = (s, el = document) => el.querySelector(s);
  const app = $('#app');
  const DAY = 86400000;
  const SRS_DAYS = [0, 1, 3, 7, 14, 30, 60];

  // ---------- estado ----------
  const KEY = 'serie-ingles-v1';
  const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const today = () => dayKey();
  const fresh = () => ({
    xp: 0, streak: 0, lastDay: null, goal: 40, history: {},
    eps: {}, srs: {}, mistakes: {},
    settings: { rate: 0.95, accent: 'en-US', sound: true, speech: true },
  });
  let S;
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = fresh(); }
  S.settings = Object.assign(fresh().settings, S.settings);
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));

  const todayXp = () => S.history[today()] || 0;
  function addXp(n) {
    const d = today();
    S.xp += n; S.history[d] = (S.history[d] || 0) + n;
    if (S.lastDay !== d) { S.streak = S.lastDay === dayKey(Date.now() - DAY) ? S.streak + 1 : 1; S.lastDay = d; }
    save();
  }
  const liveStreak = () => (S.lastDay === today() || S.lastDay === dayKey(Date.now() - DAY)) ? S.streak : 0;

  // ---------- dados ----------
  const EPS = [], ITEMS = [];
  SEASONS.forEach(s => s.episodes.forEach((e, i) => {
    const ep = Object.assign({}, e, { key: `s${s.n}e${i + 1}`, season: s.n, num: i + 1, code: `S${String(s.n).padStart(2, '0')}E${String(i + 1).padStart(2, '0')}` });
    ep.items = e.items.map((it, k) => ({ key: ep.key + ':' + k, en: it[0], pt: it[1], kind: it[2], ex: it[3], exPt: it[4], form: it[5] || it[0], ep }));
    ITEMS.push(...ep.items); EPS.push(ep);
  }));
  const itemByKey = Object.fromEntries(ITEMS.map(i => [i.key, i]));
  const epByKey = Object.fromEntries(EPS.map(e => [e.key, e]));
  const epState = ep => S.eps[ep.key] || {};

  // ---------- utilidades ----------
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.random() * a.length | 0];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const CONTR = { "i'm": 'i am', "you're": 'you are', "he's": 'he is', "she's": 'she is', "it's": 'it is', "we're": 'we are', "they're": 'they are', "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'cannot', "won't": 'will not', "i'll": 'i will', "he'll": 'he will', "she'll": 'she will', "they'll": 'they will', "let's": 'let us', "what's": 'what is', "that's": 'that is', "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "hasn't": 'has not', "haven't": 'have not', "i've": 'i have', "you'll": 'you will', "we'll": 'we will' };
  function norm(s) {
    s = s.toLowerCase().replace(/[’`]/g, "'").normalize('NFD').replace(/[̀-ͯ]/g, '');
    s = s.replace(/[a-z]+'[a-z]+/g, w => CONTR[w] || w);
    return s.replace(/[^a-z0-9' ]/g, ' ').replace(/'/g, '').replace(/\s+/g, ' ').trim();
  }
  const tokens = s => s.replace(/[.,!?]/g, '').split(/\s+/).filter(Boolean);
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function similarity(a, b) {
    const A = norm(a).split(' '), B = norm(b).split(' ');
    const m = Array.from({ length: A.length + 1 }, () => Array(B.length + 1).fill(0));
    for (let i = 1; i <= A.length; i++) for (let j = 1; j <= B.length; j++)
      m[i][j] = A[i - 1] === B[j - 1] ? m[i - 1][j - 1] + 1 : Math.max(m[i - 1][j], m[i][j - 1]);
    return m[A.length][B.length] / Math.max(A.length, B.length);
  }
  const formRe = it => new RegExp(reEsc(it.form), 'i');
  const highlight = it => esc(it.ex).replace(new RegExp(reEsc(esc(it.form)), 'i'), m => `<mark>${m}</mark>`);
  const blanked = it => esc(it.ex).replace(new RegExp(reEsc(esc(it.form)), 'i'), '<span class="blank">______</span>');

  const ICON = {
    eps: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    review: '<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',
    gloss: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    audio: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
    slow: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 10.5a2 2 0 0 1 0 3"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    flame: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 3s1-3 1-7z"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  };
  const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

  // ---------- áudio ----------
  let voices = [];
  const hasTTS = 'speechSynthesis' in window;
  const loadVoices = () => { if (hasTTS) voices = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); };
  if (hasTTS) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  function voiceFor() {
    const acc = S.settings.accent.toLowerCase();
    const match = voices.filter(v => v.lang.toLowerCase().replace('_', '-') === acc);
    return match.find(v => v.localService) || match[0] || voices.find(v => v.localService) || voices[0];
  }
  function say(text, slow) {
    if (!hasTTS) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = voiceFor(); if (v) u.voice = v;
    u.lang = v ? v.lang : S.settings.accent;
    u.rate = slow ? 0.65 : S.settings.rate;
    speechSynthesis.speak(u);
  }
  const hush = () => { if (hasTTS) speechSynthesis.cancel(); };
  let actx;
  function beep(ok) {
    if (!S.settings.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(ok ? 740 : 220, t);
      if (ok) o.frequency.setValueAtTime(988, t + 0.08);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.25);
    } catch { /* sem áudio */ }
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canSpeak = () => SR && S.settings.speech && navigator.onLine;
  const ttsOk = () => hasTTS && voices.length > 0;

  // ---------- navegação ----------
  let tab = 'eps', openEp = null, session = null, flash = null, query = '', kindFilter = '';
  const TABS = [['eps', 'Episódios'], ['review', 'Revisão'], ['gloss', 'Glossário'], ['me', 'Perfil']];

  function render() {
    if (session) return renderExercise();
    if (tab === 'eps' && openEp) return renderEpisode();
    const views = { eps: viewEpisodes, review: viewReview, gloss: viewGloss, me: viewMe };
    const due = dueItems().length;
    app.innerHTML = `
      <header class="top">
        <div class="brand">Inglês <em>de Série</em></div>
        <div class="stats">
          <span title="Dias seguidos">${ic('flame')} ${liveStreak()}</span>
          <span title="Para revisar" class="${due ? 'hot' : ''}">${ic('review')} ${due}</span>
        </div>
      </header>
      <main class="view">${views[tab]()}</main>
      <nav class="tabs">${TABS.map(([id, l]) => `<button data-tab="${id}" class="${tab === id ? 'on' : ''}">${ic(id)}<span>${l}</span></button>`).join('')}</nav>`;
    window.scrollTo(0, 0);
  }
  function onClick(e) {
    const t = e.target.closest('[data-act],[data-tab]');
    if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; openEp = null; render(); return; }
    const fn = ACTIONS[t.dataset.act];
    if (fn) fn(t.dataset.arg, t, e);
  }
  app.addEventListener('click', onClick);

  // ---------- Episódios ----------
  function nextEp() { return EPS.find(e => !epState(e).done) || EPS[EPS.length - 1]; }
  function viewEpisodes() {
    const nx = nextEp(), started = EPS.some(e => epState(e).done);
    const goalPct = Math.min(100, Math.round(todayXp() / S.goal * 100));
    return `
      <section class="hero" data-act="open" data-arg="${nx.key}">
        <p class="eyebrow">${started ? 'Continue de onde parou' : 'Comece por aqui'}</p>
        <p class="code">${nx.code}</p>
        <h2>${esc(nx.title)}</h2>
        <p class="muted">${nx.items.length} expressões · ${esc(nx.items.slice(0, 3).map(i => i.en).join(', '))}…</p>
        <span class="btn primary">Abrir aula</span>
      </section>
      <section class="goal">
        <div class="row"><span>Meta de hoje</span><span class="muted">${todayXp()} / ${S.goal} XP</span></div>
        <div class="bar"><div style="width:${goalPct}%"></div></div>
      </section>
      ${SEASONS.map(s => {
        const eps = EPS.filter(e => e.season === s.n), done = eps.filter(e => epState(e).done).length;
        return `<section class="season">
          <div class="row"><h3>Temporada ${s.n}</h3><span class="muted small">${done} de ${eps.length} aulas</span></div>
          <div class="bar thin"><div style="width:${done / eps.length * 100}%"></div></div>
          <ol class="eplist">${eps.map(e => {
            const st = epState(e);
            return `<li><button class="ep ${st.done ? 'done' : ''}" data-act="open" data-arg="${e.key}">
              <span class="num">${String(e.num).padStart(2, '0')}</span>
              <span class="info"><b>${esc(e.title.replace(/^The One /, '… '))}</b>
              <small>${e.items.length} expressões${st.watched ? ' · assistido' : ''}</small></span>
              <span class="score">${st.done ? `${ic('check')}<small>${st.best}%</small>` : ''}</span>
            </button></li>`;
          }).join('')}</ol></section>`;
      }).join('')}
      <p class="disclaimer">Mais temporadas em breve. Material de estudo não oficial, sem vínculo com a série ou seus produtores. Resumos e frases de exemplo são originais.</p>`;
  }

  function renderEpisode() {
    const e = epByKey[openEp], st = epState(e);
    const idx = EPS.indexOf(e);
    app.innerHTML = `
      <div class="page">
        <header class="bar-top"><button class="icon-btn" data-act="closeEp" aria-label="Voltar">${ic('back')}</button><span class="muted small">Temporada ${e.season}</span></header>
        <main class="view">
          <p class="code">${e.code}</p>
          <h1 class="title">${esc(e.title)}</h1>
          <p class="lead">${esc(e.sum)}</p>
          <label class="watched"><input type="checkbox" data-act="watched" ${st.watched ? 'checked' : ''}> Já assisti a este episódio</label>
          <aside class="culture"><b>Contexto cultural</b><p>${esc(e.culture)}</p></aside>
          <h3>Expressões do episódio</h3>
          <div class="items">${e.items.map(it => `
            <article class="item">
              <div class="item-head"><button class="icon-btn audio" data-act="say" data-arg="${esc(it.en)}" aria-label="Ouvir">${ic('audio')}</button>
                <div><b>${esc(it.en)}</b> <span class="kind k-${it.kind}">${KINDS[it.kind]}</span><p class="pt">${esc(it.pt)}</p></div></div>
              <p class="ex" data-act="say" data-arg="${esc(it.ex)}">${highlight(it)}</p>
              <p class="ex-pt">${esc(it.exPt)}</p>
            </article>`).join('')}</div>
          <p class="muted small">Dica: assista com legenda em inglês e tente perceber essas expressões nas falas.</p>
          <div class="ep-nav">
            ${idx > 0 ? `<button class="btn ghost small" data-act="open" data-arg="${EPS[idx - 1].key}">← ${EPS[idx - 1].code}</button>` : '<span></span>'}
            ${idx < EPS.length - 1 ? `<button class="btn ghost small" data-act="open" data-arg="${EPS[idx + 1].key}">${EPS[idx + 1].code} →</button>` : ''}
          </div>
        </main>
        <footer class="sticky"><button class="btn primary" data-act="practice" data-arg="${e.key}">${st.done ? 'Praticar de novo' : 'Praticar'} · ${e.items.length * 2} exercícios</button></footer>
      </div>`;
    window.scrollTo(0, 0);
  }

  // ---------- geração de exercícios ----------
  const RECOG = ['meaning', 'reverse', 'fill_choice'];
  function production() {
    const t = ['fill_type', 'fill_type', 'build'];
    if (ttsOk()) t.push('dictation', 'dictation');
    if (canSpeak()) t.push('speak');
    return t;
  }
  function makeEx(it, t) {
    const pool = ITEMS.filter(o => o !== it);
    const others = field => {
      const seen = new Set([norm(it[field])]), out = [];
      for (const o of shuffle(pool.filter(o => o.ep === it.ep)).concat(shuffle(pool))) {
        const k = norm(o[field]); if (seen.has(k)) continue; seen.add(k); out.push(o);
        if (out.length === 3) break;
      }
      return out;
    };
    if (t === 'meaning') return { t, it, opts: shuffle([it, ...others('pt')]) };
    if (t === 'reverse') return { t, it, opts: shuffle([it, ...others('en')]) };
    if (t === 'fill_choice') return { t, it, opts: shuffle([it, ...others('form')]) };
    if (t === 'build') {
      const own = tokens(it.ex).map(norm);
      const extra = [...new Set(shuffle(pool).flatMap(o => tokens(o.ex)).filter(w => !own.includes(norm(w))))].slice(0, 4);
      return { t, it, tiles: shuffle([...tokens(it.ex), ...extra]) };
    }
    return { t, it };
  }
  function buildPractice(items) {
    const a = shuffle(items).map(it => makeEx(it, pick(RECOG)));
    const prod = production();
    const b = shuffle(items).map(it => makeEx(it, pick(prod)));
    return [...a, ...b];
  }
  function buildReview(items) {
    return shuffle(items).map(it => makeEx(it, pick([...RECOG, 'fill_type', ...(ttsOk() ? ['dictation'] : [])])));
  }

  // ---------- sessão ----------
  function start(list, meta) {
    if (!list.length) return toast('Nada para praticar agora.');
    session = Object.assign({ list, i: 0, total: list.length, correct: 0, wrong: 0, answered: false, picked: [], choice: null, missed: new Set() }, meta);
    render();
  }
  const cur = () => session.list[session.i];
  const PROMPTS = {
    meaning: 'O que significa?', reverse: 'Qual expressão corresponde?', fill_choice: 'Complete a frase',
    fill_type: 'Escreva a expressão que falta', build: 'Monte a frase em inglês', dictation: 'Escreva o que você ouviu', speak: 'Leia em voz alta',
  };

  function renderExercise() {
    const x = cur(), it = x.it;
    const pct = Math.round(session.i / session.list.length * 100);
    const opts = (label) => `<div class="opts">${x.opts.map((o, k) => `<button class="opt" data-act="choose" data-arg="${k}"><span class="n">${k + 1}</span><span>${label(o)}</span></button>`).join('')}</div>`;
    const kind = `<span class="kind k-${it.kind}">${KINDS[it.kind]}</span>`;
    let body = '', check = true;
    switch (x.t) {
      case 'meaning':
        body = `<div class="q"><button class="icon-btn audio" data-act="say" data-arg="${esc(it.en)}">${ic('audio')}</button><div><span class="big">${esc(it.en)}</span><br>${kind}</div></div>${opts(o => esc(o.pt))}`;
        setTimeout(() => { if (session && cur() === x) say(it.en); }, 250);
        break;
      case 'reverse':
        body = `<div class="q"><div><span class="big">${esc(it.pt)}</span><br>${kind}</div></div>${opts(o => esc(o.en))}`;
        break;
      case 'fill_choice':
        body = `<div class="q col"><p class="sentence">${blanked(it)}</p><p class="muted">${esc(it.exPt)}</p></div>${opts(o => esc(o.form))}`;
        break;
      case 'fill_type':
        body = `<div class="q col"><p class="sentence">${blanked(it)}</p><p class="muted">${esc(it.exPt)}</p><p class="hint">${kind} ${esc(it.pt)}</p></div>
          <input class="answer" id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Digite a expressão">`;
        break;
      case 'dictation':
        body = `<div class="q listen"><button class="play" data-act="say" data-arg="${esc(it.ex)}">${ic('audio')}</button><button class="icon-btn" data-act="saySlow" data-arg="${esc(it.ex)}" title="Mais devagar">${ic('slow')}<small>lento</small></button></div>
          <textarea class="answer" id="ans" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Digite a frase em inglês"></textarea>`;
        setTimeout(() => { if (session && cur() === x) say(it.ex); }, 300);
        break;
      case 'build':
        body = `<div class="q col"><p class="sentence">${esc(it.exPt)}</p></div>
          <div class="line">${session.picked.map((k, n) => `<button class="tile" data-act="untile" data-arg="${n}">${esc(x.tiles[k])}</button>`).join('')}</div>
          <div class="bank">${x.tiles.map((w, k) => `<button class="tile ${session.picked.includes(k) ? 'used' : ''}" data-act="tile" data-arg="${k}">${esc(w)}</button>`).join('')}</div>`;
        break;
      case 'speak':
        body = `<div class="q col"><p class="sentence"><button class="icon-btn audio inline" data-act="say" data-arg="${esc(it.ex)}">${ic('audio')}</button> ${highlight(it)}</p><p class="muted">${esc(it.exPt)}</p></div>
          <div class="center"><button class="mic" id="mic" data-act="listen">${ic('mic')}</button><p class="muted" id="heard">Toque e leia a frase</p></div>
          <button class="link" data-act="skip">Não posso falar agora</button>`;
        check = false;
        break;
    }
    app.innerHTML = `
      <div class="lesson">
        <header class="lhead"><button class="icon-btn" data-act="quit" aria-label="Sair">${ic('close')}</button><div class="bar"><div style="width:${pct}%"></div></div><span class="muted small">${session.label}</span></header>
        <main class="ex"><h2 class="prompt">${PROMPTS[x.t]}</h2>${body}</main>
        <footer class="foot" id="foot">${check ? `<button class="btn primary" id="checkBtn" data-act="check" ${session.picked.length ? '' : 'disabled'}>Verificar</button>` : ''}</footer>
      </div>`;
    const ans = $('#ans');
    if (ans) {
      ans.focus();
      ans.addEventListener('input', () => { $('#checkBtn').disabled = !ans.value.trim(); });
      ans.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (ans.value.trim()) ACTIONS.check(); } });
    }
  }

  function grade(x) {
    const it = x.it;
    if (x.opts) return x.opts[session.choice] === it;
    if (x.t === 'fill_type') {
      const v = norm($('#ans').value);
      return [it.form, it.en].some(a => { const n = norm(a); return n === v || (n.length > 6 && lev(n, v) <= 1); });
    }
    if (x.t === 'dictation') {
      const v = norm($('#ans').value), a = norm(it.ex);
      return v === a || lev(a, v) <= Math.floor(a.length / 14);
    }
    if (x.t === 'build') return norm(session.picked.map(k => x.tiles[k]).join(' ')) === norm(it.ex);
    return false;
  }

  function feedback(ok, extra = '') {
    const x = cur(), it = x.it;
    session.answered = true;
    beep(ok);
    if (ok) session.correct++;
    else {
      session.wrong++; session.missed.add(it.key);
      session.list.push(makeEx(it, x.t === 'speak' ? 'fill_type' : x.t));
      S.mistakes[it.key] = (S.mistakes[it.key] || 0) + 1;
    }
    if (session.mode === 'review' && !session.retried?.has(it.key)) { srsMark(it.key, ok); (session.retried = session.retried || new Set()).add(it.key); }
    const answer = x.t === 'meaning' ? it.pt : x.t === 'reverse' ? it.en : ['dictation', 'build'].includes(x.t) ? it.ex : it.form;
    $('#foot').className = 'foot ' + (ok ? 'good' : 'bad');
    $('#foot').innerHTML = `
      <div class="fb"><b>${ok ? ic('check') + ' Correto' : 'Resposta certa:'}</b>${ok ? '' : `<p class="ans">${esc(answer)}</p>`}${extra}
        <p class="ctx" data-act="say" data-arg="${esc(it.ex)}">${ic('audio')} <span>${highlight(it)}</span></p>
        <p class="muted small">${esc(it.en)} = ${esc(it.pt)}</p></div>
      <button class="btn ${ok ? 'primary' : 'danger'}" data-act="next" id="nextBtn">Continuar</button>`;
    if (!ok || x.t === 'build' || x.t === 'fill_type') say(it.ex);
    app.querySelectorAll('.opt,.tile,#ans').forEach(b => { b.disabled = true; });
    $('#nextBtn').focus();
  }

  function finish() {
    const s = session; session = null; hush();
    const acc = Math.round(s.correct / Math.max(1, s.correct + s.wrong) * 100);
    let xp, heading = acc >= 90 ? 'Excelente' : acc >= 70 ? 'Bom trabalho' : 'Continue praticando';
    let after = '';
    if (s.mode === 'ep') {
      const e = epByKey[s.ep], st = Object.assign({}, epState(e));
      const first = !st.done;
      st.done = true; st.best = Math.max(st.best || 0, acc);
      S.eps[e.key] = st;
      e.items.forEach(it => { if (!S.srs[it.key]) S.srs[it.key] = { box: 1, due: Date.now() + DAY - 3600000 }; });
      s.missed.forEach(k => { S.srs[k].box = 0; S.srs[k].due = Date.now() + 3600000 * 6; });
      xp = 10 + e.items.length + (first ? 10 : 0) + (s.wrong ? 0 : 5);
      const idx = EPS.indexOf(e);
      after = idx < EPS.length - 1 ? `<button class="btn" data-act="open" data-arg="${EPS[idx + 1].key}">Próximo: ${EPS[idx + 1].code}</button>` : '';
      after += `<button class="btn ghost" data-act="open" data-arg="${e.key}">Voltar ao episódio</button>`;
    } else {
      xp = 5 + s.correct;
      after = `<button class="btn ghost" data-act="goTab" data-arg="review">Voltar à revisão</button>`;
    }
    addXp(xp);
    const items = [...new Set(s.list.map(x => x.it.key))].map(k => itemByKey[k]);
    app.innerHTML = `
      <div class="finish">
        <p class="eyebrow">${esc(s.label)}</p>
        <h1 class="title">${heading}</h1>
        <div class="kpis"><div><b>${acc}%</b><span>acertos</span></div><div><b>+${xp}</b><span>XP</span></div><div><b>${liveStreak()}</b><span>dias seguidos</span></div></div>
        <div class="recap">${items.map(it => `<p data-act="say" data-arg="${esc(it.ex)}" class="${s.missed.has(it.key) ? 'miss' : ''}">${s.missed.has(it.key) ? '↺' : ic('check')} <b>${esc(it.en)}</b> <span class="muted">${esc(it.pt)}</span></p>`).join('')}</div>
        ${s.missed.size ? '<p class="muted small">As expressões marcadas com ↺ vão voltar na revisão em breve.</p>' : ''}
        ${after}
      </div>`;
    window.scrollTo(0, 0);
  }

  // ---------- revisão espaçada ----------
  function srsMark(key, ok, easy) {
    const c = S.srs[key] || { box: 0, due: 0 };
    c.box = ok ? Math.min(SRS_DAYS.length - 1, c.box + (easy ? 2 : 1)) : Math.max(0, c.box - 2);
    c.due = Date.now() + Math.max(SRS_DAYS[c.box] * DAY - 3600000, 600000);
    S.srs[key] = c; save();
  }
  const dueItems = () => { const now = Date.now(); return Object.keys(S.srs).filter(k => itemByKey[k] && S.srs[k].due <= now); };

  function viewReview() {
    const due = dueItems(), learned = Object.keys(S.srs).filter(k => itemByKey[k]).length;
    const boxes = [0, 0, 0, 0, 0, 0, 0];
    Object.keys(S.srs).forEach(k => { if (itemByKey[k]) boxes[S.srs[k].box]++; });
    const weak = Object.entries(S.mistakes).filter(([k]) => itemByKey[k]).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => itemByKey[k]);
    return `
      <h1 class="title">Revisão</h1>
      <p class="muted">Cada expressão volta pouco antes de você esquecer. Poucos minutos por dia fazem mais efeito do que horas de uma vez.</p>
      <div class="kpis"><div><b>${due.length}</b><span>para hoje</span></div><div><b>${learned}</b><span>estudadas</span></div><div><b>${boxes[5] + boxes[6]}</b><span>dominadas</span></div></div>
      ${learned ? `
        <div class="boxes">${boxes.slice(1).map((n, i) => `<div><i style="height:${6 + (learned ? n / learned * 70 : 0)}px"></i><span>${n}</span></div>`).join('')}</div>
        <p class="muted small center">força da memória →</p>
        <button class="btn primary" data-act="reviewQuiz" ${due.length ? '' : 'disabled'}>Exercícios de revisão (${Math.min(due.length, 15)})</button>
        <button class="btn" data-act="flashStart" ${due.length ? '' : 'disabled'}>Cartões (${due.length})</button>
        <button class="btn ghost" data-act="flashAll">Praticar cartões livremente</button>
        ${!due.length ? '<p class="muted center">Nada pendente agora. Volte mais tarde ou avance para o próximo episódio.</p>' : ''}
        ${weak.length ? `<h3>Expressões que você mais erra</h3><div class="chips">${weak.map(w => `<button class="chip" data-act="say" data-arg="${esc(w.ex)}">${esc(w.en)} <small>${esc(w.pt)}</small></button>`).join('')}</div>` : ''}
      ` : '<div class="empty"><p>Complete a prática de um episódio para começar a revisar.</p></div>'}`;
  }
  function renderFlash() {
    const it = itemByKey[flash.list[flash.i]];
    openSheet(`
      <p class="muted center small">${flash.i + 1} de ${flash.list.length} · ${it.ep.code}</p>
      <div class="flash ${flash.flipped ? 'flipped' : ''}" data-act="flip">
        <div class="face front"><span class="kind k-${it.kind}">${KINDS[it.kind]}</span><b>${esc(it.en)}</b><small>toque para ver o significado</small></div>
        <div class="face back"><small>${esc(it.en)}</small><b>${esc(it.pt)}</b><p>${highlight(it)}</p><small>${esc(it.exPt)}</small></div>
      </div>
      <button class="btn ghost" data-act="say" data-arg="${esc(flash.flipped ? it.ex : it.en)}">${ic('audio')} Ouvir</button>
      ${flash.flipped ? `<div class="grade3">
        <button class="btn danger" data-act="flashGrade" data-arg="0">Não lembrei</button>
        <button class="btn" data-act="flashGrade" data-arg="1">Lembrei</button>
        <button class="btn primary" data-act="flashGrade" data-arg="2">Fácil</button></div>` : '<button class="btn primary" data-act="flip">Mostrar</button>'}`);
    if (!flash.flipped) say(it.en);
  }

  // ---------- Glossário ----------
  function viewGloss() {
    return `
      <h1 class="title">Glossário</h1>
      <input id="q" class="answer search" placeholder="Buscar em inglês ou português" value="${esc(query)}">
      <div class="chips filters">${[['', 'Todas'], ...Object.entries(KINDS)].map(([k, l]) => `<button class="chip ${kindFilter === k ? 'on' : ''}" data-act="kind" data-arg="${k}">${l}</button>`).join('')}</div>
      <div id="glist">${glossList()}</div>`;
  }
  function glossList() {
    const q = norm(query);
    const list = ITEMS.filter(i => (!kindFilter || i.kind === kindFilter) && (!q || norm(i.en).includes(q) || norm(i.pt).includes(q))).sort((a, b) => a.en.localeCompare(b.en));
    return `<p class="muted small">${list.length} expressões</p>` + list.map(i => `
      <div class="gl" data-act="say" data-arg="${esc(i.ex)}">
        <div><b>${esc(i.en)}</b> <span class="kind k-${i.kind}">${KINDS[i.kind]}</span><br><span class="muted">${esc(i.pt)}</span></div>
        <button class="code-link" data-act="open" data-arg="${i.ep.key}">${i.ep.code}</button>
        <span class="lv">${S.srs[i.key] ? '●'.repeat(Math.max(1, Math.ceil(S.srs[i.key].box / 2))) : ''}</span>
      </div>`).join('');
  }
  app.addEventListener('input', e => { if (e.target.id === 'q') { query = e.target.value; $('#glist').innerHTML = glossList(); } });

  // ---------- Perfil ----------
  let installEvt = null;
  function viewMe() {
    const days = Array.from({ length: 7 }, (_, i) => { const t = Date.now() - (6 - i) * DAY; return { xp: S.history[dayKey(t)] || 0, l: 'DSTQQSS'[new Date(t).getDay()] }; });
    const max = Math.max(S.goal, ...days.map(d => d.xp));
    const done = EPS.filter(e => epState(e).done).length, st = S.settings;
    return `
      <h1 class="title">Perfil</h1>
      <div class="kpis"><div><b>${liveStreak()}</b><span>dias seguidos</span></div><div><b>${done}</b><span>aulas feitas</span></div><div><b>${S.xp}</b><span>XP total</span></div></div>
      <div class="week">${days.map(d => `<div><i style="height:${4 + d.xp / max * 80}px" class="${d.xp >= S.goal ? 'hit' : ''}"></i><span>${d.l}</span></div>`).join('')}</div>
      <p class="muted small center">XP nos últimos 7 dias</p>
      <section class="panel settings">
        <h3>Ajustes</h3>
        <label>Meta diária<select data-set="goal">${[20, 40, 60, 100].map(n => `<option value="${n}" ${S.goal === n ? 'selected' : ''}>${n} XP${{ 20: ' · leve', 40: ' · normal', 60: ' · intensa', 100: ' · maratona' }[n]}</option>`).join('')}</select></label>
        <label>Sotaque da voz<select data-set="accent"><option value="en-US" ${st.accent === 'en-US' ? 'selected' : ''}>Americano (como na série)</option><option value="en-GB" ${st.accent === 'en-GB' ? 'selected' : ''}>Britânico</option></select></label>
        <label>Velocidade da fala<select data-set="rate">${[[0.8, 'Devagar'], [0.95, 'Normal'], [1.1, 'Natural (rápida)']].map(([v, l]) => `<option value="${v}" ${st.rate === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="toggle"><input type="checkbox" data-set="sound" ${st.sound ? 'checked' : ''}> Sons de acerto e erro</label>
        <label class="toggle"><input type="checkbox" data-set="speech" ${st.speech ? 'checked' : ''}> Exercícios de pronúncia (microfone)</label>
        <button class="btn ghost small" data-act="say" data-arg="Hey, how are you doing? This is how I sound.">${ic('audio')} Testar voz</button>
        ${!hasTTS ? '<p class="warn">Este navegador não tem voz sintetizada; os ditados ficam ocultos.</p>' : !voices.length ? '<p class="warn">Nenhuma voz em inglês encontrada. No Android: Configurações → Idioma → Conversão de texto em voz → instale o inglês.</p>' : ''}
        ${SR ? '<p class="muted small">Os exercícios de pronúncia usam o reconhecimento de voz do navegador e só aparecem com internet.</p>' : ''}
      </section>
      <section class="panel">
        <h3>Uso offline</h3>
        <p class="muted small">Depois de aberto uma vez, o app funciona sem internet. Para instalar, use "Adicionar à tela inicial" no menu do navegador.</p>
        ${installEvt ? '<button class="btn primary" data-act="install">Instalar app</button>' : ''}
      </section>
      <section class="panel">
        <h3>Dados</h3>
        <div class="row wrap"><button class="btn ghost small" data-act="export">Exportar progresso</button><button class="btn ghost small" data-act="import">Importar</button><button class="btn danger small" data-act="reset">Apagar tudo</button></div>
      </section>`;
  }
  app.addEventListener('change', e => {
    const k = e.target.dataset.set;
    if (k) {
      const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (k === 'goal') S.goal = +v; else S.settings[k] = k === 'rate' ? +v : v;
      save();
      if (k === 'accent' || k === 'rate') say('Hey, how are you doing?');
    }
    if (e.target.dataset.act === 'watched') {
      const st = Object.assign({}, epState(epByKey[openEp]), { watched: e.target.checked });
      S.eps[openEp] = st; save();
    }
  });

  // ---------- sheet / toast ----------
  function openSheet(html) {
    let sh = $('#sheet');
    if (!sh) {
      sh = document.createElement('div'); sh.id = 'sheet';
      sh.addEventListener('click', e => { if (e.target === sh) return ACTIONS.closeSheet(); onClick(e); });
      document.body.appendChild(sh);
    }
    sh.innerHTML = `<div class="sheet"><button class="icon-btn close" data-act="closeSheet" aria-label="Fechar">${ic('close')}</button>${html}</div>`;
  }
  const closeSheet = () => { const sh = $('#sheet'); if (sh) sh.remove(); };
  function toast(m) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2400); }

  // ---------- ações ----------
  let rec = null;
  const ACTIONS = {
    open: k => { hush(); tab = 'eps'; openEp = k; closeSheet(); render(); },
    closeEp: () => { hush(); openEp = null; render(); },
    goTab: t => { tab = t; openEp = null; render(); },
    say: a => say(a),
    saySlow: a => say(a, true),
    kind: k => { kindFilter = k; render(); },
    practice: k => { const e = epByKey[k]; start(buildPractice(e.items), { mode: 'ep', ep: k, label: e.code }); },
    reviewQuiz: () => start(buildReview(dueItems().slice(0, 15).map(k => itemByKey[k])), { mode: 'review', label: 'Revisão' }),
    quit: () => { if (confirm('Sair da prática? O progresso desta sessão será perdido.')) { hush(); if (rec) rec.abort(); session = null; render(); } },
    choose: k => {
      if (session.answered) return;
      session.choice = +k;
      app.querySelectorAll('.opt').forEach((b, n) => b.classList.toggle('sel', n === +k));
      $('#checkBtn').disabled = false;
      const x = cur(); if (x.t === 'reverse') say(x.opts[k].en);
    },
    tile: k => {
      if (session.answered) return;
      k = +k; if (session.picked.includes(k)) return;
      session.picked.push(k); say(cur().tiles[k]); renderExercise();
    },
    untile: n => { if (session.answered) return; session.picked.splice(+n, 1); renderExercise(); },
    check: () => {
      if (session.answered) return;
      const x = cur(), ok = grade(x);
      if (x.opts) app.querySelectorAll('.opt').forEach((b, n) => { if (x.opts[n] === x.it) b.classList.add('right'); else if (n === session.choice && !ok) b.classList.add('wrong'); });
      let extra = '';
      if (ok && (x.t === 'fill_type' || x.t === 'dictation')) {
        const v = norm($('#ans').value), exact = x.t === 'fill_type' ? [x.it.form, x.it.en].some(a => norm(a) === v) : norm(x.it.ex) === v;
        if (!exact) extra = `<p>Quase perfeito. Confira a grafia: <b>${esc(x.t === 'fill_type' ? x.it.form : x.it.ex)}</b></p>`;
      }
      feedback(ok, extra);
    },
    next: () => {
      hush();
      session.i++; session.answered = false; session.picked = []; session.choice = null;
      if (session.i >= session.list.length) return finish();
      renderExercise();
    },
    skip: () => { if (rec) rec.abort(); session.list.splice(session.i, 1); session.i--; ACTIONS.next(); },
    listen: () => {
      if (!SR) return;
      if (rec) { rec.stop(); return; }
      const target = cur().it.ex;
      rec = new SR(); rec.lang = S.settings.accent; rec.interimResults = true; rec.maxAlternatives = 3;
      $('#mic').classList.add('on'); $('#heard').textContent = 'Ouvindo…';
      let heard = '';
      rec.onresult = e => {
        const r = e.results[e.results.length - 1];
        heard = [...r].map(a => a.transcript).sort((a, b) => similarity(b, target) - similarity(a, target))[0];
        $('#heard').textContent = '“' + heard + '”';
      };
      rec.onerror = ev => { const h = $('#heard'); if (h) h.textContent = ev.error === 'not-allowed' ? 'Permita o uso do microfone para este exercício.' : 'Não consegui ouvir. Tente de novo.'; };
      rec.onend = () => {
        rec = null; const mic = $('#mic'); if (mic) mic.classList.remove('on');
        if (!heard || !session || session.answered) return;
        const sim = similarity(heard, target);
        if (sim >= 0.75) feedback(true, `<p>Você disse: “${esc(heard)}”</p>`);
        else $('#heard').innerHTML = `Ouvi “${esc(heard)}” (${Math.round(sim * 100)}% parecido). Tente de novo.`;
      };
      rec.start();
    },
    flashStart: () => { flash = { list: shuffle(dueItems()), i: 0, flipped: false, ok: 0 }; renderFlash(); },
    flashAll: () => { flash = { list: shuffle(Object.keys(S.srs).filter(k => itemByKey[k])).slice(0, 20), i: 0, flipped: false, ok: 0, practice: true }; renderFlash(); },
    flip: () => { if (!flash.flipped) { flash.flipped = true; renderFlash(); } },
    flashGrade: g => {
      g = +g; const k = flash.list[flash.i];
      if (!flash.practice && !flash.list.slice(0, flash.i).includes(k)) srsMark(k, g > 0, g === 2);
      if (g === 0) { flash.list.push(k); S.mistakes[k] = (S.mistakes[k] || 0) + 1; save(); } else flash.ok++;
      flash.i++; flash.flipped = false;
      if (flash.i >= flash.list.length) {
        const xp = Math.max(3, Math.round(flash.ok / 2)); flash = null; closeSheet(); addXp(xp);
        toast(`Revisão concluída · +${xp} XP`); render();
      } else renderFlash();
    },
    closeSheet: () => { hush(); closeSheet(); flash = null; render(); },
    install: () => { if (installEvt) { installEvt.prompt(); installEvt = null; render(); } },
    export: () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' }));
      a.download = `ingles-de-serie-${today()}.json`; a.click();
    },
    import: () => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
      i.onchange = async () => {
        try { const d = JSON.parse(await i.files[0].text()); if (typeof d.xp !== 'number') throw 0; S = Object.assign(fresh(), d); save(); toast('Progresso importado.'); render(); }
        catch { toast('Arquivo inválido.'); }
      };
      i.click();
    },
    reset: () => { if (confirm('Apagar todo o progresso? Isso não pode ser desfeito.')) { S = fresh(); save(); render(); } },
  };

  // teclado: 1-4 escolhe, Enter verifica/continua
  document.addEventListener('keydown', e => {
    if (!session || e.target.matches('input,textarea')) return;
    const x = cur();
    if (/^[1-4]$/.test(e.key) && x.opts && !session.answered) ACTIONS.choose(+e.key - 1);
    if (e.key === 'Enter') { const b = $('#nextBtn') || $('#checkBtn:not([disabled])'); if (b) { e.preventDefault(); b.click(); } }
  });

  // ---------- PWA ----------
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab === 'me' && !session) render(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const setOnline = () => document.body.classList.toggle('offline', !navigator.onLine);
  window.addEventListener('online', setOnline); window.addEventListener('offline', setOnline); setOnline();

  // usado pelos testes automatizados
  window.__app = { exercise: () => session && cur(), state: () => S };
  render();
})();
