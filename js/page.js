/* 가계부 화면 계산·그리기 — Claude 대시보드 '가계부 — 수경·남편 실시간'의 코드를 그대로 옮긴 것.
   바뀐 곳: 메모·항목 고치기 주소(gbMemoUrl)는 코드에 비밀값을 넣지 않고 기기에 저장된 연결 정보로 만든다. */

/* ── 데이터 파일 읽기: 구글 드라이브가 돌려준 base64 내용을 JSON 으로 ── */
dash.loader('info', {
  description: '드라이브 데이터 파일(base64)을 풀어 갱신 정보 한 줄로',
  fn: ({ answer }) => {
    const a = typeof answer === 'string' ? JSON.parse(answer) : answer;
    if (!a || !a.content) throw new Error('Google Drive 응답에 파일 내용(content)이 없습니다');
    const j = JSON.parse(new TextDecoder('utf-8').decode(Uint8Array.from(atob(a.content), (c) => c.charCodeAt(0))));
    return { columns: ['갱신시각', '마지막수신', '이번달', '지난달', '거래수', '수경수신', '남편수신'], rows: j.info || [] };
  },
});
dash.loader('tx', {
  description: '드라이브 데이터 파일(base64)을 풀어 이번 달·지난 달 결제 한 건씩, 일시에서 월·날짜를 떼어 붙임',
  fn: ({ answer }) => {
    const a = typeof answer === 'string' ? JSON.parse(answer) : answer;
    if (!a || !a.content) throw new Error('Google Drive 응답에 파일 내용(content)이 없습니다');
    const j = JSON.parse(new TextDecoder('utf-8').decode(Uint8Array.from(atob(a.content), (c) => c.charCodeAt(0))));
    const rows = (j.tx || []).map((r) => ({ ...r, 월: r.월 || String(r.일시).slice(0, 7), 날짜: String(r.일시).slice(0, 10), 금액: Number(r.금액) || 0 }));
    return { columns: ['번호', '일시', '월', '날짜', '사용자', '카드', '구분', '금액', '가맹점', '항목', '세부', '실적제외', '누적', '이벤트', '메모', '할부'], rows };
  },
});
dash.loader('monthly', {
  description: '드라이브 데이터 파일(base64)을 풀어 최근 12개월 월·카드·항목별 합계',
  fn: ({ answer }) => {
    const a = typeof answer === 'string' ? JSON.parse(answer) : answer;
    if (!a || !a.content) throw new Error('Google Drive 응답에 파일 내용(content)이 없습니다');
    const j = JSON.parse(new TextDecoder('utf-8').decode(Uint8Array.from(atob(a.content), (c) => c.charCodeAt(0))));
    return { columns: ['월', '카드', '사용자', '항목', '금액', '건수'], rows: j.monthly || [] };
  },
});
dash.loader('cards', {
  description: '드라이브 데이터 파일(base64)을 풀어 카드 6장의 실적 목표·할인액',
  fn: ({ answer }) => {
    const a = typeof answer === 'string' ? JSON.parse(answer) : answer;
    if (!a || !a.content) throw new Error('Google Drive 응답에 파일 내용(content)이 없습니다');
    const j = JSON.parse(new TextDecoder('utf-8').decode(Uint8Array.from(atob(a.content), (c) => c.charCodeAt(0))));
    return { columns: ['카드', '사용자', '카드사', '끝번호', '실적목표', '상위목표', '할인목표', '할인상위', '메모'], rows: j.cards || [] };
  },
});
dash.loader('mom', {
  description: '어머님 배송 주문 시트(CSV)를 풀어 주문일·쇼핑몰·물품·금액 줄로',
  fn: ({ answer }) => {
    const a = typeof answer === 'string' ? JSON.parse(answer) : answer;
    if (!a || !a.content) throw new Error('Google Drive 응답에 파일 내용(content)이 없습니다');
    const text = new TextDecoder('utf-8').decode(Uint8Array.from(atob(a.content), (c) => c.charCodeAt(0)));
    const parse = (s) => {
      const out = []; let row = [], cell = '', q = false;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
        else if (ch === '"') q = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; }
        else cell += ch;
      }
      if (cell !== '' || row.length) { row.push(cell); out.push(row); }
      return out;
    };
    const lines = parse(text.replace(/^﻿/, ''));
    const head = (lines.shift() || []).map((h) => h.trim());
    const ix = (h) => head.indexOf(h);
    const day = (s) => {
      const m = String(s || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
      return m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : '';
    };
    const rows = lines.filter((l) => l.some((c) => String(c).trim())).map((l, i) => {
      const 주문일 = day(l[ix('주문일')]);
      return { 번호: i + 2, 월: 주문일.slice(0, 7), 주문일, 쇼핑몰: l[ix('쇼핑몰')] || '', 물품: l[ix('물품')] || '',
        금액: Number(String(l[ix('금액')] || '').replace(/[^\d-]/g, '')) || 0, 받는사람: l[ix('받는사람')] || '', 메모: l[ix('메모')] || '' };
    }).filter((r) => r.주문일);
    return { columns: ['번호', '월', '주문일', '쇼핑몰', '물품', '금액', '받는사람', '메모'], rows };
  },
});
dash.loader('fixed', {
  description: '드라이브 데이터 파일(base64)을 풀어 매달 고정 지출',
  fn: ({ answer }) => {
    const a = typeof answer === 'string' ? JSON.parse(answer) : answer;
    if (!a || !a.content) throw new Error('Google Drive 응답에 파일 내용(content)이 없습니다');
    const j = JSON.parse(new TextDecoder('utf-8').decode(Uint8Array.from(atob(a.content), (c) => c.charCodeAt(0))));
    return { columns: ['이름', '금액', '항목', '세부', '결제일', '결제수단', '시작월', '종료월'], rows: (j.fixed || []).map((f) => Object.assign({ 시작월: '', 종료월: '' }, f)) };
  },
});

/* 카드로 매달 나가는 보험·통신 중 이번 달에 아직 안 나간 것 = 지난달 금액으로 '예정' */
const gbIsEvent = (r) => r.이벤트 === 'Y';
const gbIsFix = (r) => !gbIsEvent(r) && (r.항목 === '보험' || r.항목 === '통신') && !/연간/.test(r.세부 || '');
/* 이번 달에 이미 나갔는지는 '같은 카드 + 같은 종류'로 판단 (통신은 카드별 하나로, 보험·주거는 세부까지). 가맹점 이름은 문자·알림톡·엑셀마다 달라서 쓰지 않음 */
const gbFixKey = (r) => r.카드 + '|' + r.항목 + (r.항목 === '통신' ? '' : '|' + (r.세부 || ''));
/* 카드사 알림의 '누적' 금액이 앞뒤 결제로 설명되지 않으면, 그 사이에 알림이 안 온 결제가 있다는 뜻 */
const gbHasCum = (r) => r.누적 != null && r.누적 !== '' && !isNaN(Number(r.누적));
const gbMissing = (rows) => {
  const s = rows.slice().sort((a, b) => (a.일시 < b.일시 ? -1 : a.일시 > b.일시 ? 1 : a.번호 - b.번호));
  const idx = s.map((r, k) => (gbHasCum(r) ? k : -1)).filter((k) => k >= 0);
  const out = [];
  for (let n = 1; n < idx.length; n++) {
    const a = idx[n - 1], b = idx[n], p = s[a], c = s[b];
    let between = 0;
    for (let k = a + 1; k <= b; k++) between += s[k].금액;
    const gap = Number(c.누적) - Number(p.누적) - between;
    if (gap <= 0) continue; /* 0 = 딱 맞음, 음수 = 카드사 결제기간이 새로 시작됨 */
    let added = 0; /* 같은 시각에 나중에 손으로 넣은 줄은 순서가 섞일 수 있어 따로 더함 */
    s.forEach((r, k) => { if (!gbHasCum(r) && (k <= a || k > b) && r.일시 >= p.일시 && r.일시 <= c.일시) added += r.금액; });
    if (gap - added > 0) out.push({ 금액: gap - added, 시각: c.일시 });
  }
  return out;
};
/* 카드사가 실적에서 빼는 결제 — 각 카드사 '실적상세내역'의 실적제외 목록으로 확인 (2026-11)
   삼성: 전기·가스·국민연금 같은 공과금은 제외, KT 통신요금은 인정 / 국민: KT 통신요금 자동납부는 제외
   롯데: 상품권과 KT 자동납부(통신요금·유선상품·인터넷제휴)는 제외 */
const gbExclRule = { 삼성: /한국전력|한전|예스코|도시가스|지역연금|건강보험공단|국민연금|ETAX|세외/, 국민: /통신요금/, 롯데: /상품권|통신요금|유선상품|인터넷제휴|자동납부/ };
const gbExcluded = (c, r) => r.실적제외 === 'Y' || !!(gbExclRule[c.카드사] && gbExclRule[c.카드사].test(String(r.가맹점 || '').replace(/\s/g, '')));
/* 지난달 실적을 채우면 이번 달 이 결제에서 '카드' 탭의 할인액만큼 덜 나간다 → 가계부 지출은 할인 뒤 실제 청구 금액으로 */
const gbDiscTarget = { '수경-국민': /통신요금/, '수경-삼성': /통신요금/, '남편-롯데': /인터넷제휴/ };
/* 퍼센트 결제일할인 카드: 지난달 실적 구간별로 종류마다 월 한도까지, 결제한 순서대로 할인 (카드사 앱 '받은혜택 상세' 기준, 2026-11)
   성수 삼성 iD 달달할인(자동납부 2건 이상 연결): 50만↑ 생활요금 10% 월 1.2만 · 할인점·주유·의료 5% 월 5천 · 멤버십 50% 월 5천 / 100만↑ 2.3만 · 1만 · 5천 */
const gbPctRules = {
  '남편-삼성': [
    { 혜택: '생활요금 10%', pct: 10, caps: [[1000000, 23000], [500000, 12000]], test: (r) => r.항목 === '보험' || r.세부 === '렌탈' || /SK매직|메리츠/.test(r.가맹점 || '') },
    { 혜택: '할인점·주유·의료 5%', pct: 5, caps: [[1000000, 10000], [500000, 5000]], test: (r) => r.항목 === '의료' || /주유|대형마트|할인점/.test(r.세부 || '') || /이마트|홈플러스|롯데마트|코스트코|주유소|GS칼텍스|SK에너지|S-OIL|오일뱅크/.test(r.가맹점 || '') },
    { 혜택: '멤버십 50%', pct: 50, caps: [[500000, 5000]], test: (r) => /와우|멤버십|넷플릭스|티빙|웨이브|디즈니|왓챠|스포티파이|멜론/.test(String(r.가맹점 || '').replace(/\s/g, '')) },
  ],
};
/* 계좌 고정 지출 중 그 달에 나가는 것만 ('고정지출' 탭 시작월·종료월, 예: 관리비 2027-01부터 8만원) */
const gbFixedFor = (fixed, m) => fixed.filter((f) => (!f.시작월 || m >= f.시작월) && (!f.종료월 || m <= f.종료월));
const gbPrevMonth = (m) => { const [y, mo] = m.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 2, 1)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); };
/* 계산할 달: 가계부를 시작한 2026년 9월부터 자료가 있는 달 전부 + 이번 달 (최신 달이 먼저) */
const GB_START = '2026-09';
const gbMonths = (tx, i) => [...new Set(tx.flatMap((r) => [r.월, String(r.날짜 || '').slice(0, 7)]).concat([i.이번달]))]
  .filter((m) => /^\d{4}-\d{2}$/.test(m || '') && m >= GB_START && (!i.이번달 || m <= i.이번달)).sort().reverse();
