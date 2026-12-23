// 샷 연출 — 물리 기록의 사건을 소리·불꽃·글자로 옮긴다
import {h} from './dom.js';
import {ATTR_COLOR} from '../view/textures.js';
import {ownerColor} from '../view/balls.js';
import {MAX_POW} from '../core/sim.js';

export const CHUIMSAE = ['', '', '이어치기', '얼쑤!', '좋다!', '지화자!', '절씨구!', '신명 난다!', '도깨비 놀음!'];
export class Show {
  constructor(app) { this.app = app; this.w = app.world; this.layer = h('div.pops'); app.root.append(this.layer); }
  clear() { this.layer.replaceChildren(); }
  /** 당구대 위 (x,y)에 떠오르는 글자 */
  pop(x, y, text, cls = '', dy = 0) { const p = this.w.screen(x, y, .5), e = h('span.pop' + (cls && '.' + cls), {style: {left: p.x + 'px', top: p.y + dy + 'px'}}, text); this.layer.append(e); setTimeout(() => e.remove(), 1100); }
  shout(text, k = 1) { const old = this.layer.querySelector('.shout'); if (old) old.remove(); const e = h('div.shout', {style: {'--k': Math.min(1.6, k)}}, text); this.layer.append(e); setTimeout(() => e.remove(), 1000); }
  /** 큐로 치는 동작부터 공이 모두 멈출 때까지 */
  async shoot(sim, before, {id, vx, vy, foe, on = {}}) {
    const w = this.w, v = Math.hypot(vx, vy), ang = Math.atan2(vy, vx), k = Math.min(1, v / MAX_POW), live = this.live = new Map(before.map(b => [b.id, {...b}])), b = live.get(id);
    if (foe) { w.selected = id; if (w.dk) w.dk.play('strike', .9); await w.tween(.55, q => w.showCue(b, ang, k * q)); w.selected = 0; } else w.showCue(b, ang, k);
    this.app.audio.cue(k); await w.strike(b, ang); if (navigator.vibrate && !foe) try { navigator.vibrate(12); } catch { /* 무시 */ }
    this.app.playing = true; await w.play(sim, {event: e => this.event(e, live, on)}, id); this.app.playing = false; w.setFast(1);
  }
  upd(live, id, ch, flash) { const o = live.get(id), v = this.w.views.get(id); if (!o) return null; Object.assign(o, ch); if (v) { v.set(o); if (flash) v.flash.value = flash; } return o; }
  event(e, live, on) {
    const {w} = this, a = this.app.audio, fx = w.fx;
    switch (e.type) {
      case 'hit': a.hit(e.v); if (e.v > .8) fx.burst(e.x, e.y, '#ffe2a8', Math.min(12, 2 + e.v * 2.4 | 0), .8 + e.v * .3, .13); w.shake = Math.max(w.shake, Math.min(.35, e.v * .06)); break;
      case 'cushion': a.cushion(e.v); if (e.v > 1.4) fx.burst(e.x, e.y, '#bfe8d8', 4, .8, .1); break;
      case 'bumper': { a.bump(); const g = w.table.bumpers[e.u]; if (g) g.userData.hit = 1; fx.shock(e.x, e.y, '#ffd890', 1.1, .3, .1); break; }
      case 'portal': a.portal(); fx.shock(e.x, e.y, '#a8c0ff', 1.2, .35); fx.shock(e.x2, e.y2, '#a8c0ff', 1.6, .45); fx.burst(e.x2, e.y2, '#9fc4ff', 12, 1.6, .16); break;
      case 'attr': this.upd(live, e.id, {attr: e.attr, hidden: false}, 1); a.attr(); fx.burst(e.x, e.y, ATTR_COLOR[e.attr], 12, 1.3, .18); break;
      case 'shell': this.upd(live, e.id, {shell: false}, .8); a.shell(); fx.burst(e.x, e.y, '#c8e07a', 16, 2.2, .15); this.pop(e.x, e.y, '껍질 깨짐', 'dim'); break;
      case 'reveal': this.upd(live, e.id, {hidden: false}, 1); break;
      case 'guard': a.guard(); { const o = live.get(e.id), v = w.views.get(e.id); if (v) v.flash.value = 1; fx.shock(e.x, e.y, ownerColor(o ? o.owner : 0), 1.3, .4, .1); this.pop(e.x, e.y, '막았다!', 'jade'); } break;
      case 'boom': a.boom(); w.removeBall(e.id); live.delete(e.id); fx.burst(e.x, e.y, '#ff9a3c', 46, 4.6, .42); fx.burst(e.x, e.y, '#ffe08a', 20, 2.6, .3); fx.shock(e.x, e.y, '#ff8a3c', 4.2, .5, .06); fx.flashAt(e.x, e.y, '#ffc070', 4.4, .3); w.shake = 1.1; break;
      case 'shock': a.shock(); fx.shock(e.x, e.y, '#ffd45a', 2 * e.r / 100 + .8, .5, .06); fx.flashAt(e.x, e.y, '#ffd45a', 2.6, .25); w.shake = Math.max(w.shake, .6); break;
      case 'spawn': live.set(e.ball.id, {...e.ball}); fx.burst(e.ball.x, e.ball.y, '#cfe0ff', 14, 1.6, .18); break;
      case 'capture': {
        this.upd(live, e.id, {owner: e.owner, hidden: false, trap: false, shell: false}, 1.6); const c = ownerColor(e.owner), n = e.chain || 0; a.capture(Math.max(1, n));
        fx.burst(e.x, e.y, c, 16 + Math.min(24, n * 4), 1.8 + n * .16, .22); fx.shock(e.x, e.y, c, 1.4 + Math.min(1.6, n * .16), .42); if (n >= 3) { fx.flashAt(e.x, e.y, c, 1.6 + n * .15, .25); w.shake = Math.max(w.shake, Math.min(1, .2 + n * .08)); } break;
      }
      case 'lost': this.upd(live, e.id, {owner: e.owner}, .6); a.stolen(); fx.burst(e.x, e.y, ownerColor(e.owner), 18, 1.8, .2); fx.shock(e.x, e.y, '#ff5a48', 1.6, .4); w.shake = Math.max(w.shake, .35); break;
      case 'king': this.upd(live, e.id, {attr: e.attr}, 2); a.damage(.6); fx.burst(e.x, e.y, '#ffd45a', 34, 3, .3); fx.shock(e.x, e.y, '#ffd45a', 2.6, .5); fx.flashAt(e.x, e.y, '#ffe9a8', 3, .3); w.shake = 1; break;
    }
    if (on[e.type]) on[e.type](e, live);
  }
}
