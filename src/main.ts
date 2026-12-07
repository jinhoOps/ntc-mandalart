import './style.css';
import html2canvas from 'html2canvas';

type Mode = 'full' | 'mini';
type ThemeId = 'default' | 'notebook' | 'grid' | 'diary' | 'blossom' | 'minimal';
type FontId = 'pretendard' | 'gaegu' | 'gamja' | 'jua' | 'batang';
type CharId = 'kkumdori' | 'landers' | 'none';

const THEME_IDS = new Set<ThemeId>(['default', 'notebook', 'grid', 'diary', 'blossom', 'minimal']);
const FONT_IDS = new Set<FontId>(['pretendard', 'gaegu', 'gamja', 'jua', 'batang']);
const CHAR_IDS = new Set<CharId>(['kkumdori', 'landers', 'none']);

const THEME_DEFAULT_FONT: Record<ThemeId, FontId> = {
  default: 'pretendard',
  notebook: 'gaegu',
  grid: 'jua',
  diary: 'batang',
  blossom: 'gamja',
  minimal: 'pretendard',
};

const THEME_DEFAULT_CHAR: Partial<Record<ThemeId, CharId>> = {
  default: 'kkumdori',
  notebook: 'landers',
};

const FONT_CSS_NAME: Record<FontId, string> = {
  pretendard: 'Pretendard',
  gaegu: 'Gaegu',
  gamja: 'Gamja Flower',
  jua: 'Jua',
  batang: 'Gowun Batang',
};

interface ChartState {
  v: 1;
  mode: Mode;
  theme: ThemeId;
  font: FontId;
  char: CharId;
  name: string;
  keyword: string;
  /** full[block][cell], 블록·셀 모두 0~8 (4가 가운데) */
  full: string[][];
  mini: { core: string; subs: string[]; acts: string[][] };
  updatedAt: number;
}

const KEY = 'ntc-mandalart-2027';
const BAK = `${KEY}.bak`;
const UNDO = `${KEY}.undo`;

const grid = (r: number, c: number) => Array.from({ length: r }, () => Array<string>(c).fill(''));
const empty = (): ChartState => ({
  v: 1,
  mode: 'full',
  theme: 'default',
  font: 'pretendard',
  char: 'kkumdori',
  name: '',
  keyword: '',
  full: grid(9, 9),
  mini: { core: '', subs: Array<string>(4).fill(''), acts: grid(4, 4) },
  updatedAt: 0,
});

const str = (x: unknown) => (typeof x === 'string' ? x : '');
const strGrid = (x: unknown, r: number, c: number) =>
  Array.from({ length: r }, (_, i) =>
    Array.from({ length: c }, (_, j) => str(Array.isArray(x) && Array.isArray(x[i]) ? x[i][j] : '')),
  );

/** 저장본·백업 파일 모양이 조금 달라도 깨지지 않게 정리 */
function normalize(raw: unknown): ChartState {
  const o = (raw ?? {}) as Record<string, any>;
  const m = (o.mini ?? {}) as Record<string, any>;
  const theme = THEME_IDS.has(o.theme) ? (o.theme as ThemeId) : 'default';
  const font = FONT_IDS.has(o.font) ? (o.font as FontId) : 'pretendard';
  const char: CharId = CHAR_IDS.has(o.char)
    ? (o.char as CharId)
    : o.showChars === false
      ? 'none'
      : 'kkumdori';
  return {
    v: 1,
    mode: o.mode === 'mini' ? 'mini' : 'full',
    theme,
    font,
    char,
    name: str(o.name),
    keyword: str(o.keyword),
    full: strGrid(o.full, 9, 9),
    mini: {
      core: str(m.core),
      subs: Array.from({ length: 4 }, (_, i) => str(Array.isArray(m.subs) ? m.subs[i] : '')),
      acts: strGrid(m.acts, 4, 4),
    },
    updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : 0,
  };
}

// ---------- 저장소 ----------
let storageOk = true;

function readKey(k: string): ChartState | null {
  try {
    const s = localStorage.getItem(k);
    return s ? normalize(JSON.parse(s)) : null;
  } catch {
    return null;
  }
}

function load(): ChartState {
  const main = readKey(KEY);
  if (main) {
    // 세션 시작 시점의 정상 저장본을 백업으로 남겨 둔다
    try { localStorage.setItem(BAK, JSON.stringify(main)); } catch { /* noop */ }
    return main;
  }
  return readKey(BAK) ?? empty();
}

