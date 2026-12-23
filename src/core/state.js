// 온라인 상대가 보낸 값 검사
import {BALL_R, KING_R} from './table.js';

const fin = v => typeof v === 'number' && Number.isFinite(v), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
/** 상대가 보낸 판 상태가 멀쩡한지 확인하고, 아는 항목만 옮긴다 */
export function readState(s) {
  if (!s || !Array.isArray(s.balls) || s.balls.length > 40 || !int(s.shots, 0, 99) || !int(s.turn, 0, 1) || !Array.isArray(s.hp) || s.hp.length !== 2 || !s.hp.every(v => int(v, 0, 9))) return null;
  const balls = []; for (const b of s.balls) { if (!b || !int(b.id, 0, 1e6) || ![b.x, b.y].every(v => fin(v) && Math.abs(v) < 600) || !int(b.attr, 0, 2) || !int(b.owner, 0, 2)) return null; balls.push({id: b.id, x: b.x, y: b.y, vx: 0, vy: 0, r: b.king ? KING_R : BALL_R, m: 1, attr: b.attr, owner: b.owner, dead: false, tp: -1, king: !!b.king, guard: !!b.guard}); }
  const o = s.over, over = o ? {winner: int(o.winner, -1, 1) ? o.winner : -1, why: String(o.why || '').slice(0, 60), count: [0, 1].map(p => balls.filter(b => b.owner === p).length), hp: s.hp} : null;
  return {balls, shots: s.shots, turn: s.turn, bonus: !!s.bonus, hp: s.hp, loan: [0, 1].map(p => !!(s.loan && s.loan[p])), over};
}
