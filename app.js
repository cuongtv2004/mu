'use strict';
const API = 'https://site.api.espn.com/apis/', SOC = API + 'site/v2/sports/soccer/', MU = '360';
const WIKI = 'https://en.wikipedia.org/w/api.php?action=parse&page=Manchester_United_F.C._Reserves_and_Academy&prop=text&format=json&formatversion=2&redirects=1&origin=*';
const COMP = {'eng.1':'Ngoại hạng Anh','uefa.champions':'Cúp C1','uefa.europa':'Cúp C2','uefa.europa.conf':'Cúp C3','eng.fa':'Cúp FA','eng.league_cup':'Cúp Liên đoàn (Carabao)','eng.charity':'Siêu cúp Anh','uefa.super_cup':'Siêu cúp châu Âu','fifa.cwc':'FIFA Club World Cup'};
const SHORT = {'eng.league_cup':'Carabao'};
const CUPS = ['eng.fa','eng.league_cup'];
const TABS = [['mu','MU','Man United','Man United'],['squad','XI','Đội hình','Đội hình MU'],['eng.1','PL','Ngoại hạng','Ngoại hạng Anh'],['uefa.champions','C1','Champions','Cúp C1'],['uefa.europa','C2','Europa','Cúp C2']];
const SUBS = {mu:[['next','Sắp tới'],['past','Kết quả'],['table','Xếp hạng']],squad:[['inj','Chấn thương'],['first','Đội 1'],['u21','U21'],['u18','U18'],['loan','Cho mượn']],league:[['fix','Lịch đấu'],['table','Bảng xếp hạng']]};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

/* ---------- lưu trữ trên máy ---------- */
const mem = {};
function load(k){ if(!(k in mem)) try{ mem[k] = JSON.parse(localStorage.getItem('mu:' + k)); }catch{ mem[k] = null; } return mem[k]; }
function save(k, d){ mem[k] = {t: Date.now(), d}; try{ localStorage.setItem('mu:' + k, JSON.stringify(mem[k])); }catch{} }
const data = k => load(k)?.d;

async function get(url){
  if(!url.startsWith(API)) return getJSON(url);
  const host = await route();
  if(host !== 'file') try{ return await getJSON(url.replace(API, host)); }catch(e){ if(/^HTTP 4/.test(e.message)) throw e; }
  return getJSON(snapshot(url));
}
/* Một số mạng 4G không vào được ESPN. Mỗi 5 phút app thử đường vào một lần;
   nếu bị chặn thì đọc bản GitHub lưu sẵn 15 phút một lần (scripts/fetch_espn.py). */