let state = load();

// ---------- DOM ----------
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const toolbarEl = $('.toolbar');
const statusEl = $('#status');
const statusBottomEl = $('#status-bottom');
const statusRowEl = $('#status-row');
const undoBtn = $('#btn-undo') as HTMLButtonElement;
const themeBtn = $('#btn-theme') as HTMLButtonElement;
const themePanel = $('#panel-theme');
const moreBtn = $('#btn-more') as HTMLButtonElement;

let lastStatusBad = false;

function syncStatusVisibility() {
  statusRowEl.classList.toggle('important', lastStatusBad || !undoBtn.hidden);
}

function setStatus(msg: string, bad = false) {
  lastStatusBad = bad;
  statusEl.textContent = msg;
  statusEl.classList.toggle('bad', bad);
  statusBottomEl.textContent = msg;
  statusBottomEl.classList.toggle('bad', bad);
  syncStatusVisibility();
}

function save() {
  state.updatedAt = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageOk = true;
    setStatus(`✓ 이 브라우저에 자동 저장됨 · ${new Date(state.updatedAt).toLocaleTimeString('ko-KR')}`);
  } catch {
    storageOk = false;
    setStatus('⚠ 저장 실패! 백업 파일이나 이미지로 꼭 저장해 주세요', true);
  }
}

// 브라우저가 저장소를 임의로 비우지 않도록 요청
navigator.storage?.persist?.().catch(() => undefined);

// ---------- 키 ↔ 값 ----------
function getVal(key: string): string {
  const p = key.split(':');
  switch (p[0]) {
    case 'kw': return state.keyword;
    case 'name': return state.name;
    case 'f': return state.full[+p[1]][+p[2]];
    case 'm':
      if (p[1] === 'core') return state.mini.core;
      if (p[1] === 's') return state.mini.subs[+p[2]];
      return state.mini.acts[+p[2]][+p[3]];
  }
  return '';
}

function setVal(key: string, v: string) {
  const p = key.split(':');
  switch (p[0]) {
    case 'kw': state.keyword = v; break;
    case 'name': state.name = v; break;
    case 'f': state.full[+p[1]][+p[2]] = v; break;
    case 'm':
      if (p[1] === 'core') state.mini.core = v;
      else if (p[1] === 's') state.mini.subs[+p[2]] = v;
      else state.mini.acts[+p[2]][+p[3]] = v;
  }
}

function el(tag: string, cls = '', attrs: Record<string, string> = {}) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