const gbIsUtil = (r) => !gbIsEvent(r) && r.항목 === '주거';
/* 고정·주거 표에 보일 이름: '메리츠화재 보험료 · 성수 삼성카드' 처럼 무엇이 어디서 나가는지 */
const gbPayName = (c) => {
  const m = /^(수경|남편)-(.+)$/.exec(c || '');
  if (!m) return c || '';
  return (m[1] === '남편' ? '성수' : '수경') + ' ' + m[2] + (/^(삼성|국민|롯데)$/.test(m[2]) ? '카드' : '');
};
/* KT 회선 상세 (2026-11 알려 준 번호) — 카드 + 가맹점 이름 + 금액으로 어느 회선인지 구분 */
const gbKtLine = (r) => {
  const s = String(r.가맹점 || '').replace(/\s/g, '');
  if (!/KT/i.test(s)) return '';
  if (r.카드 === '수경-삼성') return '93307996';
  if (r.카드 === '수경-국민') return '29637987';
  if (r.카드 === '남편-삼성') return '65007987';
  if (r.카드 === '남편-롯데') {
    if (/인터넷/.test(s)) return '인터넷';
    if (/유선/.test(s)) return '4036061';
    if (/66-/.test(s)) return '89667999'; /* 명세서 표기 **66-**99 */
    if (/65-/.test(s)) return '99657999'; /* 명세서 표기 **65-**99 */
    const a = Math.abs(Number(r.원금액 || r.금액) || 0); /* 통신요금 두 건: 18,890원 쪽 89667999, 6,400원 쪽 99657999 */
    return Math.abs(a - 18890) <= Math.abs(a - 6400) ? '89667999' : '99657999';
  }
  return '';
};
const gbFixName = (r, detail) => {
  const s = String(r.가맹점 || '').replace(/\s/g, '');
  if (r.항목 === '통신') {
    const ln = detail === false ? '' : gbKtLine(r);
    return (/KT/i.test(s) ? 'KT' : r.세부 || r.가맹점) + ' 통신비' + (ln ? ' (' + ln + ')' : '');
  }
  if (/메리츠/.test(s)) return '메리츠화재 보험료';
  if (/삼성화재/.test(s)) return '삼성화재 보험료';
  if (/연금/.test(s) || r.세부 === '국민연금') return '국민연금 보험료';
  if (/예스코/.test(s)) return '예스코 도시가스';
  if (/한국전력|한전/.test(s)) return '한전 전기요금';
  if (/ETAX|세외|수도/.test(s) || r.세부 === '수도') return '수도요금';
  return r.가맹점;
};
const gbUtilMonthly = (r) => gbIsUtil(r) && r.세부 !== '수도'; /* 수도는 두 달에 한 번이라 예정에서 뺌 */
const gbExpected = (tx, m, prev, pred = gbIsFix) => {
  if (!m || !prev) return [];
  const paid = new Set(tx.filter((r) => r.월 === m && pred(r)).map(gbFixKey));
  const g = {};
  tx.filter((r) => r.월 === prev && pred(r)).forEach((r) => {
    const k = gbFixKey(r);
    if (paid.has(k)) return;
    g[k] = g[k] || { 키: k, 카드: r.카드, 사용자: r.사용자, 가맹점: r.가맹점, 항목: r.항목, 세부: r.세부, 금액: 0 };
    g[k].금액 += r.금액;
  });
  return Object.values(g).filter((r) => r.금액 > 0);
};

/* ── 계산 ── */
dash.calc('card_month', {
  inputs: ['tx', 'cards', 'info'],
  title: '카드별 실적과 남은 금액',
  description: '월·카드별 사용액, 실적(실적제외 빼고 취소 차감), 목표까지 남은 금액과 하루에 필요한 금액',
  fn: (tx, cards, info) => {
    const i = info[0] || {};
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const sum = (a) => a.reduce((s, r) => s + r.금액, 0);
    const out = [];
    for (const m of gbMonths(tx, i)) { /* 그 전달은 지난달 할인 판단용 */
      const [y, mo] = m.split('-').map(Number);
      const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      const left = today.slice(0, 7) === m ? last - Number(today.slice(8, 10)) + 1 : 0;
      for (const c of cards) {
        const rows = tx.filter((r) => r.날짜.slice(0, 7) === m && r.카드 === c.카드); /* 카드 실적은 실제 결제한 날짜 기준 */
        const pct = /쿠팡/.test(c.메모 || '') ? Number((/(\d+(?:\.\d+)?)\s*%/.exec(c.메모) || [])[1] || 0) : 0;
        const 실적 = pct ? sum(rows.filter((r) => /쿠팡/.test(r.가맹점))) : sum(rows.filter((r) => !gbExcluded(c, r)));
        const cum = rows.filter((r) => r.누적 != null).sort((a, b) => (a.일시 < b.일시 ? -1 : 1));
        const gaps = gbMissing(rows);
        const 남은목표 = Math.max(0, c.실적목표 - 실적);
        out.push({
          월: m, 카드: c.카드, 사용자: c.사용자, 카드사: c.카드사, 끝번호: c.끝번호, 건수: rows.length,
          사용액: sum(rows), 실적, 실적목표: c.실적목표, 상위목표: c.상위목표, 할인목표: c.할인목표, 할인상위: c.할인상위,
          남은목표, 남은상위: Math.max(0, c.상위목표 - 실적), 남은일수: left, 하루필요: left > 0 && !pct ? Math.ceil(남은목표 / left) : 0,
          단계: pct ? (실적 >= c.실적목표 ? '한도 도달' : '적립 중') : !c.실적목표 ? '목표 없음' : c.상위목표 > c.실적목표 && 실적 >= c.상위목표 ? '상위 달성' : 실적 >= c.실적목표 ? '목표 달성' : '미달',
          카드사누적: cum.length ? cum[cum.length - 1].누적 : null,
          할인율: pct, 예상할인: pct ? Math.min(Math.round(Math.min(실적, c.실적목표) * pct / 100), c.할인목표 || 1e12) : 0,
          누락금액: gaps.reduce((t, g) => t + g.금액, 0), 누락시각: gaps.map((g) => g.시각.slice(5, 16).replace('-', '/')).join(', '),
        });
      }
    }
    return out;
  },
});

dash.calc('disc', {
  inputs: ['tx', 'cards', 'info', 'card_month'],
  title: '카드 할인 (지난달 실적 달성분)',
  description: "지난달 실적을 채운 카드의 할인액('카드' 탭)을 이번 달 대상 결제(KT 통신요금·인터넷제휴)에서 뺀 금액",
  fn: (tx, cards, info, card_month) => {
    const i = info[0] || {};
    const out = [];
    for (const m of gbMonths(tx, i)) {
      const pm = gbPrevMonth(m);
      for (const c of cards) {
        const rules = gbPctRules[c.카드];
        if (rules) {
          const p = card_month.find((r) => r.월 === pm && r.카드 === c.카드);
          if (!p) continue;
          /* 취소된 결제(같은 가게·같은 금액의 마이너스 줄이 있는 것, 예: 주유소 가승인)는 할인 대상에서 뺌 */
          const gone = new Set();
          tx.filter((r) => r.월 === m && r.카드 === c.카드 && r.금액 < 0).forEach((n) => {
            const p = tx.find((r) => r.월 === m && r.카드 === c.카드 && r.금액 === -n.금액 && r.가맹점 === n.가맹점 && !gone.has(r.번호));
            if (p) gone.add(p.번호);
          });
          const mine = tx.filter((r) => r.월 === m && r.카드 === c.카드 && r.금액 > 0 && !gone.has(r.번호))
            .sort((a, b) => (a.일시 < b.일시 ? -1 : a.일시 > b.일시 ? 1 : a.번호 - b.번호));
          rules.forEach((u) => {
            const cap = (u.caps.find(([need]) => p.실적 >= need) || [0, 0])[1];
            let left = cap;
            mine.filter(u.test).forEach((r) => {
              if (left <= 0) return;
              const d = Math.min(left, Math.floor(r.금액 * u.pct / 100));
              if (d <= 0) return;
              left -= d;
              out.push({ 번호: r.번호, 월: m, 카드: c.카드, 가맹점: r.가맹점, 혜택: u.혜택, 할인: d, 지난달실적: p.실적 });
            });
          });
          continue;
        }
        const re = gbDiscTarget[c.카드];
        if (!re || !(c.할인목표 > 0) || !(c.실적목표 > 0)) continue;
        const p = card_month.find((r) => r.월 === pm && r.카드 === c.카드);
        if (!p || p.실적 < c.실적목표) continue;
        let left = c.할인목표;
        tx.filter((r) => r.월 === m && r.카드 === c.카드 && r.금액 > 0 && re.test(String(r.가맹점 || '').replace(/\s/g, '')))
          .sort((a, b) => b.금액 - a.금액)
          .forEach((r) => {
            if (left <= 0) return;
            const d = Math.min(left, r.금액);
            left -= d;
            out.push({ 번호: r.번호, 월: m, 카드: c.카드, 가맹점: r.가맹점, 할인: d, 지난달실적: p.실적 });
          });
      }
    }
    return out;
  },
});

dash.calc('txn', {
  inputs: ['tx', 'disc'],
  title: '결제 내역 (할인 반영)',
  description: '카드 결제 한 건씩. 지난달 실적 할인을 받은 결제는 할인 뒤 실제 청구 금액으로 바꿈',
  fn: (tx, disc) => {
    const d = {};
    disc.forEach((x) => { d[x.번호] = (d[x.번호] || 0) + x.할인; });
    return tx.map((r) => {
      const base = d[r.번호] ? Object.assign({}, r, { 원금액: r.금액, 할인: d[r.번호], 금액: r.금액 - d[r.번호] }) : r;
      const ln = r.항목 === '통신' ? gbKtLine(base) : '';
      return ln ? Object.assign({}, base, { 상세: ln }) : base;
    });
  },
});

