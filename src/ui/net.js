// 온라인 대전 연결 (PeerJS 공개 중계 서버 + WebRTC). 주고받는 것은 샷과 판 상태뿐이다.
import {Peer} from 'peerjs';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PRE = 'dkbilliards-v1-';
export const cleanCode = s => s.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 5);
export class Net {
  constructor(on) { this.on = on; this.dead = false; }
  fail(e) { if (this.dead) return; const t = e && e.type; this.on.error(t === 'peer-unavailable' ? '그 번호의 방이 없습니다. 번호를 다시 확인해 주세요.' : t === 'unavailable-id' ? '방 번호가 겹쳤습니다. 다시 만들어 주세요.' : t === 'browser-incompatible' ? '이 브라우저에서는 온라인 대전을 할 수 없습니다.' : '연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.'); }
  host() {
    this.side = 0; const a = new Uint32Array(5); crypto.getRandomValues(a); const code = [...a].map(v => ABC[v % ABC.length]).join('');
    this.peer = new Peer(PRE + code); this.peer.on('open', () => this.on.code(code)); this.peer.on('error', e => this.fail(e));
    this.peer.on('connection', c => { if (this.conn) { c.on('open', () => c.close()); return; } this.wire(c); }); return code;
  }
  join(code) { this.side = 1; this.peer = new Peer(); this.peer.on('error', e => this.fail(e)); this.peer.on('open', () => this.wire(this.peer.connect(PRE + code, {reliable: true}))); this.timer = setTimeout(() => { if (!this.ready) this.fail({type: 'timeout'}); }, 20000); }
  wire(c) { this.conn = c; c.on('open', () => { this.ready = true; clearTimeout(this.timer); this.on.open(); }); c.on('data', d => { if (!this.dead && d && typeof d === 'object') this.on.data(d); }); c.on('close', () => { if (!this.dead) this.on.close(); }); c.on('error', e => this.fail(e)); }
  send(o) { if (this.conn && this.conn.open) this.conn.send(o); }
  close() { this.dead = true; clearTimeout(this.timer); try { this.conn && this.conn.close(); this.peer && this.peer.destroy(); } catch { /* 이미 닫힘 */ } }
}
