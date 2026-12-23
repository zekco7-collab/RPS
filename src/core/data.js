// 원정 모드의 도깨비 · 신물 · 벼리기 · 곁내기 자료
export const ATTR_NAME = ['묵', '찌', '빠'];

/** mods: rotate 수마다 속성 순환 · walls 움직이는 장승 · zones 변신 장판 · portals 포탈 · bombs 폭탄 수 · shell 껍질 비율
 *        fog 안개 비율 · freeze 친 공이 한 수 언다 · forbid 금기 속성 · king 대장 공 수 · n 중립 공 수 · shots 수 · coin 추가 엽전 */
export const ENEMIES = {
  kkoma: {name: '꼬마 도깨비', map: 'rect', mods: {}, rule: '', say: ['같이 놀자!', '나 이래 봬도 도깨비야!'], hurt: ['아얏!', '우와, 어떻게 한 거야?'], win: ['헤헤, 내가 이겼다!'], lose: ['또 놀아 줄 거지?']},
  tal: {name: '탈춤 도깨비', map: 'rect', mods: {rotate: true}, rule: '한 수가 끝날 때마다 중립 공이 묵→찌→빠→묵으로 바뀐다', say: ['얼쑤! 얼굴이야 바꾸면 그만!', '다음 장단엔 다 바뀐다네.'], hurt: ['어이쿠, 박자를 놓쳤네!', '얼씨구!'], win: ['덩실덩실, 한 판 잘 놀았다!'], lose: ['내 탈이 벗겨졌네그려.']},
  jangseung: {name: '장승 도깨비', map: 'rect', mods: {walls: true}, rule: '한 수가 끝날 때마다 장승 벽이 자리를 옮긴다', say: ['이 길은 못 지나간다.', '돌아가거라.'], hurt: ['뿌리가 흔들리는구나!', '어험!'], win: ['내 뭐랬느냐.'], lose: ['길을… 내어 주마.']},
  kkeopjil: {name: '껍질 도깨비', map: 'hex', mods: {shell: .5}, rule: '껍질 두른 공은 한 번 깨뜨린 뒤에야 잡을 수 있다', say: ['껍질 속은 안전하지롱.', '어디 깨 보시지!'], hurt: ['금이 갔잖아!', '아이고, 등이야!'], win: ['단단한 게 최고야.'], lose: ['홀랑 벗겨졌네…']},
  angae: {name: '안개 도깨비', map: 'hex', mods: {fog: .5}, rule: '중립 공 절반은 속성이 안개에 가려져 있다. 부딪히면 드러난다', say: ['보이는 게 다가 아니야…', '스르르…'], hurt: ['안개가 걷힌다…', '들켰나…'], win: ['길을 잃었구나…'], lose: ['아침 해가… 뜨는구나.']},
  bulkkun: {name: '불꾼 도깨비', map: 'circle', mods: {bombs: 3}, rule: '판에 폭탄 공이 섞여 있다. 부딪히면 터져 주변 공을 날려 버린다', say: ['불장난 좀 해 볼까!', '펑! 하고 터질 거다!'], hurt: ['앗 뜨거!', '불똥이 튀었다!'], win: ['활활 타올랐구나!'], lose: ['불이… 꺼졌다.']},
  munjigi: {name: '문지기 도깨비', map: 'rect', mods: {portals: true}, rule: '같은 빛깔의 문으로 들어간 공은 반대쪽 문으로 나온다', say: ['이 문은 저승으로 통하지.', '들어올 테면 들어와!'], hurt: ['문단속을 못 했군!', '크윽!'], win: ['문은 닫혔다.'], lose: ['지나가도… 좋다.']},
  byeondeok: {name: '변덕 도깨비', map: 'hex', mods: {zones: true}, rule: '장판을 지나는 공은 속성이 바뀐다. 장판은 수마다 자리를 옮긴다', say: ['이랬다가~ 저랬다가~', '마음이 또 바뀌었어!'], hurt: ['이건 싫어! 아니, 좋아!', '흥!'], win: ['오늘은 이긴 걸로 할래.'], lose: ['오늘은 져 줄래.']},
  gudusoe: {name: '구두쇠 도깨비', map: 'rect', mods: {shots: 4, n: 9, coin: 5}, rule: '수가 하나 적다. 대신 이기면 엽전 5냥을 더 준다', say: ['한 수도 거저 못 줘!', '내 돈, 내 돈!'], hurt: ['아이고 내 엽전!', '손해가 막심해!'], win: ['엽전은 내 거다!'], lose: ['피 같은 내 돈…']},
  eoreum: {name: '얼음 도깨비', map: 'circle', mods: {freeze: true}, rule: '방금 친 공은 다음 한 수 동안 얼어붙어 칠 수 없다', say: ['꽁꽁 얼려 주지.', '손이 시리지 않나?'], hurt: ['쩌적!', '녹는다, 녹아!'], win: ['영원히 얼어 있거라.'], lose: ['봄이… 왔나 봐.']},
  tujeon: {name: '투전꾼 도깨비', map: 'hex', mods: {forbid: true}, rule: '수마다 금기 속성이 정해진다. 그 속성을 잡아도 끗이 없다', say: ['자, 패를 까 볼까?', '밑장은 안 빼. 아마도.'], hurt: ['패가 꼬였군!', '제법인데?'], win: ['오늘 끗발이 좋군.'], lose: ['다 잃었어…']},
  kim: {name: '외다리 김 서방', boss: true, map: 'rect', mods: {king: 1, shots: 6}, rule: '대장 공이 있다. 수를 마치면 김 서방도 한 수 친다. 대장 공을 이기면 큰 피해를 준다', say: ['씨름 말고 당구로 하자고!', '이 방망이 맛 좀 볼래?'], hurt: ['어이쿠, 왼다리가!', '허허, 제법일세!'], win: ['아직 멀었구먼!'], lose: ['졌다 졌어! 형님으로 모시겠소!']},
  ssang: {name: '쌍둥이 도깨비', boss: true, map: 'rect', mods: {king: 2, shots: 6}, rule: '대장 공이 둘이다. 둘이 번갈아 한 수씩 친다', say: ['우리 둘을 이기겠다고?', '형, 내가 먼저야!'], hurt: ['형 때문이야!', '아니, 너 때문이야!'], win: ['역시 둘이 낫지!'], lose: ['다음엔 셋이서 온다!']},
  wang: {name: '도깨비 왕', boss: true, map: 'hex', mods: {king: 1, shots: 6, rotate: true, rage: true}, rule: '대장 공과 함께 판의 속성이 수마다 바뀐다. 기세가 절반 아래로 떨어지면 대장 공이 하나 더 나타난다', say: ['감히 내 판에 앉다니.', '새벽닭이 울기 전에 끝내 주마.'], hurt: ['이놈이…!', '크하하! 재미있구나!'], win: ['천 년은 이르다.'], lose: ['닭이 우는구나. 오늘은 네가 이겼다.']},
};
export const POOLS = [['tal', 'jangseung', 'kkeopjil'], ['angae', 'bulkkun', 'munjigi', 'byeondeok'], ['gudusoe', 'eoreum', 'tujeon']];
export const BOSSES = ['kim', 'ssang', 'wang'];
export const ACTS = ['달밤 마당', '안개 숲', '붉은 달'];
export const HP = [90, 170, 360, 520, 800, 1350, 1900, 2900, 5200];