dash.calc('summary', {
  inputs: ['txn', 'fixed', 'info', 'card_month'],
  title: '월 지출 요약',
  description: '월별 총지출, 변동 지출(생활·외식·교통·의료), 고정 지출(계좌 + 카드 보험·통신), 사람별 카드 지출, 지난달 같은 기간 대비, 실적 미달 카드',
  fn: (tx, fixed, info, card_month) => {
    const i = info[0] || {};
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const sum = (a) => a.reduce((s, r) => s + r.금액, 0);
    const isFix = gbIsFix;
    const 계좌 = (mm, home) => sum(gbFixedFor(fixed, mm).filter((f) => (f.항목 === '주거') === home));
    return gbMonths(tx, i).map((m) => {
      const 계좌고정 = 계좌(m, false), 계좌주거 = 계좌(m, true);
      const rows = tx.filter((r) => r.월 === m);
      const 카드지출 = sum(rows);
      const 카드고정 = sum(rows.filter((r) => isFix(r)));
      const 카드주거 = sum(rows.filter(gbIsUtil));
      const 이벤트지출 = sum(rows.filter(gbIsEvent));
      const 변동지출 = 카드지출 - 카드고정 - 카드주거 - 이벤트지출;
      const 예정주거 = m === i.이번달 ? sum(gbExpected(tx, m, i.지난달, gbUtilMonthly)) : 0;
      const 예정고정 = m === i.이번달 ? sum(gbExpected(tx, m, i.지난달)) : 0;
      /* 주거·공과금 지난달 대비: 바로 전달 자료가 있을 때만 (이번 달은 아직 안 나간 '예정'까지 넣어 비교) */
      const pmU = gbPrevMonth(m);
      const 지난달주거 = tx.some((r) => r.월 === pmU) ? 계좌(pmU, true) + sum(tx.filter((r) => r.월 === pmU && gbIsUtil(r))) : null;
      const same = m === i.이번달 && today.slice(0, 7) === m
        ? sum(tx.filter((r) => r.월 === i.지난달 && !isFix(r) && !gbIsUtil(r) && !gbIsEvent(r) && Number(r.날짜.slice(8, 10)) <= Number(today.slice(8, 10))))
        : null;
      const miss = card_month.filter((r) => r.월 === m && r.단계 === '미달').sort((a, b) => b.남은목표 - a.남은목표);
      /* 지난달 대비: 이번 달은 1일~오늘과 지난달 같은 날짜까지 비교. 고정 지출(계좌·카드 보험·통신·주거)은 한 달 전체끼리 비교 */
      const 총지출 = 카드지출 + 계좌고정 + 계좌주거 + 예정고정 + 예정주거;
      const pmRows = tx.filter((r) => r.월 === pmU);
      const cut = m === i.이번달 && today.slice(0, 7) === m ? Number(today.slice(8, 10)) : 99;
      const upto = (r) => Number(r.날짜.slice(8, 10)) <= cut;
      const 지난달총 = pmRows.length ? 계좌(pmU, false) + 계좌(pmU, true) + sum(pmRows.filter((r) => isFix(r) || gbIsUtil(r))) + sum(pmRows.filter((r) => !isFix(r) && !gbIsUtil(r) && upto(r))) : null;
      const whoDelta = (u) => (pmRows.length ? sum(rows.filter((r) => r.사용자 === u)) - sum(pmRows.filter((r) => r.사용자 === u && upto(r))) : null);
      return {
        총증감: 지난달총 == null ? null : 총지출 - 지난달총, 수경증감: whoDelta('수경'), 남편증감: whoDelta('남편'),
        월: m, 카드지출, 수경: sum(rows.filter((r) => r.사용자 === '수경')), 남편: sum(rows.filter((r) => r.사용자 === '남편')),
        변동지출, 계좌고정, 카드고정, 예정고정, 고정지출: 계좌고정 + 카드고정 + 예정고정, 계좌주거, 카드주거, 예정주거, 주거공과금: 계좌주거 + 카드주거 + 예정주거, 지난달주거, 주거증감: 지난달주거 == null ? null : 계좌주거 + 카드주거 + 예정주거 - 지난달주거, 이벤트지출, 이벤트건수: rows.filter(gbIsEvent).length, 총지출: 카드지출 + 계좌고정 + 계좌주거 + 예정고정 + 예정주거, 건수: rows.length, 전월동기변동: same, 증감: same == null ? null : 변동지출 - same,
        미달카드수: miss.length, 급한카드: miss.length ? miss[0].카드 : '', 급한카드남은: miss.length ? miss[0].남은목표 : 0,
      };
    });
  },
});

/* 가계부를 시작하기 전에 산 할부 (카드 명세서로 확인). 결제월 = 카드값이 통장에서 나가는 달 */
const GB_INSTALLS = [
  { 카드: '남편-국민', 사용자: '남편', 이름: '쿠팡 6/21 할부(1,529,000원)', 월금액: 109214, 첫결제: '2026-07', 회수: 14 },
];
dash.calc('card_pay', {
  inputs: ['txn'],
  title: '카드 결제 예정 (사람·카드별)',
  description: '결제월마다 카드별로 낼 금액 = 전달 일시불 사용액(할인 반영) + 그 달에 내야 할 할부금. 할부는 결제 문자의 개월 수와 GB_INSTALLS 목록으로 나눠 잡음',
  fn: (tx) => {
    const addM = (m, n) => { const [y, mo] = m.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 1 + n, 1)); return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0'); };
    const g = {};
    const row = (P, card, u) => { const k = P + '|' + card; g[k] = g[k] || { 결제월: P, 사용월: addM(P, -1), 카드: card, 사용자: u, 사용: 0, 일시불: 0, 할부: 0, 할부내역: [] }; return g[k]; };
    tx.filter((r) => !/현금$/.test(r.카드 || '') && /^\d{4}-\d{2}$/.test(r.월 || ''))
      /* 삼성 바로알림 이용료(월 300원)는 카드 포인트로 빠져서 카드값 청구에 안 들어감 (2026-12 수경 삼성 명세서로 확인) */
      .filter((r) => !(/삼성/.test(r.카드 || '') && /바로알림/.test(r.가맹점 || '')))
      .forEach((r) => {
        /* 후불 교통비는 지출로는 탄 달에 잡지만, 카드값은 청구된 달 기준 (메모 'N월 이용분 (m/d 청구)') */
        const cm = /\((\d{1,2})\/(\d{1,2})\s*청구\)/.exec(r.메모 || '');
        /* 카드값은 실제로 결제한 날짜의 달 기준 (전기요금 1·2일 → 전달 규칙은 지출에만 적용, 카드사 청구는 결제일 그대로) */
        let useM = /^\d{4}-\d{2}/.test(r.날짜 || '') ? String(r.날짜).slice(0, 7) : r.월;
        if (cm) { const y = Number(r.월.slice(0, 4)), mo = Number(cm[1]); useM = (mo < Number(r.월.slice(5, 7)) ? y + 1 : y) + '-' + String(mo).padStart(2, '0'); }
        /* 성수 국민카드는 결제기간이 전월 2일 ~ 당월 1일 (9월 명세서 = 9/2~10/1, 12월 결제 문자 894,814원으로 확인) → 1일 결제는 전달 사용분으로 */
        const day1 = cm ? Number(cm[2]) === 1 : String(r.날짜 || '').slice(8, 10) === '01';
        if (r.카드 === '남편-국민' && day1) useM = addM(useM, -1);
        const P = addM(useM, 1);
        row(P, r.카드, r.사용자).사용 += r.금액;
        const n = Number((/(\d+)\s*개월/.exec(r.할부 || '') || [])[1] || 0);
        if (n > 1 && r.금액 > 0) {
          const per = Math.floor(r.금액 / n);
          for (let k = 0; k < n; k++) {
            const x = row(addM(P, k), r.카드, r.사용자);
            x.할부 += k === n - 1 ? r.금액 - per * (n - 1) : per;
            x.할부내역.push(r.가맹점 + ' ' + (k + 1) + '/' + n);
          }
        } else row(P, r.카드, r.사용자).일시불 += r.금액;
      });
    GB_INSTALLS.forEach((s) => {
      for (let k = 0; k < s.회수; k++) {
        const x = row(addM(s.첫결제, k), s.카드, s.사용자);
        x.할부 += s.월금액;
        x.할부내역.push(s.이름 + ' ' + (k + 1) + '/' + s.회수);
      }
    });
    return Object.values(g).map((x) => Object.assign(x, { 결제: x.일시불 + x.할부, 할부내역: x.할부내역.join(', ') }));
  },
});

dash.calc('cat_month', {
  inputs: ['txn', 'fixed', 'info'],
  title: '항목별 지출',
  description: '월·항목별 변동 지출(카드·현금)과 고정 지출(계좌 + 카드로 낸 보험·통신) 합계',
  fn: (tx, fixed, info) => {
    const i = info[0] || {};
    const out = [];
    for (const m of gbMonths(tx, i)) { /* 세 번째 달은 항목별 3개월 비교용 */
      if (m !== i.이번달 && !tx.some((r) => r.월 === m)) continue; /* 자료가 없는 달은 건너뜀 */
      const g = {};
      const add = (k, f, v) => { g[k] = g[k] || { 월: m, 항목: k, 카드: 0, 고정: 0, 합계: 0 }; g[k][f] += v; g[k].합계 += v; };
      /* 이벤트 지출이라도 경조사·세금은 자기 항목으로 따로 보이게 (2026-12 수경 요청) */
      tx.filter((r) => r.월 === m).forEach((r) => add(gbIsEvent(r) && !/^(경조사|세금)$/.test(r.항목 || '') ? '이벤트' : (r.항목 || '미분류'), gbIsFix(r) ? '고정' : '카드', r.금액));
      gbFixedFor(fixed, m).forEach((r) => add(r.항목 || '기타', '고정', r.금액));
      if (m === i.이번달) gbExpected(tx, m, i.지난달).forEach((r) => add(r.항목, '고정', r.금액));
      if (m === i.이번달) gbExpected(tx, m, i.지난달, gbUtilMonthly).forEach((r) => add(r.항목, '고정', r.금액));
      Object.values(g).sort((a, b) => b.합계 - a.합계).forEach((r) => out.push(r));
    }
    return out;
  },
});

