/* 가계부 화면이 쓰는 dash.* 함수들을 이 앱 안에서 그대로 쓸 수 있게 해 주는 작은 실행기.
   (Claude 대시보드에서 쓰던 화면 코드 page.js 를 거의 고치지 않고 쓰려고 만든 것)
   - dash.loader / dash.calc / dash.draw 로 등록만 해 두고
   - app.js 가 서버에서 받은 데이터를 dash._load() 로 넣으면 계산 → 그리기 순서로 돌린다. */
(function () {
  'use strict';
  const loaders = {};
  const calcs = {};
  const draws = {};
  const state = {};
  const dataCbs = [];
  let params = { view: 'cur' };
  try { const v = localStorage.getItem('gb-view'); if (v) params.view = v; } catch (e) { /* 저장 안 되는 환경 */ }

  /* 글자를 base64 로 (화면 코드의 loader 가 구글 드라이브 응답 모양 {content: base64} 을 받게 되어 있어서) */
  const toB64 = (text) => {
    const bytes = new TextEncoder().encode(text);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };

  const runDraw = (name) => {
    const fn = draws[name];
    if (!fn) return;
    const els = document.querySelectorAll('[data-draw="' + name + '"]');
    if (!els.length) { try { fn(null); } catch (e) { /* 그릴 자리가 없으면 넘어감 */ } return; }
    els.forEach((el) => {
      try { fn(el); } catch (e) { console.error('draw ' + name, e); }
    });
  };
  const redrawAll = () => {
    Object.keys(draws).forEach(runDraw);
    dataCbs.forEach((cb) => { try { cb(); } catch (e) { console.error(e); } });
  };

  const compute = () => {
    Object.keys(calcs).forEach((id) => { delete state[id]; });
    let left = Object.keys(calcs);
    for (let pass = 0; pass < 50 && left.length; pass++) {
      const next = [];
      left.forEach((id) => {
        const c = calcs[id];
        const ins = (c.inputs || []).map((x) => state[x]);
        if (ins.some((s) => !s)) { next.push(id); return; }
        if (ins.some((s) => s.status !== 'ok')) { state[id] = { status: 'error', data: [] }; return; }
        try {
          state[id] = { status: 'ok', data: c.fn.apply(null, ins.map((s) => s.data)) || [] };
        } catch (e) {
          console.error('calc ' + id, e);
          state[id] = { status: 'error', data: [], error: String(e) };
        }
      });
      if (next.length === left.length) break;
      left = next;
    }
  };

  const dash = {
    colors: ['#3b6ea8', '#d48a3c', '#5a9e6f', '#a55d8c'],
    loader(id, o) { loaders[id] = o; },
    calc(id, o) { calcs[id] = o; },
    draw(name, fn) { if (fn) { draws[name] = fn; return; } runDraw(name); },
    data(id) { return state[id] || { status: 'loading', data: [] }; },
    params() { return params; },
    setParams(p) {
      params = Object.assign({}, params, p);
      try { localStorage.setItem('gb-view', params.view || ''); } catch (e) { /* 무시 */ }
      redrawAll();
    },
    onData(cb) { dataCbs.push(cb); },
    refresh() { if (window.gbApp) window.gbApp.requestRefresh(); },
    redraw: redrawAll,
    /* raw = { data: '<대시보드 데이터 JSON 문자열>', momCsv: '<어머님 주문 CSV>' } */
    _load(raw) {
      const dataAns = { content: toB64(raw.data || '{}') };
      const momAns = { content: toB64(raw.momCsv || '') };
      Object.keys(loaders).forEach((id) => {
        try {
          const out = loaders[id].fn({ answer: id === 'mom' ? momAns : dataAns });
          state[id] = { status: 'ok', data: (out && out.rows) || [] };
        } catch (e) {
          console.error('loader ' + id, e);
          state[id] = { status: 'error', data: [], error: String(e) };
        }
      });
      compute();
      redrawAll();
    },
  };
  window.dash = dash;

  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (state.info) redrawAll(); }, 250); });
})();