/** rar: 1 흔함 · 2 귀함 · 3 신묘함 */
export const RELICS = {
  maetdol: {name: '맷돌', rar: 1, desc: '묵으로 잡을 때마다 +10끗'},
  gawi: {name: '엿장수 가위', rar: 1, desc: '찌로 잡을 때마다 +10끗'},
  bojagi: {name: '비단 보자기', rar: 1, desc: '빠로 잡을 때마다 +10끗'},
  ppul: {name: '황소 뿔', rar: 1, desc: '한 수의 첫 번째 잡기에 +20끗'},
  kkwaenggwari: {name: '꽹과리', rar: 1, desc: '내 공이 쿠션에 맞을 때마다 +4끗 (한 수에 최대 +40)'},
  jumeoni: {name: '복주머니', rar: 1, desc: '판을 이길 때마다 엽전 +3냥'},
  jipsin: {name: '짚신', rar: 1, desc: '치는 힘이 25% 세진다'},
  deungjan: {name: '등잔', rar: 1, desc: '조준선이 길어지고, 맞은 공이 굴러갈 길까지 보인다'},
  horibyeong: {name: '호리병', rar: 2, desc: '판마다 한 번, 방금 친 수를 무를 수 있다'},
  bangmangi: {name: '도깨비 방망이', rar: 2, desc: '첫 번째로 잡은 자리에서 충격파가 터져 주변 공을 밀어낸다'},
  bangul: {name: '무당 방울', rar: 2, desc: '네 번째 잡기부터 잡을 때마다 +25끗'},
  gat: {name: '선비의 갓', rar: 2, desc: '마지막 수에는 배가 두 배가 된다'},
  hopae: {name: '호패', rar: 2, desc: '판마다 칠 수 있는 수 +1'},
  buk: {name: '큰북', rar: 2, desc: '잡힌 공이 더 세게 튕겨 나간다'},
  geoul: {name: '청동 거울', rar: 2, desc: '같은 속성끼리 비기면, 상대 공이 내가 이기는 속성으로 바뀐다'},
  gamtu: {name: '도깨비 감투', rar: 2, desc: '한 수에 한 번, 내 공을 빼앗기지 않게 지켜 준다'},
  garakji: {name: '쌍가락지', rar: 2, desc: '두 번째 잡기에 +2배'},
  yeopjeon: {name: '엽전 꾸러미', rar: 2, desc: '가진 엽전 1냥마다 +1끗으로 시작한다 (최대 +30)'},
  yut: {name: '윷가락', rar: 2, desc: '수마다 윷을 던진다. 도·개·걸·윷·모에 따라 +1~5배'},
  buchae: {name: '삼태극 부채', rar: 3, desc: '한 수에 묵·찌·빠를 모두 잡으면 배가 두 배가 된다'},
  hwaro: {name: '도깨비 화로', rar: 3, desc: '판마다 폭탄 공 둘이 놓이고, 폭발에 휘말린 공을 모두 잡는다'},
  siltarae: {name: '삼신 실타래', rar: 3, desc: '마지막으로 잡은 공이 덤으로 남아, 다음 수에 쓸 수 있다'},
  yeouiju: {name: '여의주', rar: 3, desc: '모든 수의 배가 1.5배가 된다'},
};
export const ENCHANTS = {
  soetmul: {name: '쇳물', desc: '묵직해져서 부딪힌 공을 더 멀리 밀어낸다'},
  geumchil: {name: '금칠', desc: '이 공이 직접 잡을 때마다 엽전 +1냥'},
  bulssi: {name: '불씨', desc: '이 공이 직접 잡을 때마다 +1배'},
  bunsin: {name: '분신', desc: '첫 잡기에 똑같은 공이 하나 더 튀어나온다'},
  dungap: {name: '둔갑', desc: '공을 잡으면 그 공의 속성으로 변한다. 혼자서도 연쇄가 이어진다'},
  geoin: {name: '거인', desc: '공이 커져서 맞히기 쉬워진다'},
};
export const BETS = {
  chain4: {text: '한 수에 4연쇄', coin: 4},
  tri: {text: '한 수에 묵·찌·빠 모두 잡기', coin: 3},
  noloss: {text: '공을 한 번도 빼앗기지 않고 이기기', coin: 3},
  bank2: {text: '쿠션치기로 두 번 잡기', coin: 3},
  quick: {text: '두 수 이상 남기고 이기기', coin: 3},
  half: {text: '한 수에 기세 절반 깎기', coin: 4},
};
export const YUT = [['도', 1, .22], ['개', 2, .34], ['걸', 3, .28], ['윷', 4, .11], ['모', 5, .05]];