dash.calc('cat_hist', {
  inputs: ['cat_month', 'monthly', 'fixed'],
  title: '항목별 지출 (달마다, 기간 비교용)',
  description: '최근 3개월은 항목별 지출 계산 그대로, 그보다 오래된 달은 시트의 월별 합계(카드·현금) + 계좌 고정 지출',
  fn: (cat_month, monthly, fixed) => {
    const out = cat_month.map((r) => ({ 월: r.월, 항목: r.항목, 합계: r.합계 }));
    const have = new Set(cat_month.map((r) => r.월));
    const g = {};
    const add = (m, k, v) => { const key = m + '|' + k; g[key] = g[key] || { 월: m, 항목: k, 합계: 0 }; g[key].합계 += Number(v) || 0; };
    monthly.filter((r) => r.월 && !have.has(r.월)).forEach((r) => add(r.월, r.항목 || '미분류', r.금액));
    [...new Set(Object.values(g).map((r) => r.월))].forEach((m) => gbFixedFor(fixed, m).forEach((f) => add(m, f.항목 || '기타', f.금액)));
    return out.concat(Object.values(g));
  },
});

dash.calc('cum_month', {
  inputs: ['txn', 'info'],
  title: '변동 지출 누적 (이 달 vs 전 달)',
  description: '1일부터 그날까지 쌓인 변동 지출(고정·주거·이벤트 제외). 이번 달은 오늘까지, 전 달은 말일까지',
  fn: (tx, info) => {
    const i = info[0] || {};
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const isVar = (r) => !gbIsFix(r) && !gbIsUtil(r) && !gbIsEvent(r);
    const daily = (m) => {
      const a = {};
      tx.filter((r) => r.월 === m && isVar(r)).forEach((r) => { const d = Number(String(r.날짜).slice(8, 10)); a[d] = (a[d] || 0) + r.금액; });
      return a;
    };
    const len = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).getUTCDate(); };
    const out = [];
    for (const m of gbMonths(tx, i)) {
      const pm = gbPrevMonth(m);
      const hasPm = tx.some((r) => r.월 === pm);
      const a = daily(m), b = daily(pm);
      const stop = today.slice(0, 7) === m ? Number(today.slice(8, 10)) : len(m);
      const n = Math.max(len(m), hasPm ? len(pm) : 0);
      let ca = 0, cb = 0;
      for (let d = 1; d <= n; d++) {
        ca += a[d] || 0; cb += b[d] || 0;
        out.push({ 월: m, 일: d, 이번: d <= stop && d <= len(m) ? ca : null, 지난: hasPm && d <= len(pm) ? cb : null });
      }
    }
    return out;
  },
});

dash.calc('fixed_month', {
  inputs: ['txn', 'fixed', 'info'],
  title: '고정 지출 내역',
  description: '매달 계좌로 나가는 고정 지출과, 카드로 나간 보험료·통신비(카드·가맹점별 합계)',
  fn: (tx, fixed, info) => {
    const i = info[0] || {};
    const out = [];
    for (const m of gbMonths(tx, i)) {
      gbFixedFor(fixed, m).filter((f) => f.항목 !== '주거').forEach((f) => out.push({ 키: m + '|계좌|' + f.이름, 월: m, 이름: f.이름, 항목: f.항목, 세부: f.세부, 결제수단: f.결제수단 || '계좌', 금액: f.금액 }));
      const g = {};
      tx.filter((r) => r.월 === m && gbIsFix(r)).forEach((r) => {
        const nm = gbFixName(r);
        const k = m + '|' + r.카드 + '|' + nm;
        g[k] = g[k] || { 키: k, 월: m, 이름: nm, 항목: r.항목, 세부: r.세부, 결제수단: gbPayName(r.카드), 금액: 0 };
        g[k].금액 += r.금액;
      });
      Object.values(g).sort((a, b) => b.금액 - a.금액).forEach((r) => out.push(r));
      if (m === i.이번달) gbExpected(tx, m, i.지난달).sort((a, b) => b.금액 - a.금액).forEach((r) => out.push({ 키: m + '|예정|' + r.키, 월: m, 이름: gbFixName(r, false) + ' (예정)', 항목: r.항목, 세부: r.세부, 결제수단: gbPayName(r.카드), 금액: r.금액 }));
    }
    return out;
  },
});

dash.calc('util_month', {
  inputs: ['txn', 'fixed', 'info'],
  title: '주거·공과금 내역',
  description: '계좌로 내는 관리비 + 카드로 낸 전기·가스·수도 (이번 달 아직 안 나간 전기·가스는 지난달 금액으로 예정)',
  fn: (tx, fixed, info) => {
    const i = info[0] || {};
    const out = [];
    for (const m of gbMonths(tx, i)) {
      gbFixedFor(fixed, m).filter((f) => f.항목 === '주거').forEach((f) => out.push({ 키: m + '|계좌|' + f.이름, 월: m, 이름: f.이름, 세부: f.세부, 결제수단: f.결제수단 || '계좌', 금액: f.금액 }));
      const g = {};
      tx.filter((r) => r.월 === m && gbIsUtil(r)).forEach((r) => {
        const nm = gbFixName(r);
        const k = m + '|' + r.카드 + '|' + nm;
        g[k] = g[k] || { 키: k, 월: m, 이름: nm, 세부: r.세부, 결제수단: gbPayName(r.카드), 금액: 0 };
        g[k].금액 += r.금액;
      });
      Object.values(g).sort((a, b) => b.금액 - a.금액).forEach((r) => out.push(r));
      if (m === i.이번달) gbExpected(tx, m, i.지난달, gbUtilMonthly).forEach((r) => out.push({ 키: m + '|예정|' + r.키, 월: m, 이름: gbFixName(r, false) + ' (예정)', 세부: r.세부, 결제수단: gbPayName(r.카드), 금액: r.금액 }));
    }
    return out;
  },
});

dash.calc('event_month', {
  inputs: ['txn'],
  title: '이벤트 지출',
  description: '그 달에만 크게 나간 지출 (이벤트로 표시한 것, 1년에 한 번 내는 것)과 메모',
  fn: (tx) => tx.filter((r) => r.이벤트 === 'Y').sort((a, b) => b.금액 - a.금액)
    .map((r) => ({ 번호: r.번호, 월: r.월, 날짜: r.날짜, 일시: r.일시, 가맹점: r.가맹점, 카드: r.카드, 금액: r.금액, 메모: r.메모 || '' })),
});

dash.calc('mom_sum', {
  inputs: ['mom'],
  title: '어머님께 보낸 것 (월별)',
  description: '어머님 배송 주문의 달마다 합계와 건수',
  fn: (mom) => {
    const g = {};
    mom.forEach((r) => { g[r.월] = g[r.월] || { 월: r.월, 합계: 0, 건수: 0 }; g[r.월].합계 += r.금액; g[r.월].건수 += 1; });
    return Object.values(g).sort((a, b) => (a.월 < b.월 ? 1 : -1));
  },
});

dash.calc('trend', {
  inputs: ['monthly', 'fixed'],
  title: '월별 지출 추이',
  description: '최근 12개월 월별 카드 결제 합계와 고정 지출',
  fn: (monthly, fixed) => {
    const 고정 = (m) => gbFixedFor(fixed, m).reduce((s, r) => s + r.금액, 0);
    const g = {};
    monthly.forEach((r) => { g[r.월] = (g[r.월] || 0) + r.금액; });
    return Object.keys(g).sort().map((m) => ({ 월: m, 카드: g[m], 고정: 고정(m), 합계: g[m] + 고정(m) }));
  },
});

/* ── 공통 도우미 ── */
window.gb = {
  num: (v) => (v == null || isNaN(v) ? '—' : d3.format(',')(Math.round(v))),
  man: (v) => (v % 10000 === 0 ? v / 10000 + '만' : d3.format(',')(v)),
  tick: (v) => (v >= 10000 ? d3.format(',')(Math.round(v / 1000) / 10) + '만' : d3.format(',')(v)),
  month: () => {
    const i = dash.data('info');
    if (i.status !== 'ok' || !i.data.length) return null;
    const v = dash.params().view;
    if (/^\d{4}-\d{2}$/.test(v || '')) return v; /* 기간 칸에서 고른 달 (예: 2026-09) */
    if (v === 'prev2') {
      const [y, mo] = String(i.data[0].지난달).split('-').map(Number);
      const t = new Date(Date.UTC(y, mo - 2, 1));
      return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0');
    }
    return v === 'prev' ? i.data[0].지난달 : i.data[0].이번달;
  },
  row: (id, m) => {
    const d = dash.data(id);
    return d.status === 'ok' ? d.data.find((r) => r.월 === m) || null : null;
  },
  status: (...ids) => {
    const s = ids.map((id) => dash.data(id).status);
    if (s.some((x) => x === 'error' || x === 'connect' || x === 'declined' || x === 'missing')) return 'error';
    return s.every((x) => x === 'ok') ? 'ok' : 'loading';
  },
  fail: (el) => {
    const d = document.createElement('div');
    d.className = 'gb-fail';
    d.append(document.createElement('i'), '불러오지 못했어요');
    el.replaceChildren(d);
  },
  tip: (box) => {
    let t = box.querySelector('.gb-tip');
    if (!t) { t = document.createElement('div'); t.className = 'gb-tip'; t.hidden = true; box.append(t); }
    return t;
  },
  showTip: (box, t, lines, x, y) => {
    t.replaceChildren();
    const k = document.createElement('div'); k.className = 'k'; k.textContent = lines[0]; t.append(k);
    lines.slice(1).forEach(([color, name, val]) => {
      const r = document.createElement('div'); r.className = 'r';
      if (color) { const s = document.createElement('i'); s.className = 'gb-sw'; s.style.background = color; r.append(s); }
      r.append(name + ' ' + val);
      t.append(r);
    });
    t.hidden = false;
    const bw = box.clientWidth, tw = t.offsetWidth;
    t.style.left = Math.max(0, Math.min(bw - tw, x - tw / 2)) + 'px';
    t.style.top = Math.max(0, y - t.offsetHeight - 8) + 'px';
  },
  muted: () => getComputedStyle(document.documentElement).getPropertyValue('--cds-chart-muted').trim() || '#bbb',
};

/* ── 기간 선택, 새로고침, 검색 ── */
document.querySelectorAll('.gb-view').forEach((sel) => {
  sel.addEventListener('change', () => dash.setParams({ view: sel.value }));
});
document.querySelectorAll('.gb-refresh').forEach((b) => {
  b.addEventListener('click', () => ['info', 'tx', 'monthly', 'cards', 'fixed'].forEach((id) => dash.refresh(id)));
});
window.gbQuery = '';
document.querySelectorAll('.gb-search').forEach((inp) => {
  inp.addEventListener('input', () => { window.gbQuery = inp.value.trim(); dash.draw('txrows'); });
});
dash.onData(() => {
  document.querySelectorAll('.gb-view').forEach((sel) => { sel.value = dash.params().view || 'cur'; });
  document.querySelectorAll('.gb-sw-0').forEach((s) => { s.style.background = dash.colors[0]; });
  document.querySelectorAll('.gb-sw-1').forEach((s) => { s.style.background = dash.colors[1]; });
  document.querySelectorAll('.gb-sw-m').forEach((s) => { s.style.background = gb.muted(); });
});