/** 글자 수와 셀 높이에 맞춰 폰트를 조절하고 세로 가운데 정렬 */
function fit(ta: HTMLTextAreaElement) {
  const len = ta.value.length;
  let em = len <= 6 ? 1 : len <= 14 ? 0.88 : len <= 26 ? 0.76 : 0.66;
  ta.style.fontSize = `${em}em`;
  ta.style.height = 'auto';

  const parent = ta.parentElement;
  let max = 0;
  if (parent) {
    const cs = getComputedStyle(parent);
    max = Math.max(0, parent.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
  }
  if (ta.value && max > 0) {
    while (ta.scrollHeight > max && em > 0.58) {
      em = Math.max(0.58, +(em - 0.08).toFixed(2));
      ta.style.fontSize = `${em}em`;
      ta.style.height = 'auto';
    }
  }
  ta.style.height = `${Math.min(ta.scrollHeight, max > 0 ? max : ta.scrollHeight)}px`;
}

function cell(key: string, cls: string, placeholder = '') {
  const wrap = el('div', `cell ${cls}`);
  const ta = el('textarea', '', { 'data-key': key, rows: '1', maxlength: '60', spellcheck: 'false' }) as HTMLTextAreaElement;
  if (placeholder) ta.placeholder = placeholder;
  ta.value = getVal(key);
  wrap.append(ta);
  return wrap;
}

const subNo = (b: number) => (b < 4 ? b + 1 : b); // 블록 0~8(4 제외) → 세부목표 1~8

function buildFull() {
  const root = $('#board-full');
  root.innerHTML = '';
  for (let b = 0; b < 9; b++) {
    const blk = el('div', `block${b === 4 ? ' core' : ''}`);
    for (let c = 0; c < 9; c++) {
      // 바깥 블록의 가운데 칸 = 가운데 블록의 해당 세부목표 (같은 키로 연동)
      const key = c === 4 && b !== 4 ? `f:4:${b}` : `f:${b}:${c}`;
      let cls = '';
      let ph = '';
      if (b === 4 && c === 4) { cls = 'pink'; ph = '핵심 목표'; }
      else if (b === 4) { cls = 'yellow'; ph = `세부 목표 ${subNo(c)}`; }
      else if (c === 4) { cls = 'yellow'; ph = `세부 목표 ${subNo(b)}`; }
      blk.append(cell(key, cls, ph));
    }
    root.append(blk);
  }
}

function miniBlock(area: string, quadKeys: string[], quadCls: string, quadPh: string[], diaKey: string, diaCls: string, diaPh: string) {
  const blk = el('div', `mblock ${area === 'c' ? 'core' : ''}`);
  blk.style.gridArea = area;
  quadKeys.forEach((k, i) => blk.append(cell(k, `${quadCls} q${i}`, quadPh[i] ?? '')));
  const dia = el('div', `diamond ${diaCls}`);
  const inner = el('div', 'diamond-in');
  inner.append(cell(diaKey, 'dcell', diaPh));
  dia.append(inner);
  blk.append(dia);
  return blk;
}

function buildMini() {
  const root = $('#board-mini');
  root.innerHTML = '';
  const areas = ['a', 'b', 'd', 'e']; // 좌상, 우상, 좌하, 우하
  root.append(
    miniBlock('c', [0, 1, 2, 3].map((i) => `m:s:${i}`), 'yellow', [1, 2, 3, 4].map((n) => `세부 목표 ${n}`), 'm:core', 'pink', '핵심 목표'),
  );
  areas.forEach((a, k) =>
    root.append(miniBlock(a, [0, 1, 2, 3].map((i) => `m:a:${k}:${i}`), '', [], `m:s:${k}`, 'yellow', `세부 목표 ${k + 1}`)),
  );
}

function fitAll() {
  requestAnimationFrame(() => document.querySelectorAll<HTMLTextAreaElement>('.cell textarea').forEach(fit));
}

function applyTheme() {
  document.body.dataset.theme = state.theme;
  document.body.dataset.font = state.font;
  document.body.dataset.char = state.char;

  document.querySelectorAll<HTMLButtonElement>('.theme-chip').forEach((btn) => {
    const on = btn.dataset.theme === state.theme;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-checked', String(on));
  });
  document.querySelectorAll<HTMLButtonElement>('.font-chip').forEach((btn) => {
    const on = btn.dataset.font === state.font;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-checked', String(on));
  });
  document.querySelectorAll<HTMLButtonElement>('.char-chip').forEach((btn) => {
    const on = btn.dataset.char === state.char;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-checked', String(on));
  });

  fitAll();
  document.fonts?.load(`16px "${FONT_CSS_NAME[state.font]}"`).then(fitAll).catch(() => undefined);
}

function applyMode() {
  document.body.dataset.mode = state.mode;
  document.querySelectorAll<HTMLButtonElement>('.tab').forEach((t) => {
    const on = t.dataset.mode === state.mode;
    t.classList.toggle('on', on);
    t.setAttribute('aria-selected', String(on));
  });
  fitAll();
}

function render() {
  ($('#keyword') as HTMLInputElement).value = state.keyword;
  ($('#name') as HTMLInputElement).value = state.name;
  buildFull();
  buildMini();
  applyTheme();
  applyMode();
}

// ---------- 입력 ----------
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement | HTMLTextAreaElement;
  const key = t.dataset?.key;
  if (!key) return;
  setVal(key, t.value);
  // 같은 키(연동 칸) 동기화
  document.querySelectorAll<HTMLTextAreaElement>(`[data-key="${key}"]`).forEach((o) => {
    if (o !== t) o.value = t.value;
    if (o instanceof HTMLTextAreaElement) fit(o);
  });
  save();
});

// 떠날 때·탭 숨길 때 한 번 더 저장
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });

// 다른 탭에서 수정하면 이 탭도 최신으로 맞춰서 덮어쓰기 사고 방지
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return;
  try {
    state = normalize(JSON.parse(e.newValue));
    render();
    setStatus('↻ 다른 탭에서 수정한 내용으로 갱신됨');
  } catch { /* noop */ }
});

let resizeTimer = 0;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(fitAll, 120); });

// ---------- 툴바 · 테마 ----------
function setThemePanelOpen(open: boolean) {
  themePanel.hidden = !open;
  themeBtn.classList.toggle('on', open);
  themeBtn.setAttribute('aria-expanded', String(open));
}