const HOSTS = [API, 'https://site.web.api.espn.com/apis/'];
let way = null, wayAt = 0, probing = null, saved = null;
function route(){
  if(way && Date.now() - wayAt < 5 * 6e4) return Promise.resolve(way);
  return probing ??= new Promise(done => {
    let left = HOSTS.length; const fail = () => --left || done('file');
    HOSTS.forEach((h, i) => setTimeout(() => getJSON(h + 'site/v2/sports/soccer/eng.1/scoreboard?limit=1', 6000).then(() => done(h), fail), i * 800));
  }).then(async h => { if(h === 'file') try{ saved = (await getJSON('data/espn/meta.json')).updated; }catch{} way = h; wayAt = Date.now(); probing = null; return h; });
}
// Tên file phải khớp với hàm name() trong scripts/fetch_espn.py. Bản lưu chỉ có theo tháng, không theo ngày.
const snapshot = url => 'data/espn/' + url.slice(API.length).replace(/^(site\/)?v2\/sports\/soccer\//, '').replace(/limit=\d+&?/, '').replace(/(dates=\d{6})\d\d$/, '$1').replace(/[^a-z0-9.]+/gi, '_') + '.json';
addEventListener('online', () => { way = null; });
navigator.connection?.addEventListener?.('change', () => { way = null; });
async function getJSON(url, ms = 25000){
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try{ const r = await fetch(url, {signal: c.signal, cache: 'no-store'}); if(!r.ok) throw Error('HTTP ' + r.status); return await r.json(); }
  finally{ clearTimeout(t); }
}

/* ---------- chuẩn hoá dữ liệu ---------- */
function match(e, slug){
  const c = e.competitions[0], st = (c.status || e.status).type;
  const side = h => { const x = c.competitors.find(y => y.homeAway === h) || {}; const t = x.team || {};
    return {id: t.id, n: t.shortDisplayName || t.displayName || 'Chưa xác định', s: typeof x.score === 'object' ? x.score?.displayValue : x.score, p: x.shootoutScore, w: x.winner}; };
  return {id: e.id, l: slug || e.league?.slug, d: e.date, tv: e.timeValid !== false && c.timeValid !== false, h: side('home'), a: side('away'), st: st.state, sn: st.name, sd: st.shortDetail, r: e.seasonType?.name || e.season?.slug || '', v: c.venue?.fullName || ''};
}
const friendly = m => !m.l || /friendly/i.test(m.l) || /friendly/i.test(m.r);

async function loadMU(){
  const res = await Promise.all(['?fixture=true',''].map(q => get(SOC + 'all/teams/' + MU + '/schedule' + q)));
  const map = {}; const add = (evs, slug) => (evs || []).forEach(e => { const m = match(e, slug); if(!friendly(m)) map[m.id] = m; });
  res.forEach(r => add(r.events));
  // Danh sách "tất cả" có thể bị giới hạn số trận, nên lấy thêm kết quả riêng từng giải.
  const slugs = [...new Set([...Object.values(map).map(m => m.l), 'eng.1', ...CUPS])];
  const extra = await Promise.allSettled(slugs.map(s => get(SOC + s + '/teams/' + MU + '/schedule')));
  extra.forEach((r, i) => r.status === 'fulfilled' && (r.value.events || []).forEach(e => { if(!map[e.id]) add([e], slugs[i]); }));
  // Tỉ số đang đá lấy từ bảng tỉ số trong ngày.
  const near = Object.values(map).filter(m => Math.abs(new Date(m.d) - Date.now()) < 5 * 36e5);
  await Promise.allSettled(near.map(async m => { const day = new Date(new Date(m.d) - 5 * 36e5).toISOString().slice(0, 10).replace(/-/g, '');
    const x = (await get(SOC + m.l + '/scoreboard?limit=100&dates=' + day)).events.find(e => e.id === m.id); if(x) map[m.id] = {...match(x, m.l), r: m.r}; }));
  if(!Object.keys(map).length) throw Error('không có trận nào');
  // Sang mùa mới: khi đã có lịch mới thì bỏ các trận của mùa trước.
  const start = new Date(seasonYear(), 6, 1), list = Object.values(map).sort((a, b) => a.d < b.d ? -1 : 1), cur = list.filter(m => new Date(m.d) >= start);
  save('mu', cur.length ? cur : list);
}
async function loadTable(l){
  const g = (await get(API + 'v2/sports/soccer/' + l + '/standings')).children?.[0]?.standings?.entries;
  if(!g?.length) throw Error('bảng xếp hạng trống');
  save('table:' + l, g.map(e => { const s = n => e.stats.find(x => x.name === n); return {id: e.team.id, n: e.team.shortDisplayName, r: s('rank')?.value, gp: s('gamesPlayed')?.value, w: s('wins')?.value, dr: s('ties')?.value, lo: s('losses')?.value, gd: s('pointDifferential')?.displayValue, pt: s('points')?.value, z: e.note?.description, c: /^#[0-9a-f]{6}$/i.test(e.note?.color) ? e.note.color : ''}; }).sort((a, b) => a.r - b.r));
}
// Mùa giải tính từ tháng 7 năm nay đến tháng 6 năm sau.
const seasonYear = () => { const n = new Date(); return n.getMonth() >= 6 ? n.getFullYear() : n.getFullYear() - 1; };
function prune(){ const min = seasonYear() + '06'; try{ Object.keys(localStorage).forEach(k => { const m = k.match(/^mu:m:.+:(\d{6})$/); if(m && m[1] < min) localStorage.removeItem(k); }); }catch{} }
const ym = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0');
const addMonth = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
async function loadMonth(l, key){ save('m:' + l + ':' + key, (await get(SOC + l + '/scoreboard?limit=500&dates=' + key)).events.map(e => match(e, l))); }
// Giờ Việt Nam đi trước giờ UTC: trận đêm cuối tháng nằm ở dữ liệu tháng trước.
function monthKeys(sel){ const n = new Date();
  if(sel === 'next') return [-1, 0, 1, 2].map(i => ym(addMonth(n, i)));
  const d = new Date(+sel.slice(0, 4), +sel.slice(4) - 1, 1); return [-1, 0, 1].map(i => ym(addMonth(d, i))); }
async function loadLeague(l, sel){ for(const r of await Promise.allSettled(monthKeys(sel).map(k => loadMonth(l, k)))) if(r.status === 'rejected') throw r.reason; }
async function loadRoster(){
  const a = (await get(SOC + 'eng.1/teams/' + MU + '/roster')).athletes; if(!a?.length) throw Error('đội hình trống');
  save('roster', a.map(p => ({id: p.id, n: p.displayName, no: p.jersey, pos: p.position?.abbreviation, c: p.citizenship, dob: (p.dateOfBirth || '').slice(0, 10), age: p.age})));
}
async function loadAcademy(){
  const doc = new DOMParser().parseFromString((await get(WIKI)).parse.text, 'text/html');
  doc.querySelectorAll('style,sup.reference').forEach(x => x.remove());
  const out = {u21: [], loan: [], u18: [], as: {}}; let h2 = '', h3 = '';
  const txt = x => (x?.textContent || '').replace(/\s+/g, ' ').trim();
  const bucket = () => /under-21/i.test(h2) ? (/loan/i.test(h3) ? 'loan' : /current squad/i.test(h3) ? 'u21' : '') : /under-18/i.test(h2) && /current squad/i.test(h3) ? 'u18' : '';
  for(const el of doc.querySelectorAll('h2,h3,dd,table')){
    if(el.tagName === 'H2'){ h2 = txt(el); h3 = ''; continue; } if(el.tagName === 'H3'){ h3 = txt(el); continue; }
    const b = bucket(); if(!b) continue;
    if(el.tagName === 'DD'){ const m = txt(el).match(/as of (\d+ \w+ \d{4})/i); if(m) out.as[b] = m[1]; continue; }
    if(el.querySelector('table')) continue;
    let head = null;
    for(const tr of el.rows){ const cells = [...tr.cells], t = cells.map(txt);
      if(!head){ if(t.some(x => /^player$/i.test(x))) head = t.map(x => x.toLowerCase()); continue; }
      if(cells.length < 4) continue;
      const at = re => { const i = head.findIndex(x => re.test(x)); return i < 0 ? '' : t[i] || ''; };
      const raw = at(/^player/), lm = raw.match(/\((?:on loan )?at (.+?)(?: until (.+?))?\)/i);
      const n = raw.replace(/\s*\(.*$/, '').replace(/\s*\[.*$/, ''); if(!n) continue;
      const bd = at(/birth/).match(/\d{4}-\d\d-\d\d/);
      // Đang cho mượn thì vào mục Cho mượn; hết hạn mượn thì coi như đã về U21.
      const away = lm && !(new Date(lm[2]) < new Date()), dest = b === 'u18' ? b : away ? 'loan' : 'u21';
      out[dest].push({n, no: at(/^(no|number)/).replace(/\D.*/, ''), pos: (at(/^pos/).match(/GK|DF|MF|FW/) || [''])[0], c: b === 'u18' ? '' : at(/^nat/), dob: bd?.[0] || '', at: away ? lm[1] : '', until: away ? lm[2] : ''});
    } }
  if(!out.u21.length || !out.u18.length) throw Error('trang đội trẻ đổi cấu trúc');
  save('academy', out);
}
async function loadInjuries(){ const j = await get('data/injuries.json'); if(!Array.isArray(j.players)) throw Error('sai dữ liệu'); save('inj', j); }

/* ---------- đội hình ra sân ---------- */
const nextMatch = () => (data('mu') || []).find(m => m.st !== 'post' && !off(m) && new Date(m.d) > Date.now() - 6 * 36e5);
const RECENT = 6;
const recent = () => (data('mu') || []).filter(m => m.st === 'post' && !off(m)).slice(-RECENT).reverse();
function lineup(t){ const pl = (t.roster || []).map(p => ({id: p.athlete.id, n: p.athlete.displayName, s: p.athlete.lastName || p.athlete.displayName, no: p.jersey, pos: p.position?.abbreviation || '', fp: +p.formationPlace || 0, st: !!p.starter}));
  return {id: t.team.id, n: t.team.shortDisplayName || t.team.displayName, f: t.formation || '', xi: pl.filter(p => p.st), sub: pl.filter(p => !p.st)}; }
async function fetchLineup(m){ return ((await get(SOC + m.l + '/summary?event=' + m.id)).rosters || []).map(lineup).filter(t => t.xi.length === 11); }
async function loadLineups(){
  // Trận đã đá không đổi nữa nên mỗi trận chỉ tải một lần.
  const past = recent(), keep = new Set(past.map(m => 'xi:' + m.id));
  const res = await Promise.allSettled(past.filter(m => !data('xi:' + m.id)).map(async m => { const mu = (await fetchLineup(m)).find(t => t.id === MU); if(mu) save('xi:' + m.id, {id: mu.id, n: mu.n, f: mu.f, xi: mu.xi}); }));
  try{ Object.keys(localStorage).forEach(k => { if(k.startsWith('mu:xi:') && !keep.has(k.slice(3))) localStorage.removeItem(k); }); }catch{}
  await loadOfficial();
  const bad = res.find(x => x.status === 'rejected'); if(bad) throw bad.reason;
}
let officialAt = 0;
async function loadOfficial(){ const m = nextMatch(); if(!m || new Date(m.d) - Date.now() > 100 * 6e4) return;
  officialAt = Date.now(); const t = await fetchLineup(m); if(t.length) save('official', {id: m.id, teams: t}); }
const official = m => { const o = data('official'); return o && o.id === m.id ? o.teams : null; };

const line = pos => /^G/.test(pos) ? 0 : /^(CD|LB|RB|LWB|RWB)/.test(pos) ? 1 : /^(AM|F|CF|LF|RF|LW|RW|S$|ST)/.test(pos) ? 3 : 2;
// Dự kiến: trận gần tính nặng hơn, bỏ người nghỉ, giảm điểm người chưa chắc đá, rồi tìm cách xếp 11 người có tổng điểm cao nhất.
function predict(games, injury = injuryOf, squad = data('roster'), decay = .65){
  games = games.filter(g => g?.f && g.xi.length === 11); if(games.length < 3) return null;
  const w = games.map((_, i) => decay ** i), forms = {}; games.forEach((g, i) => forms[g.f] = (forms[g.f] || 0) + w[i]);
  const f = Object.keys(forms).sort((a, b) => forms[b] - forms[a])[0], base = games.find(g => g.f === f);
  const slots = base.xi.map(p => ({fp: p.fp, pos: p.pos})), ids = squad?.some(p => p.id) ? new Set(squad.map(p => p.id)) : null, map = {};
  games.forEach((g, i) => g.xi.forEach(p => { const x = map[p.id] ??= {...p, at: {}, ln: {}, tot: 0}; x.tot += w[i]; const l = line(p.pos); x.ln[l] = (x.ln[l] || 0) + w[i]; if(g.f === f) x.at[p.fp] = (x.at[p.fp] || 0) + w[i]; }));
  const pool = [], out = [];
  for(const x of Object.values(map)){ const q = injury(x); if((ids && !ids.has(x.id)) || (q && q.status !== 'd')){ if(!ids || ids.has(x.id)) out.push({...x, q}); continue; }
    const k = !q ? 1 : q.chance == null ? .6 : [[75, .9], [50, .5]].find(c => q.chance >= c[0])?.[1] ?? .15;
    pool.push({...x, q, sc: slots.map(s => { const l = line(s.pos); if((l === 0) !== !!x.ln[0]) return -99; return k * ((x.at[s.fp] || 0) + .5 * (x.ln[l] || 0) + .1 * x.tot); })}); }
  const N = 1 << slots.length; let best = new Float64Array(N).fill(-Infinity); best[0] = 0; const pick = [];
  pool.forEach((p, i) => { const nx = best.slice(), pk = new Int8Array(N).fill(-1); for(let b = 0; b < N; b++) if(best[b] > -Infinity) for(let j = 0; j < slots.length; j++) if(!(b >> j & 1) && best[b] + p.sc[j] > nx[b | 1 << j]){ nx[b | 1 << j] = best[b] + p.sc[j]; pk[b | 1 << j] = j; } best = nx; pick[i] = pk; });
  if(!(best[N - 1] > 0)) return null;
  const xi = []; for(let i = pool.length - 1, b = N - 1; i >= 0; i--){ const j = pick[i][b]; if(j >= 0){ xi.push({...pool[i], ...slots[j]}); b ^= 1 << j; } }
  return {id: MU, n: 'Man Utd', f, xi, out, games: games.length};
}
function rows(t){ // Chia 10 cầu thủ theo sơ đồ, ví dụ 4-2-3-1, từ hàng thủ lên hàng công.
  const depth = p => /^CD/.test(p) ? 1 : /^(LB|RB|LWB|RWB)/.test(p) ? 1.2 : /^(SW|DM)/.test(p) ? 2 : /^AM/.test(p) ? 4 : /^(CF-|LF|RF|LW|RW)/.test(p) ? 4.5 : /^(F|CF|S)/.test(p) ? 5 : 3;
  const side = p => /^(LB|LWB|LM|LW|LF)/.test(p) ? -2 : /-L$/.test(p) ? -1 : /^(RB|RWB|RM|RW|RF)/.test(p) ? 2 : /-R$/.test(p) ? 1 : 0;
  const o = t.xi.filter(p => line(p.pos)).sort((a, b) => depth(a.pos) - depth(b.pos)), n = t.f.split('-').map(Number), out = [t.xi.filter(p => !line(p.pos))]; let i = 0;
  for(const c of n.reduce((a, b) => a + b, 0) === o.length ? n : [o.length]){ out.push(o.slice(i, i + c).sort((a, b) => side(a.pos) - side(b.pos))); i += c; } return out.reverse(); }

/* ---------- tóm tắt trận đấu ---------- */
function summary(j){
  const stats = {}; (j.boxscore?.teams || []).forEach(t => { const x = stats[t.team.id] = {}; (t.statistics || []).forEach(s => x[s.name] = s.displayValue); });
  const names = {}; (j.boxscore?.teams || []).forEach(t => names[t.team.id] = t.team.displayName);
  const ev = (j.keyEvents || []).map(e => ({c: e.clock?.displayValue || '', k: e.type?.type || '', t: e.team?.id, p: (e.participants || []).map(p => p.athlete?.displayName || '')})).filter(e => kind(e.k));
  return {stats, names, ev};
}
const kind = k => /^own-goal/.test(k) ? 'own' : /^penalty---scored/.test(k) ? 'pen' : /^penalty/.test(k) ? 'miss' : /^goal/.test(k) ? 'goal' : /red/.test(k) ? 'red' : /^yellow/.test(k) ? 'yellow' : /^substitution/.test(k) ? 'sub' : /^halftime$/.test(k) ? 'half' : '';
async function loadSummary(m){
  const s = summary(await get(SOC + m.l + '/summary?event=' + m.id));
  if(!s.ev.length && !Object.values(s.stats).some(x => Object.keys(x).length)) throw Error('chưa có dữ liệu');
  save('sum:' + m.id, {...s, done: m.st === 'post'});
  try{ Object.keys(localStorage).filter(k => k.startsWith('mu:sum:')).map(k => [k, JSON.parse(localStorage.getItem(k)).t]).sort((a, b) => b[1] - a[1]).slice(20).forEach(([k]) => { localStorage.removeItem(k); delete mem[k.slice(3)]; }); }catch{}
}

/* ---------- cập nhật ---------- */
const state = {tab: 'mu', sub: {mu: 'next', squad: 'inj', 'eng.1': 'fix', 'uefa.champions': 'fix', 'uefa.europa': 'fix'}, month: {}, comp: 'all', side: MU};
const month = l => state.month[l] || 'next';
let busy = false;
async function refresh(all){
  if(busy) return; busy = true; if(all) way = null; $('refresh').classList.add('busy'); $('refresh').disabled = true; stamp();
  const mu = loadMU();
  const jobs = [['lịch MU', () => mu], ['đội hình ra sân', () => mu.catch(() => {}).then(loadLineups)], ['chấn thương', loadInjuries], ['đội hình', loadRoster]];
  for(const l of ['eng.1','uefa.champions','uefa.europa']) jobs.push(['BXH ' + COMP[l], () => loadTable(l)], ['lịch ' + COMP[l], () => loadLeague(l, month(l))]);
  if(all || !load('academy') || Date.now() - load('academy').t > 864e5) jobs.push(['đội trẻ', loadAcademy]);
  const res = await Promise.allSettled(jobs.map(([, f]) => f().then(render)));
  const bad = jobs.filter((_, i) => res[i].status === 'rejected').map(j => j[0]);
  res.forEach((r, i) => r.status === 'rejected' && console.warn(jobs[i][0], r.reason));
  if(bad.length < jobs.length) save('last', 1);
  const msg = bad.length === jobs.length ? 'Không có kết nối. Đang hiện dữ liệu đã lưu lần trước.' : bad.length ? 'Chưa tải được: ' + bad.join(', ') + '. Bấm Cập nhật để thử lại.' : '';
  notice(msg);
  busy = false; $('refresh').classList.remove('busy'); $('refresh').disabled = false; render();
}
/* ---------- tỉ số trực tiếp ---------- */
// Chỉ tải bảng tỉ số trong ngày của giải đang có trận, nên nhẹ hơn nhiều so với cập nhật toàn bộ.
const LEAGUES = ['eng.1','uefa.champions','uefa.europa'];
const espnDay = d => new Date(new Date(d) - 5 * 36e5).toISOString().slice(0, 10).replace(/-/g, '');
const maybeLive = m => { const t = Date.now() - new Date(m.d); return m.st !== 'post' && !off(m) && t > -5 * 6e4 && t < 4 * 36e5; };
let polling = false;
async function pollLive(){
  if(polling || busy || document.hidden) return;
  // Gần giờ đá mà chưa có đội hình chính thức thì hỏi lại ESPN mỗi phút.
  const nx = nextMatch(); if(nx && !official(nx) && Date.now() - officialAt > 55e3) loadOfficial().then(() => official(nx) && render()).catch(() => {});
  const stores = ['mu', ...LEAGUES.flatMap(l => monthKeys('next').map(k => 'm:' + l + ':' + k))];
  const want = new Set(stores.flatMap(k => (data(k) || []).filter(maybeLive).map(m => m.l + '|' + espnDay(m.d))));
  if(!want.size) return;
  polling = true;
  try{
    const res = await Promise.allSettled([...want].map(async w => { const [l, d] = w.split('|'); return (await get(SOC + l + '/scoreboard?limit=100&dates=' + d)).events.map(e => match(e, l)); }));
    const ok = res.filter(x => x.status === 'fulfilled'), fresh = new Map(ok.flatMap(x => x.value).map(m => [m.id, m]));
    if(!ok.length) return;
    let ended = false;
    for(const k of stores){ const old = data(k); if(!old?.some(m => fresh.has(m.id))) continue;
      const now = old.map(m => { const f = fresh.get(m.id); if(!f) return m; if(m.st !== 'post' && f.st === 'post') ended = true; return {...f, r: m.r}; });
      if(JSON.stringify(now) !== JSON.stringify(old)) save(k, now); }
    if(way === 'file') try{ saved = (await getJSON('data/espn/meta.json')).updated; notice(''); }catch{}
    save('score', 1); render();
    if(ended) refresh(); // hết trận thì tải lại bảng xếp hạng
  } finally{ polling = false; }
}
function notice(msg){
  const slow = way === 'file' && saved ? `Mạng này không vào được ESPN. Đang dùng bản lưu lúc ${hm(saved)} ${dm(saved)}, tỉ số có thể chậm. Đổi sang Wi-Fi để xem trực tiếp.` : '';
  $('error').textContent = [msg, slow].filter(Boolean).join(' '); $('error').hidden = !$('error').textContent;
}
function stamp(){ const t = Math.max(load('last')?.t || 0, load('score')?.t || 0); $('stamp').textContent = busy ? 'Đang cập nhật…' : t ? 'Cập nhật ' + hm(t) + ', ' + dm(t) : 'Chưa có dữ liệu'; }

/* ---------- hiển thị ---------- */
const hm = d => new Date(d).toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit', hour12: false});
const dm = d => { d = new Date(d); return d.getDate() + '/' + (d.getMonth() + 1); };
const day = d => { d = new Date(d); const mid = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()), diff = Math.round((mid(d) - mid(new Date())) / 864e5);
  const w = ['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy'][d.getDay()]; return ({'-1':'Hôm qua, ','0':'Hôm nay, ','1':'Ngày mai, '}[diff] || '') + (Math.abs(diff) < 2 ? w.toLowerCase() : w) + ' ' + dm(d); };
const img = id => id ? `<img loading="lazy" alt="" src="https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/${encodeURIComponent(id)}.png&w=80&h=80" onerror="this.style.visibility='hidden'">` : '<span></span>';
const comp = l => COMP[l] || l;
function round(r){ r = String(r).replace(/-/g, ' ').toLowerCase();
  const m = [[/league phase/,'Vòng phân hạng'],[/playoff|play off/,'Play-off'],[/round of 16/,'Vòng 1/8'],[/quarter/,'Tứ kết'],[/semi/,'Bán kết'],[/first round/,'Vòng 1'],[/second round/,'Vòng 2'],[/third round/,'Vòng 3'],[/fourth round/,'Vòng 4'],[/fifth round/,'Vòng 5'],[/^final$/,'Chung kết']].find(x => x[0].test(r)); return m ? m[1] : ''; }
const off = m => ({STATUS_POSTPONED:'Hoãn', STATUS_CANCELED:'Huỷ', STATUS_ABANDONED:'Bị dừng', STATUS_SUSPENDED:'Tạm dừng'})[m.sn];
const played = m => m.st !== 'pre' && !off(m);
function status(m){ if(off(m)) return off(m); if(m.st === 'in') return m.sn === 'STATUS_HALFTIME' ? 'Nghỉ giữa hiệp' : 'Đang đá ' + (m.sd || ''); if(m.st === 'post') return m.h.p != null && m.a.p != null ? 'Luân lưu' : /AET|EXTRA/.test(m.sn) ? 'Sau hiệp phụ' : 'Kết thúc'; return ''; }
const openBtn = m => `<button type="button" class="open" data-open="${esc(m.id)}" aria-label="Xem trận ${esc(m.h.n)} gặp ${esc(m.a.n)}">${m.st === 'in' ? 'Diễn biến' : 'Tóm tắt'}</button>`;
function row(m, o = {}){
  const team = x => `<div class="t ${x.id === MU ? 'mu' : ''} ${m.st === 'post' && (x === m.h ? m.a : m.h).w ? 'lose' : ''}">${img(x.id)}<span>${esc(x.n)}</span><b>${played(m) ? esc(x.s) + (x.p != null ? ` (${esc(x.p)})` : '') : ''}</b></div>`;
  const st = status(m), when = st ? `<span class="${m.st === 'in' ? 'live' : ''}">${esc(st)}</span>` : m.tv ? `<span class="num">${hm(m.d)}</span>` : 'Chưa chốt giờ';
  const meta = [o.comp && comp(m.l), round(m.r), o.comp && m.v].filter(Boolean).join(', ');
  const more = played(m) ? openBtn(m) : '';
  return `<div class="match"><div>${team(m.h)}${team(m.a)}</div><div class="when">${when}</div>${meta || more ? `<div class="meta"><span>${esc(meta)}</span>${more}</div>` : ''}</div>`;
}
function byDay(list, o){ const g = new Map(); list.forEach(m => { const k = new Date(m.d).toDateString(); g.has(k) ? g.get(k).push(m) : g.set(k, [m]); });
  return [...g.values()].map(v => `<section><h2>${day(v[0].d)}</h2><div class="box">${v.map(m => row(m, o)).join('')}</div></section>`).join(''); }
const empty = (s, k) => `<p class="empty">${busy && k && !load(k) ? 'Đang tải…' : s}</p>`;
const chips = (act, cur, xs) => `<div class="chips">${xs.map(([v, t]) => `<button type="button" data-${act}="${esc(v)}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;
function countdown(m){ if(m.st === 'in') return status(m); if(!m.tv) return ''; const s = Math.floor((new Date(m.d) - Date.now()) / 6e4); if(s <= 0) return 'Sắp bắt đầu'; const d = Math.floor(s / 1440), h = Math.floor(s % 1440 / 60); return 'Còn ' + (d ? d + ' ngày ' : '') + (h ? h + ' giờ ' : '') + (d ? '' : s % 60 + ' phút'); }
function hero(m){ const t = x => `<div>${img(x.id)}${esc(x.n)}</div>`;
  return `<section class="hero"><p>${esc([comp(m.l), round(m.r)].filter(Boolean).join(', '))}</p><div class="teams">${t(m.h)}<span class="num">${played(m) ? esc(m.h.s) + '–' + esc(m.a.s) : m.tv ? hm(m.d) : '–'}</span>${t(m.a)}</div><p>${day(m.d)}${m.v ? ', ' + esc(m.v) : ''}</p><p class="count" id="count">${esc(countdown(m))}</p>${m.st === 'in' ? openBtn(m) : ''}</section>`; }

const pin = p => `<li class="${p.q ? 'doubt' : ''}"><span class="num">${esc(p.no || '')}</span><b>${esc(p.s)}</b></li>`;
const pitch = t => `<div class="pitch ${t.id === MU ? '' : 'opp'}" role="group" aria-label="Sơ đồ ${esc(t.n)} ${esc(t.f)}">${rows(t).map(l => `<ul>${l.map(pin).join('')}</ul>`).join('')}</div>`;
function viewLineup(m){
  const of = official(m);
  if(of){ const t = of.find(x => x.id === state.side) || of[0];
    return `<section><h2>Đội hình chính thức <small>${esc(t.f)}</small></h2>${of.length > 1 ? `<div class="chips flush">${[m.h, m.a].map(x => of.find(y => y.id === x.id)).filter(Boolean).map(x => `<button type="button" data-side="${esc(x.id)}" aria-pressed="${x.id === t.id}">${esc((x.id === m.h.id ? m.h : m.a).n)}</button>`).join('')}</div>` : ''}${pitch(t)}${t.sub.length ? `<p class="note"><b>Dự bị:</b> ${t.sub.map(p => esc(p.s)).join(', ')}</p>` : ''}</section>`; }
  const t = predict(recent().map(g => data('xi:' + g.id))); if(!t) return '';
  const doubt = t.xi.filter(p => p.q), out = (data('roster') || []).filter(p => { const q = injuryOf(p); return q && q.status !== 'd'; });
  return `<section><h2>Đội hình dự kiến <small>${esc(t.f)}</small></h2>${pitch(t)}<p class="note">${doubt.length ? `<b>Chưa chắc ra sân (viền vàng):</b> ${doubt.map(p => esc(p.s) + (p.q.chance != null ? ' ' + p.q.chance + '%' : '')).join(', ')}.<br>` : ''}${out.length ? `<b>Vắng mặt:</b> ${out.map(p => esc(p.n)).join(', ')}.<br>` : ''}App tự tính từ ${t.games} trận gần nhất và tin chấn thương, không phải tin từ CLB. Đội hình chính thức thường có khoảng 1 tiếng trước giờ đá.</p></section>`;
}
function viewMU(){
  const all = data('mu') || [], sub = state.sub.mu; if(sub === 'table') return viewMUTable(all);
  const up = all.filter(m => m.st !== 'post' && new Date(m.d) > Date.now() - 6 * 36e5), base = sub === 'next' ? up : all.filter(m => m.st === 'post').reverse();
  const slugs = [...new Set(all.map(m => m.l))]; if(state.comp !== 'all' && !slugs.includes(state.comp)) state.comp = 'all';
  let list = base.filter(m => state.comp === 'all' || m.l === state.comp), html = chips('comp', state.comp, [['all','Tất cả'], ...slugs.map(s => [s, SHORT[s] || comp(s)])]);
  if(sub === 'next' && list.length){ html += hero(list[0]); if(list[0].id === nextMatch()?.id) html += viewLineup(list[0]); list = list.slice(1); if(!list.length) return html; }
  return html + (list.length ? byDay(list, {comp: true}) : empty(sub === 'next' ? 'Chưa có trận nào được xếp lịch ở giải này.' : 'Chưa có kết quả ở giải này.', 'mu'));
}
const ZONE = {'Champions League':'Dự Cúp C1','Europa League':'Dự Cúp C2','Conference League':'Dự Cúp C3','Relegation':'Xuống hạng','Eliminated':'Bị loại','Qualifies for round of 16':'Vào thẳng vòng 1/8','Knockout phase playoffs - seeded':'Đá play-off (hạt giống)','Knockout phase playoffs - unseeded':'Đá play-off (không hạt giống)'};
const zone = z => ZONE[z] || (/conference/i.test(z) ? 'Dự Cúp C3' : /relegat/i.test(z) ? 'Xuống hạng' : z);
function table(rows, legend){
  const zs = new Map(rows.filter(r => r.z && r.c).map(r => [r.z, r.c]));
  return `<div class="box"><table><thead><tr><th>#</th><th class="team">Đội</th><th><abbr title="Số trận">Tr</abbr></th><th>T</th><th>H</th><th>B</th><th><abbr title="Hiệu số">HS</abbr></th><th class="pts">Đ</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.id === MU ? 'me' : ''}" ${r.c ? `style="--z:${r.c}"` : ''}><td>${esc(r.r)}</td><td class="team"><span>${img(r.id)}${esc(r.n)}</span></td><td>${esc(r.gp)}</td><td>${esc(r.w)}</td><td>${esc(r.dr)}</td><td>${esc(r.lo)}</td><td>${esc(r.gd)}</td><td class="pts">${esc(r.pt)}</td></tr>`).join('')}</tbody></table></div>` + (legend ? `<ul class="legend">${[...zs].map(([z, c]) => `<li><i style="background:${c}"></i>${esc(zone(z))}</li>`).join('')}</ul>` : '');
}
function viewMUTable(all){
  const leagues = ['eng.1','uefa.champions','uefa.europa'].filter(l => data('table:' + l)?.some(r => r.id === MU));
  let html = leagues.map(l => { const t = data('table:' + l), i = t.findIndex(r => r.id === MU), s = Math.max(0, Math.min(i - 2, t.length - 5));
    return `<section><h2>${comp(l)} <small>hạng ${t[i].r}/${t.length}</small></h2>${table(t.slice(s, s + 5))}<button class="link" type="button" data-go="${l}">Xem đầy đủ</button></section>`; }).join('');
  const cups = [...new Set([...CUPS, ...all.map(m => m.l)])].filter(l => !leagues.includes(l) && all.some(m => m.l === l));
  if(cups.length) html += `<section><h2>Các cúp loại trực tiếp</h2><div class="box">${cups.map(l => { const ms = all.filter(m => m.l === l), nx = ms.find(m => m.st !== 'post'), la = ms.filter(m => m.st === 'post' && !off(m)).pop(); let s;
    const opp = m => (m.h.id === MU ? m.a : m.h).n, score = m => `${m.h.s}–${m.a.s}`;
    if(nx) s = `Gặp ${opp(nx)}, ${day(nx.d).toLowerCase()}`; else if(la){ const me = la.h.id === MU ? la.h : la.a, lost = (la.h.id === MU ? la.a : la.h).w, single = !/semi/i.test(la.r); s = (single && lost ? 'Đã bị loại. ' : me.w ? 'Thắng trận gần nhất. ' : '') + `Gặp ${opp(la)}, tỉ số ${score(la)} (${dm(la.d)})`; }
    return `<div class="row"><b>${esc([comp(l), round((nx || la)?.r)].filter(Boolean).join(', '))}</b><small>${esc(s)}</small></div>`; }).join('')}</div></section>`;
  return html || empty('Chưa có bảng xếp hạng.', 'table:eng.1');
}

/* ----- đội hình ----- */
const tokens = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').toLowerCase().split(/[^a-z]+/).filter(x => x.length > 1);
function injuryOf(p){ let best = null, top = 0; const a = tokens(p.n);
  for(const q of data('inj')?.players || []){ const b = tokens(q.name), n = a.filter(x => b.includes(x)).length, same = p.dob && p.dob === q.dob, s = n + (same ? 1 : 0); if((n >= 2 || (n && (same || a.length === 1))) && s > top){ top = s; best = q; } }
  return best && 'dis'.includes(best.status) ? best : null; }
const PART = {hamstring:'gân kheo',knee:'đầu gối',ankle:'mắt cá chân',shin:'ống chân',calf:'bắp chân',thigh:'đùi',groin:'háng',hip:'hông',back:'lưng',foot:'bàn chân',shoulder:'vai',head:'đầu',muscle:'cơ',muscular:'cơ',achilles:'gân gót',hand:'bàn tay',wrist:'cổ tay',toe:'ngón chân',rib:'xương sườn',neck:'cổ',arm:'cánh tay',face:'mặt',facial:'mặt',eye:'mắt'};
const MON = {jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
function viNews(s){ return String(s || '').split(' - ').map(x => { let m;
  if((m = x.match(/^(\w+) injury$/i))) return /unspecified/i.test(m[1]) ? 'Chấn thương chưa công bố' : PART[m[1].toLowerCase()] ? 'Chấn thương ' + PART[m[1].toLowerCase()] : x;
  if(/^knock$/i.test(x)) return 'Va chạm nhẹ'; if(/^illness$/i.test(x)) return 'Bị ốm'; if(/^unknown return date$/i.test(x)) return 'chưa rõ ngày trở lại';
  if((m = x.match(/^(\d+)% chance of playing$/i))) return m[1] + '% khả năng ra sân';
  if((m = x.match(/^expected back (\d+) (\w{3})\w*$/i)) && MON[m[2].toLowerCase()]) return `dự kiến trở lại ${m[1]}/${MON[m[2].toLowerCase()]}`;
  if((m = x.match(/^suspended until (\d+) (\w{3})\w*$/i)) && MON[m[2].toLowerCase()]) return `Treo giò đến ${m[1]}/${MON[m[2].toLowerCase()]}`; return x; }).join(', '); }
const tag = q => q ? `<span class="tag ${q.status === 'd' ? 'd' : 'i'}">${q.status === 'd' ? (q.chance != null ? q.chance + '% ra sân' : 'Chưa chắc') : q.status === 's' ? 'Treo giò' : 'Nghỉ đấu'}</span>` : '';
const POS = {G:'Thủ môn',GK:'Thủ môn',D:'Hậu vệ',DF:'Hậu vệ',M:'Tiền vệ',MF:'Tiền vệ',F:'Tiền đạo',FW:'Tiền đạo'};
function age(dob){ const b = new Date(dob), n = new Date(); return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0); }
function players(list, inj){ const g = {}; list.forEach(p => (g[POS[p.pos] || 'Khác'] ??= []).push(p));
  return ['Thủ môn','Hậu vệ','Tiền vệ','Tiền đạo','Khác'].filter(k => g[k]).map(k => `<section><h2>${k} <small>${g[k].length} người</small></h2><div class="box">${g[k].sort((a, b) => (+a.no || 999) - (+b.no || 999)).map(p => { const q = inj && injuryOf(p);
    const sub = p.at ? `${p.at}${p.until ? ', đến ' + viDate(p.until) : ''}` : [p.dob && age(p.dob) + ' tuổi', p.c].filter(Boolean).join(', ');
    return `<div class="player"><span class="num">${esc(p.no || '–')}</span><div>${esc(p.n)}<small>${esc(sub)}</small></div>${tag(q)}</div>`; }).join('')}</div></section>`).join(''); }
const viDate = s => { const d = new Date(s); return isNaN(d) ? s : dm(d) + '/' + d.getFullYear(); };
function viewSquad(){
  const sub = state.sub.squad;
  if(sub === 'inj'){ const j = data('inj'); if(!j) return empty('Chưa có dữ liệu chấn thương. Bấm Cập nhật để thử lại.', 'inj');
    const list = j.players.filter(p => 'dis'.includes(p.status)), old = (Date.now() - new Date(j.updated)) / 864e5 > 8;
    const sec = (t, f) => { const x = list.filter(f).sort((a, b) => (b.since || '') < (a.since || '') ? -1 : 1); return x.length ? `<section><h2>${t} <small>${x.length} người</small></h2><div class="box">${x.map(p => `<div class="player" style="grid-template-columns:1fr auto"><div><b>${esc(p.name)}</b><small>${esc(viNews(p.news))}</small>${p.since ? `<small>Tin ngày ${dm(p.since)}</small>` : ''}</div>${tag(p)}</div>`).join('')}</div></section>` : ''; };
    return (sec('Nghỉ thi đấu', p => p.status !== 'd') + sec('Chưa chắc ra sân', p => p.status === 'd') || empty('Hiện không có ca chấn thương nào.')) + `<section><p class="note">${old ? '<b class="live">Dữ liệu đã cũ. Kiểm tra tác vụ tự động trên GitHub.</b><br>' : ''}Theo Fantasy Premier League, lấy lúc ${hm(j.updated)} ${dm(j.updated)}. Chỉ có đội 1; đội trẻ không công bố chấn thương.</p></section>`; }
  if(sub === 'first'){ const r = data('roster'); return r ? players(r, true) : empty('Chưa có đội hình.', 'roster'); }
  const a = data('academy'); if(!a) return empty('Chưa có dữ liệu đội trẻ. Bấm Cập nhật để thử lại.', 'academy');
  const as = a.as[sub]; return players(a[sub]) + `<section><p class="note">Theo Wikipedia${as ? ', danh sách tính đến ' + viDate(as) : ''}.</p></section>`;
}
function viewLeague(l){
  if(state.sub[l] === 'table'){ const t = data('table:' + l); return t ? `<section>${table(t, true)}</section>` : empty('Chưa có bảng xếp hạng.', 'table:' + l); }
  const sel = month(l), n = new Date(), y = seasonYear(), months = [];
  // Ngoại hạng Anh: tháng 8 đến tháng 5. Cúp châu Âu: tháng 9 đến tháng 6.
  const first = l === 'eng.1' ? 7 : 8; for(let i = first; i < first + 10; i++){ const d = new Date(y, i, 1); months.push([ym(d), 'Tháng ' + (d.getMonth() + 1)]); }
  const map = {}; monthKeys(sel).forEach(k => (data('m:' + l + ':' + k) || []).forEach(m => map[m.id] = m));
  let list = Object.values(map).sort((a, b) => a.d < b.d ? -1 : 1);
  if(sel === 'next'){ const from = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1); list = list.filter(m => new Date(m.d) >= from).slice(0, 60); } else list = list.filter(m => ym(new Date(m.d)) === sel);
  return chips('month', sel, [['next','Sắp tới'], ...months]) + (list.length ? byDay(list) : empty(sel === 'next' ? 'Chưa có trận nào được xếp lịch.' : 'Không có trận nào trong tháng này.', 'm:' + l + ':' + monthKeys(sel)[1]));
}
/* ----- màn hình tóm tắt ----- */
let openId = null, openErr = '';
const findMatch = id => { for(const k of ['mu', ...Object.keys(mem).filter(k => k.startsWith('m:'))]){ const m = data(k)?.find(x => x.id === id); if(m) return m; } return null; };
const STATS = [['possessionPct','Kiểm soát bóng','%'],['totalShots','Sút'],['shotsOnTarget','Sút trúng đích'],['wonCorners','Phạt góc'],['foulsCommitted','Phạm lỗi'],['offsides','Việt vị'],['yellowCards','Thẻ vàng'],['redCards','Thẻ đỏ'],['saves','Cứu thua'],['totalPasses','Đường chuyền']];
const EV = {goal:'Bàn thắng',pen:'Bàn thắng (phạt đền)',own:'Phản lưới nhà',miss:'Hỏng phạt đền',yellow:'Thẻ vàng',red:'Thẻ đỏ',sub:'Thay người'};
function highlightURL(m, s){ const n = x => s?.names?.[x.id] || x.n, d = new Date(m.d).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London'});
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${n(m.h)} vs ${n(m.a)} highlights ${d}`); }
function event(e, m){ const k = kind(e.k); if(k === 'half') return '<li class="half">Nghỉ giữa hiệp</li>';
  const [a, b] = e.p.map(esc), who = k === 'sub' ? `<b>Vào:</b> ${a || '?'}<small>Ra: ${b || '?'}</small>` : `<b>${a || 'Chưa rõ cầu thủ'}</b><small>${EV[k]}${k === 'goal' && b ? ', kiến tạo: ' + b : ''}</small>`;
  return `<li><span class="num">${esc(e.c)}</span><i class="ic ${k}" aria-hidden="true"></i><div>${who}</div>${img(e.t === m.h.id || e.t === m.a.id ? e.t : '')}</li>`; }
function viewDetail(m){
  const s = data('sum:' + m.id), t = x => `<div>${img(x.id)}${esc(x.n)}</div>`, sh = s?.stats?.[m.h.id] || {}, sa = s?.stats?.[m.a.id] || {};
  const bars = STATS.filter(([k]) => sh[k] != null && sa[k] != null).map(([k, n, u = '']) => { const a = +sh[k] || 0, b = +sa[k] || 0, p = a + b ? a / (a + b) * 100 : 50;
    return `<div class="stat"><b>${esc(sh[k])}${u}</b><span>${n}</span><b>${esc(sa[k])}${u}</b><div class="bar"><i style="width:${p}%"></i></div></div>`; }).join('');
  return `<section class="hero"><p>${esc([comp(m.l), round(m.r)].filter(Boolean).join(', '))}</p><div class="teams">${t(m.h)}<span class="num">${esc(m.h.s)}–${esc(m.a.s)}</span>${t(m.a)}</div>${m.h.p != null && m.a.p != null ? `<p>Luân lưu ${esc(m.h.p)}–${esc(m.a.p)}</p>` : ''}<p class="${m.st === 'in' ? 'count' : ''}">${esc(status(m))}</p><p>${day(m.d)}${m.v ? ', ' + esc(m.v) : ''}</p></section>`
    + (m.st === 'post' ? `<section><a class="cta" href="${esc(highlightURL(m, s))}" target="_blank" rel="noopener noreferrer">Tìm highlight trên YouTube</a></section>` : '')
    + (s ? (s.ev.some(e => kind(e.k) !== 'half') ? `<section><h2>Diễn biến</h2><ol class="box events">${s.ev.map(e => event(e, m)).join('')}</ol></section>` : '') + (bars ? `<section><h2>Thống kê</h2><div class="box stats"><div class="stat head"><b>${esc(m.h.n)}</b><span></span><b>${esc(m.a.n)}</b></div>${bars}</div></section>` : '')
      : `<p class="empty">${openErr || 'Đang tải…'}</p>`);
}
function drawDetail(){ const m = openId && findMatch(openId); if(m) $('detail-body').innerHTML = viewDetail(m); }
async function openDetail(id){ const m = findMatch(id); if(!m) return; openId = id; openErr = ''; drawDetail();
  if(!$('detail').open){ $('detail').showModal(); history.pushState({detail: 1}, ''); } $('detail').scrollTop = 0; await reloadDetail(); }
async function reloadDetail(){ const m = openId && findMatch(openId); if(!m || data('sum:' + m.id)?.done) return;
  try{ await loadSummary(m); openErr = ''; }catch{ openErr = way === 'file' ? 'Bản lưu chưa có trận này. Đổi sang Wi-Fi rồi mở lại.' : 'Chưa tải được tóm tắt. Đóng rồi mở lại để thử lần nữa.'; }
  if(openId === m.id) drawDetail(); }
// Nút quay lại của điện thoại đóng màn hình tóm tắt thay vì thoát app.
addEventListener('popstate', () => { if($('detail').open) $('detail').close(); });
$('detail').addEventListener('close', () => { if($('detail').open) return; /* đã mở lại trước khi sự kiện này tới */ openId = null; if(history.state?.detail) history.back(); });

/* ----- nhạc ----- */
function drawMusic(){ const p = Music.playing(); $('sound').classList.toggle('on', p); $('sound').setAttribute('aria-label', p ? 'Tắt nhạc' : 'Cài đặt nhạc');
  $('music-play').textContent = p ? 'Dừng nhạc' : 'Phát nhạc'; $('music-on').checked = Music.on(); $('music-name').textContent = Music.song() ? 'Đang dùng: ' + Music.song() : 'Đang dùng: giai điệu có sẵn trong app (không lời)'; $('music-clear').hidden = !Music.song(); }
Music.listen(drawMusic);
// Thử phát ngay khi mở. Nếu trình duyệt chặn tiếng thì phát ở lần chạm đầu tiên.
let quiet = false; // người dùng đã tự tắt trong lần mở này
const autoplay = () => { if(Music.on() && !quiet && !Music.playing() && !document.hidden) Music.play(); };
Music.ready.then(() => { drawMusic(); autoplay(); });
$('music-on').addEventListener('change', e => { Music.setOn(e.target.checked); quiet = !e.target.checked; if(quiet) Music.stop(); else Music.play(); });
$('music-file').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if(!f) return; $('music-msg').textContent = '';
  try{ await Music.setFile(f); if(!await Music.play()) $('music-msg').textContent = 'Máy không phát được file này. Hãy thử file mp3 khác.'; }catch{ $('music-msg').textContent = 'Không lưu được file. Có thể máy hết chỗ trống hoặc đang ở chế độ ẩn danh.'; } drawMusic(); });
addEventListener('click', e => { if(!e.target.closest('#sound,#music')) autoplay(); }, true);
document.addEventListener('visibilitychange', () => document.hidden ? Music.sleep() : Music.wake());

function render(){
  const t = state.tab, sx = document.querySelector('.chips')?.scrollLeft || 0;
  $('title').textContent = TABS.find(x => x[0] === t)[3];
  $('subnav').innerHTML = `<div class="seg">${(SUBS[t] || SUBS.league).map(([k, n]) => `<button type="button" data-sub="${k}" aria-pressed="${state.sub[t] === k}">${n}</button>`).join('')}</div>`;
  $('tabs').innerHTML = TABS.map(([k, g, n]) => `<button type="button" data-tab="${k}" ${k === t ? 'aria-current="page"' : ''}><span class="glyph">${g}</span>${n}</button>`).join('');
  $('main').innerHTML = t === 'mu' ? viewMU() : t === 'squad' ? viewSquad() : viewLeague(t);
  const c = document.querySelector('.chips'); if(c) c.scrollLeft = sx; stamp(); drawDetail();
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if(!b) return; const d = b.dataset;
  if(b.id === 'refresh') return refresh(true);
  if(d.open) return openDetail(d.open);
  if(d.close) return $(d.close).close();
  if(b.id === 'sound') return Music.playing() ? (quiet = true, Music.stop()) : (drawMusic(), $('music').showModal());
  if(b.id === 'music-play'){ quiet = Music.playing(); return quiet ? Music.stop() : void Music.play(); }
  if(b.id === 'music-clear') return void Music.clearFile().catch(() => {}).then(drawMusic);
  if(d.tab) state.tab = d.tab; else if(d.sub) state.sub[state.tab] = d.sub; else if(d.comp) state.comp = d.comp; else if(d.side){ state.side = d.side; return render(); }
  else if(d.go){ state.tab = d.go; state.sub[d.go] = 'table'; }
  else if(d.month){ const l = state.tab; state.month[l] = d.month; render(); scrollTo(0, 0);
    try{ await loadLeague(l, d.month); notice(''); }catch{ notice('Chưa tải được lịch tháng này. Bấm Cập nhật để thử lại.'); } return render(); }
  else return;
  render(); scrollTo(0, 0);
});
const age5 = () => Date.now() - (load('last')?.t || 0);
document.addEventListener('visibilitychange', () => { if(document.hidden) return; if(age5() > 12e4) refresh(); else pollLive(); });
// Mỗi 30 giây: tải tỉ số nếu có trận đang đá. Mỗi 15 phút: tải lại toàn bộ.
setInterval(() => { if(document.hidden) return; if(age5() > 15 * 6e4) return refresh(); pollLive(); if(openId && findMatch(openId)?.st === 'in') reloadDetail(); if(state.tab === 'mu' && state.sub.mu === 'next' && $('count')) render(); }, 3e4);
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
prune(); render(); refresh();