/* ── 머리글과 숫자 ── */
dash.draw('m_label', (el) => {
  const m = gb.month();
  el.textContent = m ? m.slice(0, 4) + '년 ' + Number(m.slice(5, 7)) + '월' : '—';
  /* '지난달'이라고 적힌 곳은 실제 월 이름으로 (예: 12월을 보고 있으면 '11월') */
  const before = (ym) => { const [y, mo] = String(ym).split('-').map(Number); const t = new Date(Date.UTC(y, mo - 2, 1)); return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0'); };
  const ml = (ym) => Number(String(ym).slice(5, 7)) + '월';
  if (m) document.querySelectorAll('.gb-pm').forEach((s) => { s.textContent = ml(before(m)); });
  /* 기간 고르기 칸: 자료가 있는 달 전부 (2026년 9월부터), 이번 달이 맨 위 */
  const i = dash.data('info'), t = dash.data('tx');
  if (i.status === 'ok' && i.data[0] && i.data[0].이번달) {
    const cur = i.data[0].이번달;
    const have = t.status === 'ok' ? t.data.map((r) => r.월) : [i.data[0].지난달, before(i.data[0].지난달 || cur)];
    const months = [...new Set(have.concat([cur]))].filter((x) => /^\d{4}-\d{2}$/.test(x || '') && x >= '2026-09' && x <= cur).sort().reverse();
    const yl = (x) => (x.slice(0, 4) !== cur.slice(0, 4) ? x.slice(2, 4) + '년 ' : '') + ml(x);
    const view = dash.params().view || 'cur';
    const legacy = { prev: i.data[0].지난달, prev2: before(i.data[0].지난달 || cur) };
    const want = view === 'cur' ? 'cur' : legacy[view] ? (legacy[view] === cur ? 'cur' : legacy[view]) : view;
    document.querySelectorAll('.gb-view').forEach((sel) => {
      sel.replaceChildren(...months.map((x) => { const o = document.createElement('option'); o.value = x === cur ? 'cur' : x; o.textContent = x === cur ? yl(x) + ' (이번 달)' : yl(x); return o; }));
      sel.value = want;
    });
  }
});
const tileField = (name, field, signed) => dash.draw(name, (el) => {
  const m = gb.month();
  const r = m ? gb.row('summary', m) : null;
  if (m) el.dataset.where = '월=' + m;
  el.classList.remove('gb-up', 'gb-down');
  if (!r || r[field] == null) { el.textContent = '—'; return; }
  const v = r[field];
  el.textContent = signed && v > 0 ? '+' + gb.num(v) : gb.num(v);
  if (signed && v > 0) el.classList.add('gb-up');
  if (signed && v < 0) el.classList.add('gb-down');
});
tileField('t_total', '총지출');
tileField('t_card', '변동지출');
tileField('t_fixed', '고정지출');
tileField('t_fixed_acct', '계좌고정');
tileField('t_fixed_card', '카드고정');
tileField('t_fixed_exp', '예정고정');
tileField('t_util', '주거공과금');
tileField('t_util_acct', '계좌주거');
tileField('t_util_card', '카드주거');
tileField('t_util_exp', '예정주거');
tileField('t_util_prev', '지난달주거');
tileField('t_util_delta', '주거증감', true);
tileField('fixed_total', '고정지출');
tileField('util_total', '주거공과금');
tileField('t_event', '이벤트지출');
tileField('t_event_n', '이벤트건수');
tileField('event_total', '이벤트지출');
tileField('t_su', '수경');
tileField('t_hu', '남편');
tileField('t_delta', '증감', true);
tileField('t_total_delta', '총증감', true);
/* 칸마다 큰 숫자 오른쪽에 '지난달 ○○원' (지난달 한 달 전체 금액) */
const prevField = (name, field) => dash.draw(name, (el) => {
  const m = gb.month();
  if (!m) { el.textContent = '—'; return; }
  const [y, mo] = m.split('-').map(Number);
  const t = new Date(Date.UTC(y, mo - 2, 1));
  const pm = t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0');
  el.dataset.where = '월=' + pm;
  const lab = el.parentElement && el.parentElement.querySelector('.gb-pm');
  if (lab) lab.textContent = Number(pm.slice(5, 7)) + '월';
  const r = gb.row('summary', pm);
  el.textContent = r && r[field] != null ? gb.num(r[field]) : '—';
});
prevField('p_total', '총지출');
prevField('p_fixed', '고정지출');
prevField('p_card', '변동지출');
prevField('p_util', '주거공과금');
prevField('p_event', '이벤트지출');
prevField('p_hu', '남편');
prevField('p_su', '수경');
tileField('t_su_delta', '수경증감', true);
tileField('t_hu_delta', '남편증감', true);
/* 카드 결제 합계: 고른 달의 수경·성수 카드 합계와 카드별 금액. 이번 달을 보고 있으면 '이번 달에 낼 금액(지난달 사용분)'도 한 줄 */
const gbNextMon = (m) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? 1 : mo + 1; };
const gbPrevYm = (m) => { const [y, mo] = m.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 2, 1)); return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0'); };
dash.draw('pay_label', (el) => {
  const m = gb.month();
  el.textContent = m ? Number(m.slice(5, 7)) + '월 사용분 → ' + gbNextMon(m) + '월 결제' : '—';
});
dash.draw('paybox', (el) => {
  const d = dash.data('card_pay');
  const m = gb.month();
  if (d.status !== 'ok' || !m) { el.replaceChildren(); return; }
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const who = [['수경', '수경'], ['남편', '성수']];
  /* 고른 달(사용월 m)의 카드값은 다음 달(P)에 나간다: P 결제 = m 일시불 + P에 내야 할 할부 */
  const [yy, mm] = m.split('-').map(Number);
  const P = mm === 12 ? (yy + 1) + '-01' : yy + '-' + String(mm + 1).padStart(2, '0');
  const sumOf = (pay, u) => d.data.filter((r) => r.결제월 === pay && r.사용자 === u).reduce((s, r) => s + r.결제, 0);
  const wrap = mk('div', 'gb-pay2');
  who.forEach(([u, name]) => {
    const mine = d.data.filter((r) => r.결제월 === P && r.사용자 === u && r.결제 !== 0).sort((a, b) => (a.카드 < b.카드 ? -1 : 1));
    const box = mk('div', '');
    box.append(mk('p', 'gb-tile-label', name + ' 카드 (' + gbNextMon(m) + '월 결제)'));
    const n = mk('p', 'gb-tile-num');
    n.append(mk('b', '', gb.num(sumOf(P, u))), mk('span', 'gb-unit', '원'));
    box.append(n, mk('p', 'gb-tile-sub', mine.length ? mine.map((r) => String(r.카드).split('-')[1] + ' ' + gb.num(r.결제) + (r.할부 ? ' (할부 ' + gb.num(r.할부) + ' 포함)' : '')).join(' · ') : '결제할 금액 없음'));
    const inst = mine.filter((r) => r.할부내역).map((r) => r.할부내역).join(', ');
    if (inst) box.append(mk('p', 'gb-tile-sub', '할부: ' + inst));
    wrap.append(box);
  });
  const i = dash.data('info');
  const cur = i.status === 'ok' && i.data[0] ? i.data[0].이번달 : '';
  const out = [wrap];
  if (m === cur) {
    const pm = gbPrevYm(m);
    const line = mk('p', 'gb-tile-sub gb-pay-now');
    line.append('이번 달(' + Number(m.slice(5, 7)) + '월)에 낼 카드값 (' + Number(pm.slice(5, 7)) + '월 사용분 + 할부): 수경 ', mk('b', '', gb.num(sumOf(m, '수경')) + '원'), ' · 성수 ', mk('b', '', gb.num(sumOf(m, '남편')) + '원'));
    out.push(line);
  }
  el.replaceChildren(...out);
});
tileField('h_miss', '미달카드수');
tileField('h_left', '급한카드남은');
dash.draw('h_card', (el) => {
  const m = gb.month();
  const r = m ? gb.row('summary', m) : null;
  if (m) el.dataset.where = '월=' + m;
  el.textContent = r && r.급한카드 ? r.급한카드 : '—';
});
dash.draw('h_switch', () => {
  const m = gb.month();
  const r = m ? gb.row('summary', m) : null;
  const allOk = !!r && r.미달카드수 === 0;
  document.querySelectorAll('.gb-hl-miss').forEach((p) => { p.hidden = allOk; });
  document.querySelectorAll('.gb-hl-ok').forEach((p) => { p.hidden = !allOk; });
  const cm = dash.data('card_month');
  const gap = !!m && cm.status === 'ok' && cm.data.some((x) => x.월 === m && x.누락금액 > 0);
  document.querySelectorAll('.gb-hl-gap:not(.gb-hl-phone):not(.gb-hl-auto)').forEach((p) => { p.hidden = !gap; });
  const stale = window.gbStalePhones ? window.gbStalePhones().length > 0 : false;
  document.querySelectorAll('.gb-hl-phone').forEach((p) => { p.hidden = !stale; });
});
/* 폰 알림 끊김 경고: 폰마다 마지막 알림이 이 시간보다 오래되면 맨 위에 경고 */
const gbPhoneHours = 48;
const gbPhones = [['수경', '수경수신'], ['성수', '남편수신']];
window.gbStalePhones = () => {
  const i = dash.data('info');
  if (i.status !== 'ok' || !i.data[0]) return [];
  return gbPhones.map(([name, f]) => ({ name, last: String(i.data[0][f] || '') }))
    .filter((p) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(p.last))
    .map((p) => Object.assign(p, { hours: (Date.now() - new Date(p.last.replace(' ', 'T') + ':00+09:00').getTime()) / 3600e3 }))
    .filter((p) => p.hours > gbPhoneHours);
};
const lastPhone = (name, f) => dash.draw(name, (el) => {
  const i = dash.data('info');
  const v = i.status === 'ok' && i.data[0] ? String(i.data[0][f] || '') : '';
  el.textContent = v ? v.slice(5, 16).replace('-', '/') : '기록 없음';
});
lastPhone('last_su', '수경수신');
lastPhone('last_hu', '남편수신');
dash.draw('phone_warn', (el) => {
  const s = gbStalePhones();
  el.textContent = s.length ? s.map((p) => p.name + ' 폰에서 ' + Math.floor(p.hours / 24) + '일 넘게 알림이 없어요 (마지막 ' + p.last.slice(5, 16).replace('-', '/') + ').').join(' ') : '—';
});
/* 자동결제 빠짐 경고: 지난 달(또는 고른 지난 달)에, 그 전달엔 나갔던 카드 자동결제(전기·가스·통신·보험·연금)가 안 보이면 알려 줌.
   자동결제는 결제 알림이 안 오는 경우가 있어서 (예: 2026-11-30 수경 삼성 한전 53,130원). 이번 달은 '(예정)'으로 따로 보여 주므로 지나간 달만 봄 */