function setMoreOpen(open: boolean) {
  toolbarEl.classList.toggle('more-open', open);
  moreBtn.classList.toggle('on', open);
  moreBtn.setAttribute('aria-expanded', String(open));
}

function setDualLabel(btn: HTMLElement, fullText: string, shortText: string) {
  const full = btn.querySelector('.lbl-full');
  const short = btn.querySelector('.lbl-short');
  if (full) full.textContent = fullText;
  if (short) short.textContent = shortText;
}

themeBtn.addEventListener('click', () => {
  const open = themePanel.hidden;
  setThemePanelOpen(open);
  if (open) setMoreOpen(false);
});

moreBtn.addEventListener('click', () => {
  const open = !toolbarEl.classList.contains('more-open');
  setMoreOpen(open);
  if (open) setThemePanelOpen(false);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    setThemePanelOpen(false);
    setMoreOpen(false);
  }
});

document.querySelectorAll<HTMLButtonElement>('.theme-chip').forEach((btn) =>
  btn.addEventListener('click', () => {
    const id = btn.dataset.theme as ThemeId;
    if (!THEME_IDS.has(id)) return;
    state.theme = id;
    state.font = THEME_DEFAULT_FONT[id];
    const defaultChar = THEME_DEFAULT_CHAR[id];
    if (defaultChar) state.char = defaultChar;
    applyTheme();
    save();
  }),
);

document.querySelectorAll<HTMLButtonElement>('.font-chip').forEach((btn) =>
  btn.addEventListener('click', () => {
    const id = btn.dataset.font as FontId;
    if (!FONT_IDS.has(id)) return;
    state.font = id;
    applyTheme();
    save();
  }),
);

document.querySelectorAll<HTMLButtonElement>('.char-chip').forEach((btn) =>
  btn.addEventListener('click', () => {
    const id = btn.dataset.char as CharId;
    if (!CHAR_IDS.has(id)) return;
    state.char = id;
    applyTheme();
    save();
  }),
);

document.querySelectorAll<HTMLButtonElement>('.tab').forEach((t) =>
  t.addEventListener('click', () => {
    state.mode = t.dataset.mode === 'mini' ? 'mini' : 'full';
    applyMode();
    save();
  }),
);

$('#btn-zoom').addEventListener('click', (e) => {
  const on = document.body.classList.toggle('zoom');
  setDualLabel(e.currentTarget as HTMLButtonElement, on ? '화면에 맞추기' : '크게 보기', on ? '맞춤' : '확대');
  fitAll();
});

const fileName = (ext: string) => `만다라트_2027_${(state.name || 'NTC').replace(/[^\p{L}\p{N}_-]/gu, '')}.${ext}`;

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('#btn-export').addEventListener('click', () => {
  download(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), fileName('json'));
});

$('#file-import').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  try {
    const next = normalize(JSON.parse(await f.text()));
    if (!confirm('지금 작성 중인 내용을 백업 파일 내용으로 바꿀까요?')) return;
    stashUndo();
    state = next;
    render();
    save();
  } catch {
    alert('백업 파일을 읽지 못했어요. 이 페이지에서 받은 .json 파일인지 확인해 주세요.');
  }
});

$('#btn-print').addEventListener('click', () => window.print());

function stashUndo() {
  try { localStorage.setItem(UNDO, JSON.stringify(state)); } catch { /* noop */ }
  undoBtn.hidden = false;
  syncStatusVisibility();
}

$('#btn-reset').addEventListener('click', () => {
  const label = state.mode === 'full' ? '81칸' : '21칸';
  if (!confirm(`${label} 차트 내용을 모두 지울까요? (바로 되돌리기 가능)`)) return;
  stashUndo();
  const e = empty();
  if (state.mode === 'full') state.full = e.full;
  else state.mini = e.mini;
  render();
  save();
});

undoBtn.addEventListener('click', () => {
  const prev = readKey(UNDO);
  if (!prev) return;
  state = { ...prev, mode: state.mode };
  render();
  save();
  undoBtn.hidden = true;
  syncStatusVisibility();
});

// ---------- PNG 저장 (배경 투명 캐릭터 변환 포함) ----------
const charPngCache = new Map<string, string>();

