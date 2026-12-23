// 설정 · 기록 · 이어하기 (localStorage)
const K = {set: 'rps_dkb_settings', rec: 'rps_dkb_records', run: 'rps_dkb_run', day: 'rps_dkb_daily'};
const get = (k, d) => { try { return {...d, ...JSON.parse(localStorage.getItem(k) || '{}')}; } catch { return {...d}; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장할 수 없는 환경에서도 게임은 된다 */ } };

export const settings = get(K.set, {sound: .8, music: .55, quality: 'auto', shake: true});
export const saveSettings = () => put(K.set, settings);
export const records = get(K.rec, {runs: 0, wins: 0, best: 0, hit: 0, chain: 0, total: 0, seen: [], beaten: [], duelW: 0, duelL: 0, daily: {}, tutorial: false, duelTip: false});
export const saveRecords = () => put(K.rec, records);
export const loadRun = daily => { try { const o = JSON.parse(localStorage.getItem(daily ? K.day : K.run) || 'null'); return o && Array.isArray(o.deck) && Array.isArray(o.offers) ? o : null; } catch { return null; } };
export const saveRun = (o, daily) => { const k = daily ? K.day : K.run; if (o) put(k, o); else try { localStorage.removeItem(k); } catch { /* 무시 */ } };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