dash.draw('auto_warn', (el) => {
  const i = dash.data('info'), t = dash.data('tx');
  const box = el.closest('.gb-hl-auto');
  if (i.status !== 'ok' || t.status !== 'ok' || !i.data[0]) { el.textContent = '—'; if (box) box.hidden = true; return; }
  const cur = i.data[0].이번달;
  const sel = gb.month();
  const m = !sel || sel === cur ? i.data[0].지난달 : sel;
  const pm = m ? gbPrevMonth(m) : '';
  const tx = t.data;
  const auto = (r) => gbIsFix(r) || gbUtilMonthly(r);
  const miss = m && m >= GB_START && pm >= GB_START && tx.some((r) => r.월 === pm) ? gbExpected(tx, m, pm, auto) : [];
  if (box) box.hidden = !miss.length;
  if (!miss.length) { el.textContent = '—'; return; }
  el.textContent = Number(m.slice(5, 7)) + '월에 매달 나가던 자동결제가 안 보여요: '
    + miss.map((r) => gbFixName(r, false) + '(' + gbPayName(r.카드) + ', ' + Number(pm.slice(5, 7)) + '월 ' + gb.num(r.금액) + '원)').join(' · ')
    + '. 자동결제는 알림이 안 올 때가 있어요. 카드사 이용내역을 확인해 시트 \'거래\' 탭에 한 줄 추가해 주세요.';
});
dash.draw('updated', (el) => {
  const i = dash.data('info');
  el.textContent = i.status === 'ok' && i.data[0] ? i.data[0].갱신시각 : '—';
});