function stripWhiteBg(img: HTMLImageElement): string | null {
  const key = img.currentSrc || img.src;
  const cached = charPngCache.get(key);
  if (cached) return cached;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) return null;
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const bg = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const isNearWhite = (idx: number) => {
      const p = idx * 4;
      const r = d[p];
      const g = d[p + 1];
      const b = d[p + 2];
      const a = d[p + 3];
      if (a === 0) return true;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      return min >= 232 && (max - min) <= 22;
    };

    const push = (idx: number) => {
      if (bg[idx] || !isNearWhite(idx)) return;
      bg[idx] = 1;
      queue[tail++] = idx;
    };

    for (let x = 0; x < w; x++) {
      push(x);
      push((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y++) {
      push(y * w);
      push(y * w + (w - 1));
    }

    while (head < tail) {
      const idx = queue[head++];
      d[idx * 4 + 3] = 0;
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) push(idx - 1);
      if (x + 1 < w) push(idx + 1);
      if (y > 0) push(idx - w);
      if (y + 1 < h) push(idx + w);
    }

    // 경계 1px 안티앨리어싱 부드럽게 정리
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (bg[idx]) continue;
        if (bg[idx - 1] || bg[idx + 1] || bg[idx - w] || bg[idx + w]) {
          const p = idx * 4;
          const r = d[p];
          const g = d[p + 1];
          const b = d[p + 2];
          const min = Math.min(r, g, b);
          const max = Math.max(r, g, b);
          if (min >= 195 && (max - min) <= 30) {
            const lum = (r + g + b) / 3;
            const scale = Math.max(0, Math.min(1, (245 - lum) / 50));
            d[p + 3] = Math.round(d[p + 3] * scale);
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const out = c.toDataURL('image/png');
    charPngCache.set(key, out);
    return out;
  } catch {
    return null;
  }
}

$('#btn-png').addEventListener('click', async (e) => {
  const btn = e.currentTarget as HTMLButtonElement;
  btn.disabled = true;
  setDualLabel(btn, '만드는 중…', '저장중…');
  try {
    await document.fonts?.ready;
    await document.fonts?.load(`16px "${FONT_CSS_NAME[state.font]}"`).catch(() => undefined);

    const charUrls = new Map<string, string>();
    if (state.char === 'kkumdori') {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('#capture .char-pink, #capture .char-ufo, #capture .char-small'));
      await Promise.all(imgs.map((img) => img.decode?.().catch(() => undefined)));
      for (const img of imgs) {
        const transparent = stripWhiteBg(img);
        if (transparent) charUrls.set(img.className, transparent);
      }
    }

    const target = $('#capture');
    const bg = getComputedStyle(target).backgroundColor || '#ffffff';
    const canvas = await html2canvas(target, {
      scale: 2,
      backgroundColor: bg,
      useCORS: true,
      width: target.scrollWidth,
      windowWidth: Math.max(document.documentElement.clientWidth, target.scrollWidth),
      onclone: (doc) => {
        doc.querySelectorAll<HTMLImageElement>('#capture img[class^="char-"]').forEach((img) => {
          const url = charUrls.get(img.className);
          if (url) {
            img.src = url;
            img.style.mixBlendMode = 'normal';
          }
        });
        // html2canvas는 textarea/input 줄바꿈 렌더링이 약해서 div로 바꿔 찍는다
        doc.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('#capture textarea, #capture input').forEach((f) => {
          const d = doc.createElement('div');
          d.className = `${f.className} as-text`;
          d.textContent = f.value;
          d.style.fontSize = f.style.fontSize;
          f.replaceWith(d);
        });
      },
    });
    canvas.toBlob((b) => b && download(b, fileName('png')), 'image/png');
  } catch (err) {
    console.error(err);
    alert('이미지 저장에 실패했어요. 인쇄/PDF를 이용해 주세요.');
  } finally {
    btn.disabled = false;
    setDualLabel(btn, '이미지 저장', '저장');
  }
});

// ---------- 시작 ----------
render();
if (!storageOk) setStatus('⚠ 저장 실패', true);
else setStatus(state.updatedAt
  ? `✓ 저장된 내용 불러옴 · ${new Date(state.updatedAt).toLocaleString('ko-KR')}`
  : '✓ 입력하면 이 브라우저에 자동 저장돼요');
try { localStorage.setItem(`${KEY}.probe`, '1'); localStorage.removeItem(`${KEY}.probe`); }
catch { storageOk = false; setStatus('⚠ 이 브라우저(시크릿 모드 등)에서는 저장이 안 돼요. 백업 파일로 꼭 저장하세요', true); }
document.fonts?.ready.then(fitAll);
