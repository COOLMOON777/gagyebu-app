/* 가계부 앱: 연결 설정, 잠금 번호, 서버와 맞추기(1분마다), 인터넷 없을 때 마지막 자료 보여 주기,
   현금 입력(인터넷 없으면 모아 두었다가 자동으로 보내기), PDF로 저장 */
(function () {
  'use strict';
  const VERSION = '2026.12.11-2';
  const $ = (id) => document.getElementById(id);
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } },
  };
  const WHO = [['수경', '수경'], ['남편', '성수']];
  const FALLBACK_CATS = ['생활', '외식', '교통', '차량운영비', '의료', '선물', '경조사', '주거', '보험', '통신', '세금', '어머님'];
  const SYNC_MS = 60 * 1000;
  const RELOCK_MS = 60 * 1000;

  let cfg = LS.get('gb-cfg', null); /* {url, key, who} */
  let dataShown = false;
  let syncing = false;
  let lastOk = 0;
  let lastErr = '';
  let hiddenAt = 0;
  let started = false;

  /* ── 작은 도우미 ── */
  const toast = (t, ms) => {
    const el = $('toast');
    el.textContent = t; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, ms || 2600);
  };
  const hhmm = (ts) => { const d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const won = (n) => Number(n).toLocaleString('ko-KR') + '원';
  const show = (id) => { $(id).hidden = false; document.body.style.overflow = 'hidden'; };
  const hide = (id) => { $(id).hidden = true; if (!document.querySelector('.sheet:not([hidden])')) document.body.style.overflow = ''; };
  const chips = (box, list, cur, onPick) => {
    const el = $(box);
    el.replaceChildren(...list.map(([v, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (cur === v ? ' on' : '');
      b.textContent = label;
      b.onclick = () => { onPick(v); chips(box, list, v, onPick); };
      return b;
    }));
  };
  const b64url = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64url = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
  const sha = async (s) => {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
  };

  /* ── 서버(가계부 구글 웹앱)와 이야기하기 ── */
  const api = async (action, extra, timeoutMs, c) => {
    const conf = c || cfg;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs || 40000);
    try {
      const r = await fetch(conf.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ app: 'gagyebu', k: conf.key, action }, extra || {})),
        signal: ctl.signal,
      });
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  };
  const link = (name) => (cfg ? cfg.url + '?' + name + '&k=' + encodeURIComponent(cfg.key) : '#');
  const setLinks = () => {
    document.querySelectorAll('[data-gb-link]').forEach((a) => { a.href = link(a.dataset.gbLink); });
  };

  /* ── 자료 보여 주기 ── */
  const toCsv = (rows) => (rows || []).map((r) => r.map((c) => {
    const s = String(c == null ? '' : c);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\n');
  const applyData = (c) => {
    /* 화면을 먼저 보이게 해야 그래프가 칸 너비에 맞게 그려짐 */
    $('appEmpty').hidden = true;
    $('gbRoot').hidden = false;
    dash._load({ data: c.data, momCsv: toCsv(c.mom) });
    dataShown = true;
  };

  const pending = () => LS.get('gb-queue', []);
  const status = () => {
    const el = $('appStatus');
    const c = LS.get('gb-cache', null);
    const q = pending().length;
    let t;
    if (syncing) t = '맞추는 중…';
    else if (lastErr) t = lastErr + (c ? ' · ' + hhmm(c.fetchedAt) + ' 자료' : '');
    else if (lastOk) t = '✓ ' + hhmm(lastOk) + ' 맞춤';
    else t = c ? hhmm(c.fetchedAt) + ' 자료' : '—';
    if (q) t += ' · 보낼 현금 ' + q + '건';
    el.textContent = t;
    el.classList.toggle('off', !!lastErr);
  };

  const flushQueue = async () => {
    let q = pending();
    let sent = 0;
    while (q.length) {
      const item = q[0];
      let res;
      try { res = await api('addCash', { o: item }, 40000); } catch (e) { break; } /* 인터넷이 안 되면 다음에 */
      if (res && res.ok) sent++;
      else if (res && res.error === 'key') { lastErr = '접속 비밀번호가 맞지 않아요'; break; }
      else toast('현금 기록을 보내지 못했어요: ' + ((res && (res.message || res.error)) || '알 수 없는 오류'), 4000);
      q = pending().filter((x) => x.cid !== item.cid);
      LS.set('gb-queue', q);
    }
    return sent;
  };

  const sync = async (fresh) => {
    if (!cfg || syncing) return;
    syncing = true; status();
    try {
      const sent = await flushQueue();
      const j = await api(fresh ? 'refresh' : 'data', null, fresh ? 90000 : 40000);
      if (!j || !j.ok) {
        lastErr = j && j.error === 'key' ? '접속 비밀번호가 맞지 않아요' : '서버 오류 (' + ((j && j.error) || '?') + ')';
      } else {
        const prev = LS.get('gb-cache', null);
        const c = { data: j.data, mom: j.mom, cats: j.cats, at: j.at, fetchedAt: Date.now() };
        if (!LS.set('gb-cache', c)) console.warn('자료를 기기에 저장하지 못했어요');
        lastOk = Date.now(); lastErr = '';
        const changed = !prev || prev.data !== c.data || JSON.stringify(prev.mom) !== JSON.stringify(c.mom);
        if (changed || !dataShown) applyData(c);
        if (sent) toast('모아 둔 현금 기록 ' + sent + '건을 보냈어요');
      }
    } catch (e) {
      lastErr = navigator.onLine === false ? '인터넷 없음' : '연결 안 됨';
    } finally {
      syncing = false; status();
    }
  };
  let refreshWanted = false;
  const requestRefresh = () => {
    if (refreshWanted) return;
    refreshWanted = true;
    setTimeout(async () => { refreshWanted = false; toast('시트에서 새로 읽는 중…'); await sync(true); if (!lastErr) toast('최신 내용이에요'); }, 50);
  };

  /* ── 시작 ── */
  const start = () => {
    setLinks();
    if (!started) {
      started = true;
      const c = LS.get('gb-cache', null);
      if (c) applyData(c);
      else { $('gbRoot').hidden = true; $('appEmpty').hidden = false; }
      setInterval(() => { if (document.visibilityState === 'visible') sync(false); }, SYNC_MS);
    }
    status();
    sync(false);
  };

  /* ── 처음 연결 ── */
  let setupWho = null;
  const openSetup = (pre) => {
    $('cfgUrl').value = (pre && pre.u) || (cfg && cfg.url) || '';
    $('cfgKey').value = (pre && pre.k) || (cfg && cfg.key) || '';
    setupWho = (cfg && cfg.who) || null;
    chips('cfgWho', WHO, setupWho, (v) => { setupWho = v; });
    $('cfgMsg').textContent = '';
    show('setupSheet');
  };
  $('cfgSave').onclick = async () => {
    const url = $('cfgUrl').value.trim();
    const key = $('cfgKey').value.trim();
    const m = $('cfgMsg');
    m.className = 'msg err';
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) { m.textContent = '서버 주소를 확인해 주세요 (https://script.google.com/macros/s/…/exec)'; return; }
    if (!key) { m.textContent = '접속 비밀번호를 적어 주세요'; return; }
    if (!setupWho) { m.textContent = '이 기기를 누가 쓰는지 골라 주세요'; return; }
    $('cfgSave').disabled = true; m.className = 'msg ok'; m.textContent = '연결 확인 중…';
    try {
      const j = await api('ping', null, 30000, { url, key });
      if (!j || !j.ok) { m.className = 'msg err'; m.textContent = j && j.error === 'key' ? '접속 비밀번호가 맞지 않아요' : '서버가 응답하지 않아요'; return; }
    } catch (e) {
      m.className = 'msg err'; m.textContent = '연결하지 못했어요. 인터넷과 서버 주소를 확인해 주세요.'; return;
    } finally { $('cfgSave').disabled = false; }
    cfg = { url, key, who: setupWho };
    LS.set('gb-cfg', cfg);
    hide('setupSheet');
    if (!LS.get('gb-pin', null) && !LS.get('gb-pin-off', false)) openLock('set1');
    else start();
  };

  /* ── 잠금 번호 ── */
  let lockMode = 'unlock', lockBuf = '', lockFirst = '';
  const drawDots = () => { $('lockDots').querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k < lockBuf.length)); };
  const openLock = (mode) => {
    lockMode = mode; lockBuf = ''; lockFirst = '';
    const titles = { unlock: ['가계부', '잠금 번호 4자리를 눌러 주세요'], set1: ['잠금 번호 만들기', '이 기기에서 가계부를 열 때 쓸 4자리'], set2: ['한 번 더', '같은 번호를 다시 눌러 주세요'] };
    $('lockTitle').textContent = titles[mode][0];
    $('lockHelp').textContent = titles[mode][1];
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', mode === 'unlock' ? '잊었어요' : '안 쓸래요', '0', '지우기'];
    $('lockPad').replaceChildren(...keys.map((k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = k;
      if (k.length > 1) b.className = 'txt';
      b.onclick = () => lockKey(k);
      return b;
    }));
    drawDots();
    show('lockSheet');
  };
  const lockFail = (msg) => {
    const d = $('lockDots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake');
    $('lockHelp').textContent = msg; lockBuf = ''; drawDots();
  };
  const lockKey = async (k) => {
    if (k === '지우기') { lockBuf = lockBuf.slice(0, -1); drawDots(); return; }
    if (k === '안 쓸래요') { LS.set('gb-pin-off', true); LS.del('gb-pin'); hide('lockSheet'); start(); return; }
    if (k === '잊었어요') {
      if (confirm('잠금 번호를 잊으셨나요?\n이 기기의 연결을 지우고 처음부터 다시 연결해요. 가계부 자료는 구글 시트에 그대로 있어요.')) resetDevice();
      return;
    }
    if (lockBuf.length >= 4) return;
    lockBuf += k; drawDots();
    if (lockBuf.length < 4) return;
    const h = await sha('gagyebu|' + lockBuf);
    if (lockMode === 'unlock') {
      if (h === LS.get('gb-pin', '')) { hide('lockSheet'); start(); } else lockFail('번호가 맞지 않아요');
    } else if (lockMode === 'set1') {
      lockFirst = h; lockBuf = ''; lockMode = 'set2';
      $('lockTitle').textContent = '한 번 더'; $('lockHelp').textContent = '같은 번호를 다시 눌러 주세요'; drawDots();
    } else if (lockMode === 'set2') {
      if (h !== lockFirst) { lockMode = 'set1'; lockFirst = ''; $('lockTitle').textContent = '잠금 번호 만들기'; lockFail('두 번이 달라요. 처음부터 다시 눌러 주세요'); return; }
      LS.set('gb-pin', h); LS.del('gb-pin-off');
      hide('lockSheet'); toast('잠금 번호를 만들었어요'); start();
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (!cfg) return;
    if (LS.get('gb-pin', null) && hiddenAt && Date.now() - hiddenAt > RELOCK_MS && $('lockSheet').hidden) { openLock('unlock'); return; }
    if (started && (!lastOk || Date.now() - lastOk > 20000)) sync(false);
  });
  window.addEventListener('online', () => { if (started) sync(false); });
  window.addEventListener('offline', () => { lastErr = '인터넷 없음'; status(); });

  /* ── 현금 입력 ── */
  let cash = {};
  const cashCats = () => ((LS.get('gb-cache', null) || {}).cats || FALLBACK_CATS).map((c) => [c, c]);
  const openCash = () => {
    cash = { who: (cfg && cfg.who) || '수경', cat: '' };
    chips('cashWho', WHO, cash.who, (v) => { cash.who = v; });
    chips('cashCat', cashCats(), '', (v) => { cash.cat = v; });
    $('cashAmt').value = ''; $('cashPlace').value = ''; $('cashDate').value = today();
    $('cashEv').checked = false; $('cashEvMemo').value = ''; $('cashEvMemo').hidden = true;
    $('cashMsg').textContent = '';
    show('cashSheet');
    loadRecent();
  };
  $('cashEv').onchange = () => { $('cashEvMemo').hidden = !$('cashEv').checked; };
  const cashMsg = (t, ok) => { const m = $('cashMsg'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); };
  $('cashSave').onclick = async () => {
    const amount = Math.round(Number($('cashAmt').value) || 0);
    const place = $('cashPlace').value.trim();
    if (amount <= 0) { cashMsg('금액을 적어 주세요', false); return; }
    if (!place) { cashMsg('어디서 썼는지 적어 주세요', false); return; }
    if (!cash.cat) { cashMsg('항목을 골라 주세요', false); return; }
    const item = {
      cid: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      who: cash.who, amount, place, cat: cash.cat, date: $('cashDate').value || today(),
      event: $('cashEv').checked, memo: $('cashEv').checked ? $('cashEvMemo').value.trim() : '',
    };
    LS.set('gb-queue', pending().concat([item]));
    $('cashSave').disabled = true; cashMsg('저장 중…', true);
    const before = pending().length;
    const sent = await flushQueue();
    $('cashSave').disabled = false;
    if (sent && pending().length < before) {
      cashMsg('저장했어요: ' + (item.who === '남편' ? '성수' : '수경') + ' ' + won(amount) + ' ' + place + (item.event ? ' · 이벤트로 표시' : ''), true);
      sync(false);
    } else if (pending().some((x) => x.cid === item.cid)) {
      cashMsg('인터넷이 안 돼서 이 기기에 모아 뒀어요. 연결되면 자동으로 보낼게요.', true);
    } else {
      cashMsg('저장하지 못했어요. 내용을 확인해 주세요.', false);
    }
    $('cashAmt').value = ''; $('cashPlace').value = ''; cash.cat = '';
    chips('cashCat', cashCats(), '', (v) => { cash.cat = v; });
    $('cashEv').checked = false; $('cashEvMemo').value = ''; $('cashEvMemo').hidden = true;
    status();
    loadRecent();
  };
  const loadRecent = async () => {
    const box = $('cashRecent');
    const mkItem = (title, sub, btn) => {
      const d = document.createElement('div'); d.className = 'it';
      const t = document.createElement('div');
      const b = document.createElement('b'); b.textContent = title;
      const s = document.createElement('small'); s.textContent = sub;
      t.append(b, document.createElement('br'), s);
      d.append(t);
      if (btn) d.append(btn);
      return d;
    };
    const waiting = pending().map((q) => {
      const it = mkItem(won(q.amount) + '  ' + q.place, q.date + ' · ' + (q.who === '남편' ? '성수' : '수경') + ' · ' + q.cat);
      const w = document.createElement('small'); w.className = 'wait'; w.textContent = '보내기 대기';
      it.append(w);
      return it;
    });
    box.replaceChildren(...waiting, Object.assign(document.createElement('small'), { textContent: '불러오는 중…' }));
    let res;
    try { res = await api('recentCash', null, 30000); } catch (e) { res = null; }
    if (!res || !res.ok) {
      box.replaceChildren(...waiting, Object.assign(document.createElement('small'), { textContent: '인터넷이 연결되면 최근 기록이 보여요' }));
      return;
    }
    const rows = (res.recent || []).map((r) => {
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'del'; x.textContent = '삭제';
      x.onclick = async () => {
        if (!confirm(won(r.금액) + ' ' + r.가맹점 + ' 기록을 지울까요?')) return;
        x.disabled = true;
        try {
          const d = await api('deleteCash', { key: r.키 }, 40000);
          cashMsg(d.message || (d.ok ? '지웠어요' : '지우지 못했어요'), !!d.ok);
          if (d.ok) sync(false);
        } catch (e) { cashMsg('인터넷이 안 돼서 지우지 못했어요', false); }
        loadRecent();
      };
      return mkItem(won(r.금액) + '  ' + r.가맹점, r.일시 + ' · ' + (r.사용자 === '남편' ? '성수' : r.사용자) + ' · ' + r.항목, x);
    });
    box.replaceChildren(...waiting, ...(rows.length ? rows : [Object.assign(document.createElement('small'), { textContent: '아직 없어요' })]));
  };
  document.querySelectorAll('[data-gb-action="cash"]').forEach((b) => { b.onclick = openCash; });
  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => hide(b.dataset.close); });

  /* ── 설정 ── */
  const openSettings = () => {
    const c = LS.get('gb-cache', null);
    $('setInfo').textContent = '연결된 서버 …' + (cfg ? cfg.url.slice(-14) : '') + (c ? ' · 마지막으로 받은 자료 ' + new Date(c.fetchedAt).toLocaleString('ko-KR') : '');
    chips('setWho', WHO, cfg && cfg.who, (v) => { cfg.who = v; LS.set('gb-cfg', cfg); toast('이 기기 사용자: ' + (v === '남편' ? '성수' : '수경')); });
    $('setPinOff').hidden = !LS.get('gb-pin', null);
    $('setPin').textContent = LS.get('gb-pin', null) ? '잠금 번호 바꾸기' : '잠금 번호 만들기';
    $('setMsg').textContent = '';
    $('setVer').textContent = '앱 버전 ' + VERSION;
    setLinks();
    show('setSheet');
  };
  $('btnSettings').onclick = () => { if (cfg) openSettings(); else openSetup(); };
  $('setPin').onclick = () => { hide('setSheet'); openLock('set1'); };
  $('setPinOff').onclick = () => { if (confirm('잠금을 끌까요? 이 기기에서 누구나 가계부를 볼 수 있게 돼요.')) { LS.del('gb-pin'); LS.set('gb-pin-off', true); $('setPinOff').hidden = true; $('setPin').textContent = '잠금 번호 만들기'; toast('잠금을 껐어요'); } };
  $('setCopyLink').onclick = async () => {
    const url = location.origin + location.pathname + '#c=' + b64url(JSON.stringify({ u: cfg.url, k: cfg.key }));
    try { await navigator.clipboard.writeText(url); $('setMsg').className = 'msg ok'; $('setMsg').textContent = '연결 링크를 복사했어요. 가족에게만 보내 주세요.'; }
    catch (e) { prompt('아래 링크를 길게 눌러 복사해 주세요', url); }
  };
  const resetDevice = () => {
    ['gb-cfg', 'gb-pin', 'gb-pin-off', 'gb-cache', 'gb-queue'].forEach(LS.del);
    location.replace(location.pathname);
  };
  $('setReset').onclick = () => {
    const q = pending().length;
    if (confirm('이 기기에서 연결을 지울까요?' + (q ? '\n아직 못 보낸 현금 기록 ' + q + '건도 함께 지워져요.' : '') + '\n가계부 자료는 구글 시트에 그대로 있어요.')) resetDevice();
  };

  /* ── PDF로 저장 (인쇄 화면에서 'PDF로 저장') ── */
  $('btnPdf').onclick = () => {
    if (!dataShown) { toast('자료를 불러온 뒤에 저장할 수 있어요'); return; }
    const m = window.gb && gb.month ? gb.month() : '';
    const label = m ? m.slice(0, 4) + '년 ' + Number(m.slice(5, 7)) + '월' : '';
    const old = document.title;
    const d = new Date();
    $('printStamp').textContent = '가계부 ' + label + ' 정리본 · 저장한 때 ' + d.toLocaleString('ko-KR') + ' · 자료 기준 ' + ((LS.get('gb-cache', null) || {}).at || '');
    document.title = '가계부 ' + label + ' (' + today() + ')';
    const back = () => { document.title = old; window.removeEventListener('afterprint', back); };
    window.addEventListener('afterprint', back);
    setTimeout(() => window.print(), 50);
  };

  /* 인쇄(PDF) 직전에 A4 폭으로 그래프를 다시 그리고, 끝나면 원래대로 */
  window.addEventListener('beforeprint', () => { document.documentElement.classList.add('printing'); if (dataShown) dash.redraw(); });
  window.addEventListener('afterprint', () => { document.documentElement.classList.remove('printing'); if (dataShown) dash.redraw(); });

  /* ── 홈 화면에 설치 ── */
  let installEv = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEv = e; $('btnInstall').hidden = false; });
  $('btnInstall').onclick = async () => { if (!installEv) return; installEv.prompt(); try { await installEv.userChoice; } catch (e) { /* 무시 */ } installEv = null; $('btnInstall').hidden = true; };
  window.addEventListener('appinstalled', () => { $('btnInstall').hidden = true; toast('홈 화면에 설치했어요'); });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch((e) => console.warn('sw', e)); });
  }

  window.gbApp = { link, requestRefresh, sync };

  /* ── 처음 열 때 ── */
  const fromHash = (() => {
    const m = /[#&]c=([^&]+)/.exec(location.hash);
    if (!m) return null;
    history.replaceState(null, '', location.pathname + location.search);
    try { const j = JSON.parse(unb64url(m[1])); return j && j.u && j.k ? j : null; } catch (e) { return null; }
  })();
  $('gbRoot').hidden = true;
  if (fromHash && (!cfg || cfg.url !== fromHash.u || cfg.key !== fromHash.k)) openSetup(fromHash);
  else if (!cfg) openSetup();
  else if (LS.get('gb-pin', null)) openLock('unlock');
  else start();
})();