/* ── KT 실적 카드 6장 ── */
dash.draw('kt', (el) => {
  const st = gb.status('card_month', 'info');
  if (st === 'error') { el.classList.remove('dash-skeleton'); gb.fail(el); return; }
  if (st !== 'ok') { el.replaceChildren(); el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const m = gb.month();
  const cur = !dash.params().view || dash.params().view === 'cur';
  const rows = dash.data('card_month').data.filter((r) => r.월 === m)
    .sort((a, b) => (a.실적목표 ? 0 : 1) - (b.실적목표 ? 0 : 1));
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  el.replaceChildren(...rows.map((r) => {
    const box = mk('div', 'gb-kt-item');
    const name = mk('div', 'gb-kt-name', r.카드);
    const badge = mk('span', 'gb-kt-badge ' + (r.단계 === '미달' ? 'miss' : r.단계 === '목표 없음' ? '' : 'ok'), r.단계 === '목표 없음' ? '조건 없음' : r.단계);
    name.append(badge);
    const num = mk('div', 'gb-kt-num', gb.num(r.사용액) + '원');
    num.append(mk('small', '', '사용' + (r.건수 ? ' · ' + r.건수 + '건' : '')));
    const perf = mk('div', 'gb-kt-perf');
    perf.append(r.할인율 ? '적립 대상(쿠팡·쿠팡이츠) ' : '실적 ', mk('b', '', gb.num(r.실적) + '원'));
    const top = Math.max(r.상위목표, r.실적목표, r.실적, 1) * 1.08;
    const bar = mk('div', 'gb-bar');
    const fill = mk('div', 'gb-bar-fill');
    fill.style.width = Math.min(100, Math.max(0, (r.실적 / top) * 100)) + '%';
    fill.style.background = r.단계 === '미달' || r.단계 === '적립 중' ? dash.colors[0] : 'var(--color-ok)';
    bar.append(fill);
    [r.실적목표, r.상위목표].filter((v, k, a) => v > 0 && a.indexOf(v) === k).forEach((v) => {
      const mark = mk('div', 'gb-bar-mark');
      mark.style.left = (v / top) * 100 + '%';
      mark.append(mk('span', '', gb.man(v)));
      bar.append(mark);
    });
    const line = mk('div', 'gb-kt-line');
    const B = (t) => mk('b', '', t);
    if (r.할인율) {
      line.append('쿠팡·쿠팡이츠 ' + r.할인율 + '% 쿠팡 포인트 · 다음 달 적립 예상 ', B(gb.num(r.예상할인) + '원'));
      if (r.단계 === '적립 중') line.append(' · 한도(' + gb.man(r.실적목표) + ')까지 ' + gb.num(r.남은목표) + '원');
      else line.append(' · 한도 도달, 이후 쿠팡은 다른 카드로');
    } else if (r.단계 === '목표 없음') line.append('할인 실적 조건이 없는 카드');
    else if (r.단계 === '미달') {
      line.append(gb.man(r.실적목표) + '까지 ', B(gb.num(r.남은목표) + '원'));
      if (cur && r.남은일수 > 0) line.append(' · 남은 ' + r.남은일수 + '일, 하루 ', B(gb.num(r.하루필요) + '원'));
      if (!cur) line.append(' 부족');
    } else if (r.단계 === '목표 달성' && r.상위목표 > r.실적목표) {
      line.append(gb.man(r.실적목표) + ' 달성' + (r.할인목표 ? ' (할인 ' + gb.num(r.할인목표) + '원)' : '') + ' · ' + gb.man(r.상위목표) + '까지 ', B(gb.num(r.남은상위) + '원'));
    } else {
      const d = r.단계 === '상위 달성' ? r.할인상위 : r.할인목표;
      line.append((r.단계 === '상위 달성' ? gb.man(r.상위목표) : gb.man(r.실적목표)) + ' 달성' + (d ? ' · 다음 달 할인 ' + (r.할인상위 > 0 ? '최대 ' : '') + gb.num(d) + '원' : ''));
    }
    box.append(name, num, perf, bar, line);
    if (r.사용액 !== r.실적) box.append(mk('div', 'gb-kt-line', r.할인율 ? '쿠팡 외 ' + gb.num(r.사용액 - r.실적) + '원은 적립 대상 아님' : '실적 제외 ' + gb.num(r.사용액 - r.실적) + '원 (카드사 기준)'));
    const dsc = dash.data('disc');
    const myDisc = dsc.status === 'ok' ? dsc.data.filter((x) => x.월 === m && x.카드 === r.카드) : [];
    if (myDisc.length) {
      const dl = mk('div', 'gb-kt-line');
      dl.append('이번 달 할인 ', B('−' + gb.num(myDisc.reduce((t, x) => t + x.할인, 0)) + '원'), ' 받음 (지난달 실적 달성 · ' + [...new Set(myDisc.map((x) => x.혜택 ? x.혜택 + ' ' + gb.num(myDisc.filter((y) => y.혜택 === x.혜택).reduce((t, y) => t + y.할인, 0)) + '원' : x.가맹점))].join(', ') + ') · 지출 합계엔 할인 뒤 금액으로 반영');
      box.append(dl);
    }
    if (r.카드사누적 != null) box.append(mk('div', 'gb-kt-line', '카드사 알림 누적 ' + gb.num(r.카드사누적) + '원 (결제기간 기준, 참고)'));
    if (r.누락금액 > 0) {
      const w = mk('div', 'gb-kt-line gb-kt-warn');
      w.append('⚠ 알림이 안 온 결제가 있는 것 같아요: 약 ', B(gb.num(r.누락금액) + '원'), ' (' + r.누락시각 + ' 무렵) · 카드사 이용내역을 확인해 시트 \'거래\' 탭에 한 줄 추가해 주세요');
      box.append(w);
    }
    return box;
  }));
});

/* ── 항목별 막대 ── */
dash.draw('cats', (el) => {
  const st = gb.status('cat_month', 'info');
  if (st === 'error') { el.classList.remove('dash-skeleton'); gb.fail(el); return; }
  if (st !== 'ok') { el.replaceChildren(); el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const m = gb.month();
  const rows = dash.data('cat_month').data.filter((r) => r.월 === m);
  el.replaceChildren();
  const W = Math.max(260, el.clientWidth), rowH = 30, H = rows.length * rowH + 8;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
  const measure = (cls, s) => { const t = svg.append('text').attr('class', cls).text(s); const w = t.node().getComputedTextLength(); t.remove(); return w; };
  const lw = d3.max(rows, (r) => measure('gb-lbl', r.항목)) || 30;
  const vw = d3.max(rows, (r) => measure('gb-val', gb.num(r.합계))) || 40;
  const x = d3.scaleLinear([0, d3.max(rows, (r) => r.합계) || 1], [lw + 10, W - vw - 8]);
  const muted = gb.muted();
  const g = svg.selectAll('g').data(rows).join('g').attr('transform', (r, k) => `translate(0,${k * rowH + 4})`);
  g.append('text').attr('class', 'gb-lbl').attr('x', lw).attr('y', 15).attr('text-anchor', 'end').text((r) => r.항목);
  g.append('rect').attr('x', x(0)).attr('y', 5).attr('height', 14).attr('rx', 3).attr('width', (r) => Math.max(0, x(r.카드) - x(0))).attr('fill', dash.colors[0]);
  g.append('rect').attr('x', (r) => x(r.카드)).attr('y', 5).attr('height', 14).attr('rx', 3).attr('width', (r) => Math.max(0, x(r.합계) - x(r.카드))).attr('fill', muted);
  g.append('text').attr('class', 'gb-val').attr('x', (r) => x(r.합계) + 6).attr('y', 16).text((r) => gb.num(r.합계));
  const tip = gb.tip(el);
  g.append('rect').attr('x', 0).attr('y', 0).attr('width', W).attr('height', rowH).attr('fill', 'transparent')
    .on('mousemove', (ev, r) => {
      const [px, py] = d3.pointer(ev, el);
      gb.showTip(el, tip, [r.항목, [dash.colors[0], '카드', gb.num(r.카드) + '원'], [muted, '고정', gb.num(r.고정) + '원'], [null, '합계', gb.num(r.합계) + '원']], px, py);
    })
    .on('mouseleave', () => { tip.hidden = true; });
});

/* ── 변동 지출 누적선: 이 달 vs 전 달 ── */
dash.draw('days', (el) => {
  const st = gb.status('cum_month', 'info');
  if (st === 'error') { el.classList.remove('dash-skeleton'); gb.fail(el); return; }
  if (st !== 'ok') { el.replaceChildren(); el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const m = gb.month();
  const rows = dash.data('cum_month').data.filter((r) => r.월 === m);
  el.replaceChildren();
  const W = Math.max(260, el.clientWidth), H = 220, mt = 12, mb = 22, mr = 52;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
  const y = d3.scaleLinear([0, d3.max(rows, (r) => Math.max(r.이번 || 0, r.지난 || 0)) || 10000], [H - mb, mt]).nice();
  const ticks = y.ticks(4);
  const t0 = svg.append('text').attr('class', 'gb-tick').text(gb.tick(ticks[ticks.length - 1]));
  const ml = t0.node().getComputedTextLength() + 8; t0.remove();
  const nDays = d3.max(rows, (r) => r.일) || 31;
  const x = d3.scaleLinear([1, nDays], [ml, W - mr]);
  svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', ml).attr('x2', W - mr).attr('y1', (v) => y(v)).attr('y2', (v) => y(v)).attr('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text').attr('class', 'gb-tick').attr('x', ml - 6).attr('y', (v) => y(v) + 4).attr('text-anchor', 'end').text(gb.tick);
  const xt = [1, 10, 20, nDays].filter((v, k, a) => a.indexOf(v) === k);
  svg.append('g').selectAll('text').data(xt).join('text').attr('class', 'gb-tick').attr('x', (d) => x(d)).attr('y', H - 6).attr('text-anchor', 'middle').text((d) => d + '일');
  const muted = gb.muted();
  const line = (k) => d3.line().defined((r) => r[k] != null).x((r) => x(r.일)).y((r) => y(r[k]));
  svg.append('path').datum(rows).attr('d', line('지난')).attr('fill', 'none').attr('stroke', muted).attr('stroke-width', 2).attr('stroke-dasharray', '5 4');
  svg.append('path').datum(rows).attr('d', line('이번')).attr('fill', 'none').attr('stroke', dash.colors[0]).attr('stroke-width', 2.5);
  const endOf = (k) => rows.filter((r) => r[k] != null).pop();
  const ec = endOf('이번'), ep = endOf('지난');
  if (ec) {
    svg.append('circle').attr('cx', x(ec.일)).attr('cy', y(ec.이번)).attr('r', 4).attr('fill', dash.colors[0]);
    svg.append('text').attr('class', 'gb-val').attr('x', x(ec.일) + 7).attr('y', y(ec.이번) + 4).text(gb.tick(ec.이번));
  }
  if (ep && (!ec || ep.일 !== ec.일 || Math.abs(y(ep.지난) - y(ec.이번)) > 14)) {
    svg.append('text').attr('class', 'gb-val').attr('x', x(ep.일) + 7).attr('y', y(ep.지난) + 4).text(gb.tick(ep.지난));
  }
  const tip = gb.tip(el);
  const guide = svg.append('line').attr('y1', mt).attr('y2', H - mb).attr('stroke', 'var(--cds-chart-reference)').attr('visibility', 'hidden');
  svg.append('rect').attr('x', ml).attr('y', mt).attr('width', Math.max(0, W - mr - ml)).attr('height', H - mb - mt).attr('fill', 'transparent')
    .on('mousemove', (ev) => {
      const [sx] = d3.pointer(ev, svg.node());
      const d = Math.max(1, Math.min(nDays, Math.round(x.invert(sx))));
      const r = rows.find((q) => q.일 === d);
      if (!r) return;
      guide.attr('x1', x(d)).attr('x2', x(d)).attr('visibility', 'visible');
      const lines = [d + '일까지', [dash.colors[0], '이 달', r.이번 == null ? '—' : gb.num(r.이번) + '원'], [muted, '전 달', r.지난 == null ? '—' : gb.num(r.지난) + '원']];
      if (r.이번 != null && r.지난 != null) lines.push([null, '차이', (r.이번 - r.지난 > 0 ? '+' : '') + gb.num(r.이번 - r.지난) + '원']);
      const [px, py] = d3.pointer(ev, el);
      gb.showTip(el, tip, lines, px, py);
    })
    .on('mouseleave', () => { tip.hidden = true; guide.attr('visibility', 'hidden'); });
});

/* ── 항목 골라 기간(From~To) 비교 ── */
const gbAllMonths = () => {
  const d = dash.data('cat_hist');
  return d.status === 'ok' ? [...new Set(d.data.map((r) => r.월))].sort() : [];
};
const gbAddMon = (m, n) => {
  const [y, mo] = m.split('-').map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + n, 1));
  return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0');
};
/* From 을 고르면 To 는 From 부터 3개월째(자료가 있는 달까지)로 자동 */
const gbAutoTo = (from, all) => all.filter((m) => m >= from && m <= gbAddMon(from, 2)).pop() || from;
window.gbRange = null;
const gbRangeGet = () => {
  const all = gbAllMonths();
  if (!all.length) return { from: '', to: '' };
  let r = window.gbRange;
  if (!r) { try { r = JSON.parse(localStorage.getItem('gb-cat-range') || 'null'); } catch (e) { r = null; } }
  if (!r || !all.includes(r.from)) r = { from: all[Math.max(0, all.length - 3)], to: all[all.length - 1] };
  if (!all.includes(r.to) || r.to < r.from) r.to = gbAutoTo(r.from, all);
  window.gbRange = r;
  return r;
};
const gbRangeSet = (r) => {
  window.gbRange = r;
  try { localStorage.setItem('gb-cat-range', JSON.stringify(r)); } catch (e) { /* 저장이 안 되는 환경이면 이번에만 기억 */ }
};
const gbCmpMonths = () => { const r = gbRangeGet(); return gbAllMonths().filter((m) => m >= r.from && m <= r.to); };
/* 같은 색, 오래된 달일수록 옅게 */
const gbCmpColors = (n) => Array.from({ length: n }, (_, k) => (n === 1 ? 1 : 0.3 + 0.7 * (k / (n - 1))));
const gbMonLabel = (m) => (m.slice(5, 7) === '01' ? m.slice(2, 4) + '년 ' : '') + Number(m.slice(5, 7)) + '월';
dash.draw('catrange', (el) => {
  const all = gbAllMonths();
  if (!all.length) { el.replaceChildren(); return; }
  const r = gbRangeGet();
  const mkSel = (label, value, opts, onChange) => {
    const wrap = document.createElement('label');
    wrap.className = 'gb-range-f';
    const s = document.createElement('select');
    s.className = 'dash-select';
    opts.forEach((m) => { const o = document.createElement('option'); o.value = m; o.textContent = m.slice(0, 4) + '년 ' + Number(m.slice(5, 7)) + '월'; s.append(o); });
    s.value = value;
    s.addEventListener('change', () => onChange(s.value));
    wrap.append(label, s);
    return wrap;
  };
  const redraw = () => ['catrange', 'catpick', 'catlegend', 'catcmp'].forEach((n) => dash.draw(n));
  el.replaceChildren(
    mkSel('From', r.from, all, (v) => { gbRangeSet({ from: v, to: gbAutoTo(v, all) }); redraw(); }),
    mkSel('To', r.to, all.filter((m) => m >= r.from), (v) => { gbRangeSet({ from: r.from, to: v }); redraw(); }),
  );
});
window.gbCatSel = null;
const gbLoadSel = () => {
  if (window.gbCatSel) return window.gbCatSel;
  let s = null;
  try { s = JSON.parse(localStorage.getItem('gb-cat-sel') || 'null'); } catch (e) { s = null; }
  if (!Array.isArray(s)) {
    const d = dash.data('cat_hist');
    const ms = gbCmpMonths();
    const last = ms[ms.length - 1];
    s = d.status === 'ok' ? d.data.filter((r) => r.월 === last).sort((a, b) => b.합계 - a.합계).slice(0, 3).map((r) => r.항목) : [];
    if (!s.length) return s;
  }
  window.gbCatSel = s;
  return s;
};
const gbSaveSel = (s) => {
  window.gbCatSel = s;
  try { localStorage.setItem('gb-cat-sel', JSON.stringify(s)); } catch (e) { /* 저장이 안 되는 환경이면 이번에만 기억 */ }
};
dash.draw('catpick', (el) => {
  const d = dash.data('cat_hist');
  if (d.status !== 'ok') { el.replaceChildren(); return; }
  const ms = gbCmpMonths();
  const tot = {};
  d.data.filter((r) => ms.includes(r.월)).forEach((r) => { tot[r.항목] = (tot[r.항목] || 0) + r.합계; });
  const cats = Object.keys(tot).sort((a, b) => tot[b] - tot[a]);
  const sel = gbLoadSel();
  el.replaceChildren(...cats.map((c) => {
    const lab = document.createElement('label');
    lab.className = 'gb-pick' + (sel.includes(c) ? ' on' : '');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = sel.includes(c);
    cb.addEventListener('change', () => {
      const cur = gbLoadSel().filter((x) => x !== c);
      if (cb.checked) cur.push(c);
      gbSaveSel(cur);
      lab.classList.toggle('on', cb.checked);
      dash.draw('catcmp');
    });
    lab.append(cb, c);
    return lab;
  }));
});
dash.draw('catlegend', (el) => {
  const ms = gbCmpMonths();
  const cols = gbCmpColors(ms.length);
  el.replaceChildren(...ms.map((m, k) => {
    const s = document.createElement('span');
    const sw = document.createElement('i');
    sw.className = 'gb-sw';
    sw.style.background = dash.colors[0];
    sw.style.opacity = cols[k];
    s.append(sw, gbMonLabel(m) + (m === gbAllMonths().slice(-1)[0] ? ' (오늘까지)' : ''));
    return s;
  }));
});
dash.draw('catcmp', (el) => {
  const d = dash.data('cat_hist');
  if (d.status === 'error') { gb.fail(el); return; }
  if (d.status !== 'ok') { el.replaceChildren(); return; }
  const ms = gbCmpMonths();
  const sel = gbLoadSel();
  const val = (c, m) => { const r = d.data.find((q) => q.월 === m && q.항목 === c); return r ? r.합계 : 0; };
  el.replaceChildren();
  if (!sel.length) {
    const p = document.createElement('div');
    p.className = 'gb-empty-note';
    p.textContent = '위에서 항목을 하나 이상 체크해 주세요.';
    el.append(p);
    return;
  }
  const cols = gbCmpColors(ms.length);
  const W = Math.max(260, el.clientWidth), barH = 12, gap = 3, groupH = ms.length * (barH + gap) + 16;
  const H = sel.length * groupH + 4;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
  const measure = (cls, s) => { const t = svg.append('text').attr('class', cls).text(s); const w = t.node().getComputedTextLength(); t.remove(); return w; };
  const lw = d3.max(sel, (c) => measure('gb-lbl', c)) || 30;
  const all = sel.flatMap((c) => ms.map((m) => val(c, m)));
  const vw = d3.max(all, (v) => measure('gb-val', gb.num(v))) || 40;
  const x = d3.scaleLinear([0, d3.max(all) || 1], [lw + 10, W - vw - 8]);
  const tip = gb.tip(el);
  sel.forEach((c, gi) => {
    const g = svg.append('g').attr('transform', `translate(0,${gi * groupH + 4})`);
    g.append('text').attr('class', 'gb-lbl').attr('x', lw).attr('y', (ms.length * (barH + gap)) / 2 + 3).attr('text-anchor', 'end').text(c);
    ms.forEach((m, k) => {
      const v = val(c, m), yy = k * (barH + gap);
      g.append('rect').attr('x', x(0)).attr('y', yy).attr('height', barH).attr('rx', 2).attr('width', Math.max(v > 0 ? 1 : 0, x(Math.max(0, v)) - x(0))).attr('fill', dash.colors[0]).attr('fill-opacity', cols[k]);
      g.append('text').attr('class', 'gb-val').attr('x', x(Math.max(0, v)) + 6).attr('y', yy + barH - 2).text(gb.num(v));
    });
    g.append('rect').attr('x', 0).attr('y', -2).attr('width', W).attr('height', groupH - 8).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [px, py] = d3.pointer(ev, el);
        gb.showTip(el, tip, [c, ...ms.map((m) => [dash.colors[0], gbMonLabel(m), gb.num(val(c, m)) + '원'])], px, py);
      })
      .on('mouseleave', () => { tip.hidden = true; });
  });
});

/* ── 월별 추이 ── */
dash.draw('trend', (el) => {
  const st = gb.status('trend');
  if (st === 'error') { el.classList.remove('dash-skeleton'); gb.fail(el); return; }
  if (st !== 'ok') { el.replaceChildren(); el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const rows = dash.data('trend').data;
  el.replaceChildren();
  const W = Math.max(260, el.clientWidth), H = 220, mt = 8, mb = 22, mr = 4;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
  const y = d3.scaleLinear([0, d3.max(rows, (r) => r.합계) || 10000], [H - mb, mt]).nice();
  const ticks = y.ticks(4);
  const t0 = svg.append('text').attr('class', 'gb-tick').text(gb.tick(ticks[ticks.length - 1]));
  const ml = t0.node().getComputedTextLength() + 8; t0.remove();
  const x = d3.scaleBand(rows.map((r) => r.월), [ml, W - mr]).padding(0.3);
  svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', ml).attr('x2', W - mr).attr('y1', (v) => y(v)).attr('y2', (v) => y(v)).attr('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text').attr('class', 'gb-tick').attr('x', ml - 6).attr('y', (v) => y(v) + 4).attr('text-anchor', 'end').text(gb.tick);
  const bw = Math.min(32, x.bandwidth()), off = (x.bandwidth() - bw) / 2;
  const muted = gb.muted();
  const g = svg.append('g').selectAll('g').data(rows).join('g');
  g.append('rect').attr('x', (r) => x(r.월) + off).attr('width', bw).attr('y', (r) => y(r.카드)).attr('height', (r) => y(0) - y(r.카드)).attr('fill', dash.colors[0]);
  g.append('rect').attr('x', (r) => x(r.월) + off).attr('width', bw).attr('y', (r) => y(r.합계)).attr('height', (r) => y(r.카드) - y(r.합계)).attr('fill', muted);
  svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'gb-tick').attr('x', (r) => x(r.월) + x.bandwidth() / 2).attr('y', H - 6).attr('text-anchor', 'middle').text((r) => Number(r.월.slice(5, 7)) + '월');
  const tip = gb.tip(el);
  g.append('rect').attr('x', (r) => x(r.월)).attr('width', x.step()).attr('y', mt).attr('height', H - mb - mt).attr('fill', 'transparent')
    .on('mousemove', (ev, r) => {
      const [px, py] = d3.pointer(ev, el);
      gb.showTip(el, tip, [r.월.slice(0, 4) + '년 ' + Number(r.월.slice(5, 7)) + '월', [dash.colors[0], '카드', gb.num(r.카드) + '원'], [muted, '고정', gb.num(r.고정) + '원'], [null, '합계', gb.num(r.합계) + '원']], px, py);
    })
    .on('mouseleave', () => { tip.hidden = true; });
});

/* ── 표 ── */
/* 결제 한 건 메모: 적힌 메모 + ✎ (누르면 폰 화면에서 메모를 적어 시트 '거래' 탭 메모 칸에 저장)
   주소의 비밀값은 코드에 넣지 않고, 이 기기에 저장된 연결 정보로 만든다 */
const gbMemoUrl = () => window.gbApp.link('memo');
const gbMemoCell = (r) => {
  const c = document.createElement('td');
  c.className = 'gb-memo';
  if (r.메모) { const s = document.createElement('span'); s.textContent = r.메모; c.append(s, ' '); }
  const a = document.createElement('a');
  a.href = gbMemoUrl() + '&row=' + encodeURIComponent(r.번호) + '&t=' + encodeURIComponent(String(r.일시).slice(0, 16));
  a.target = '_blank';
  a.rel = 'noopener';
  a.className = 'gb-memo-btn';
  a.textContent = r.메모 ? '✎' : '✎ 고치기';
  a.title = r.구분 === '현금' ? '제목·항목·메모 고치기' : '항목·메모 고치기';
  c.append(a);
  return c;
};
/* 항목 칸: 미분류면 눌러서 바로 항목을 고를 수 있게 (✎와 같은 화면) */
const gbCatCell = (r) => {
  const c = document.createElement('td');
  if (r.항목 !== '미분류') { c.textContent = r.항목; return c; }
  c.className = 'uncat';
  const a = document.createElement('a');
  a.href = gbMemoUrl() + '&row=' + encodeURIComponent(r.번호) + '&t=' + encodeURIComponent(String(r.일시).slice(0, 16));
  a.target = '_blank';
  a.rel = 'noopener';
  a.style.color = 'inherit';
  a.textContent = '미분류 ✎';
  a.title = '항목 고르기';
  c.append(a);
  return c;
};
dash.draw('txrows', (el) => {
  const d = dash.data('txn');
  const m = gb.month();
  if (d.status !== 'ok' || !m) { el.replaceChildren(); return; }
  const q = (window.gbQuery || '').toLowerCase();
  const rows = d.data.filter((r) => r.월 === m)
    .filter((r) => !q || [r.가맹점, r.카드, r.항목, r.세부, r.사용자, r.메모 || ''].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (a.일시 < b.일시 ? 1 : a.일시 > b.일시 ? -1 : b.번호 - a.번호));
  el.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = String(r.번호);
    const td = (t, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = t; return c; };
    tr.append(td(r.일시), td(r.카드), td(r.가맹점 + (r.상세 ? ' · ' + r.상세 : '') + (r.할인 ? ' (원래 ' + gb.num(r.원금액) + '원, 할인 −' + gb.num(r.할인) + ')' : '')), gbCatCell(r), td(r.세부, 'w'), td(r.구분, 'w'), gbMemoCell(r), td(gb.num(r.금액), 'n' + (r.금액 < 0 ? ' neg' : '')));
    return tr;
  }));
});
const momField = (name, field) => dash.draw(name, (el) => {
  const m = gb.month();
  const d = dash.data('mom_sum');
  if (d.status !== 'ok' || !m) { el.textContent = '—'; return; }
  el.dataset.where = '월=' + m;
  const r = d.data.find((x) => x.월 === m);
  el.textContent = gb.num(r ? r[field] : 0);
});
momField('mom_total', '합계');
momField('mom_n', '건수');
dash.draw('momrows', (el) => {
  const d = dash.data('mom');
  const m = gb.month();
  if (d.status !== 'ok' || !m) { el.replaceChildren(); return; }
  const rows = d.data.filter((r) => r.월 === m).sort((a, b) => (a.주문일 < b.주문일 ? 1 : -1));
  if (!rows.length) {
    const tr = document.createElement('tr'); const c = document.createElement('td'); c.colSpan = 4; c.className = 'gb-empty'; c.textContent = '이 달에 적힌 주문이 아직 없어요'; tr.append(c); el.replaceChildren(tr); return;
  }
  el.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = r.번호;
    const td = (t, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = t; return c; };
    tr.append(td(r.주문일.slice(5), 'w'), td(r.물품 + (r.메모 ? ' · ' + r.메모 : '')), td(r.쇼핑몰, 'w'), td(gb.num(r.금액), 'n'));
    return tr;
  }));
});
dash.draw('eventrows', (el) => {
  const d = dash.data('event_month');
  const m = gb.month();
  if (d.status !== 'ok' || !m) { el.replaceChildren(); return; }
  const rows = d.data.filter((r) => r.월 === m);
  if (!rows.length) {
    const tr = document.createElement('tr'); const c = document.createElement('td'); c.colSpan = 5; c.className = 'gb-empty'; c.textContent = '이 달에는 이벤트 지출이 없어요'; tr.append(c); el.replaceChildren(tr); return;
  }
  el.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = r.번호;
    const td = (t, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = t; return c; };
    const nm = td(r.가맹점 + ' ');
    const a = document.createElement('a');
    a.href = gbMemoUrl() + '&row=' + encodeURIComponent(r.번호) + '&t=' + encodeURIComponent(String(r.일시 || '').slice(0, 16));
    a.target = '_blank';
    a.rel = 'noopener';
    a.className = 'gb-memo-btn';
    a.textContent = '✎';
    a.title = '제목·메모 고치기';
    nm.append(a);
    tr.append(td(r.날짜.slice(5), 'w'), nm, td(r.메모 || '—'), td(r.카드, 'w'), td(gb.num(r.금액), 'n'));
    return tr;
  }));
});
dash.draw('utilrows', (el) => {
  const d = dash.data('util_month');
  const m = gb.month();
  if (d.status !== 'ok' || !m) { el.replaceChildren(); return; }
  el.replaceChildren(...d.data.filter((r) => r.월 === m).map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = r.키;
    const td = (t, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = t; return c; };
    const nm = td(r.이름); const pay = document.createElement('span'); pay.className = 'gb-pay'; pay.textContent = ' · ' + r.결제수단; nm.append(pay);
    tr.append(nm, td(r.세부), td(gb.num(r.금액), 'n'));
    return tr;
  }));
});
dash.draw('fixedrows', (el) => {
  const d = dash.data('fixed_month');
  const m = gb.month();
  if (d.status !== 'ok' || !m) { el.replaceChildren(); return; }
  el.replaceChildren(...d.data.filter((r) => r.월 === m).map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = r.키;
    const td = (t, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = t; return c; };
    const nm = td(r.이름); const pay = document.createElement('span'); pay.className = 'gb-pay'; pay.textContent = ' · ' + r.결제수단; nm.append(pay);
    tr.append(nm, td(r.항목), td(r.세부, 'w'), td(gb.num(r.금액), 'n'));
    return tr;
  }));
});
