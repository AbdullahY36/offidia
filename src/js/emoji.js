// ---- 이모지 사전과 아이콘 고르기 ---------------------------------------------------
// [이모지, '한국어 키워드 영어 키워드', 분류]. 분류: people nature food activity travel objects symbols flags
const EMOJI_DATA = [
  ['😀', '활짝 웃음 기쁨 grin happy smile', 'people'], ['😃', '웃음 기쁨 smile happy', 'people'], ['😄', '웃음 행복 smile laugh', 'people'], ['😁', '씩 웃음 beam grin', 'people'],
  ['😆', '깔깔 웃음 laugh haha', 'people'], ['😅', '식은땀 웃음 sweat smile', 'people'], ['🤣', '빵터짐 웃겨 rofl lol', 'people'], ['😂', '웃픈 눈물 웃음 joy tears', 'people'],
  ['🙂', '미소 살짝 slight smile', 'people'], ['🙃', '거꾸로 upside down', 'people'], ['😉', '윙크 wink', 'people'], ['😊', '흐뭇 미소 blush smile', 'people'],
  ['😇', '천사 angel halo', 'people'], ['🥰', '사랑 하트 얼굴 love hearts', 'people'], ['😍', '하트 눈 반함 heart eyes love', 'people'], ['🤩', '별 눈 감탄 star struck', 'people'],
  ['😘', '뽀뽀 키스 kiss', 'people'], ['😋', '맛있다 냠냠 yum delicious', 'people'], ['😛', '메롱 혀 tongue', 'people'], ['😜', '메롱 윙크 장난 wink tongue', 'people'],
  ['🤪', '엉뚱 미침 zany crazy', 'people'], ['🤑', '돈 부자 money', 'people'], ['🤗', '포옹 안아 hug', 'people'], ['🤭', '입막음 웃음 giggle oops', 'people'],
  ['🤫', '쉿 조용 비밀 shh quiet secret', 'people'], ['🤔', '생각 고민 흠 thinking hmm', 'people'], ['🤐', '입 지퍼 비밀 zipper mouth', 'people'], ['🤨', '의심 눈썹 raised eyebrow', 'people'],
  ['😐', '무표정 neutral', 'people'], ['😑', '무표정 정색 expressionless', 'people'], ['😶', '말없음 입없음 no mouth silent', 'people'], ['😏', '능글 씨익 smirk', 'people'],
  ['😒', '시큰둥 불만 unamused', 'people'], ['🙄', '눈 굴림 한심 eye roll', 'people'], ['😬', '이 악물기 어색 grimace', 'people'], ['😌', '안도 평온 relieved calm', 'people'],
  ['😔', '시무룩 우울 pensive sad', 'people'], ['😪', '졸림 sleepy', 'people'], ['😴', '잠 수면 쿨쿨 sleep zzz', 'people'], ['😷', '마스크 아픔 mask sick', 'people'],
  ['🤒', '열 체온계 아픔 fever sick', 'people'], ['🤕', '부상 붕대 hurt bandage', 'people'], ['🤢', '메스꺼움 구역질 nauseated', 'people'], ['🤮', '구토 vomit', 'people'],
  ['🤧', '재채기 감기 sneeze cold', 'people'], ['🥵', '더움 더위 hot', 'people'], ['🥶', '추움 추위 cold freezing', 'people'], ['🥴', '어질 취함 woozy', 'people'],
  ['😵', '어지러움 기절 dizzy', 'people'], ['🤯', '충격 머리 폭발 mind blown', 'people'], ['🤠', '카우보이 cowboy', 'people'], ['🥳', '파티 축하 party celebrate', 'people'],
  ['😎', '선글라스 멋짐 cool sunglasses', 'people'], ['🤓', '안경 공부 범생 nerd', 'people'], ['🧐', '외알안경 관찰 monocle', 'people'], ['😕', '혼란 갸우뚱 confused', 'people'],
  ['😟', '걱정 worried', 'people'], ['🙁', '찡그림 frown', 'people'], ['😮', '놀람 입 벌림 surprised wow', 'people'], ['😯', '깜짝 hushed', 'people'],
  ['😲', '경악 놀람 astonished', 'people'], ['😳', '부끄러움 당황 flushed', 'people'], ['🥺', '애원 간절 pleading', 'people'], ['😦', '찡그림 놀람 frowning', 'people'],
  ['😨', '두려움 무서움 fearful scared', 'people'], ['😰', '불안 식은땀 anxious', 'people'], ['😥', '안타까움 실망 sad relieved', 'people'], ['😢', '눈물 슬픔 cry sad', 'people'],
  ['😭', '엉엉 울음 대성통곡 sob cry', 'people'], ['😱', '비명 공포 scream', 'people'], ['😖', '괴로움 confounded', 'people'], ['😣', '끙 참음 persevere', 'people'],
  ['😞', '실망 disappointed', 'people'], ['😓', '식은땀 힘듦 sweat', 'people'], ['😩', '지침 피곤 weary tired', 'people'], ['😫', '피곤 녹초 tired', 'people'],
  ['🥱', '하품 지루 yawn bored', 'people'], ['😤', '씩씩 콧김 분함 huff triumph', 'people'], ['😡', '화남 분노 angry rage', 'people'], ['😠', '화남 짜증 angry', 'people'],
  ['🤬', '욕 분노 cursing', 'people'], ['😈', '악마 웃음 devil', 'people'], ['👿', '악마 화남 imp', 'people'], ['💀', '해골 죽음 skull dead', 'people'],
  ['💩', '똥 poop', 'people'], ['🤡', '광대 삐에로 clown', 'people'], ['👻', '유령 귀신 ghost', 'people'], ['👽', '외계인 alien', 'people'],
  ['👾', '게임 괴물 외계 monster game', 'people'], ['🤖', '로봇 robot bot', 'people'], ['😺', '고양이 웃음 cat smile', 'people'], ['😻', '고양이 하트 cat love', 'people'],
  ['🙈', '원숭이 눈가림 안봐 see no evil', 'people'], ['🙉', '원숭이 귀막음 안들어 hear no evil', 'people'], ['🙊', '원숭이 입막음 말안해 speak no evil', 'people'],
  ['👋', '손 흔들기 안녕 인사 wave hello bye', 'people'], ['🤚', '손등 raised back hand', 'people'], ['✋', '손바닥 멈춤 hand stop high five', 'people'], ['🖖', '스팍 vulcan', 'people'],
  ['👌', '오케이 좋아 ok', 'people'], ['🤏', '조금 꼬집기 pinch small', 'people'], ['✌️', '브이 승리 평화 victory peace', 'people'], ['🤞', '행운 손가락 꼬기 fingers crossed luck', 'people'],
  ['🤟', '사랑해 손 love you', 'people'], ['🤘', '록 rock', 'people'], ['🤙', '전화해 샤카 call me', 'people'], ['👈', '왼쪽 가리킴 point left', 'people'],
  ['👉', '오른쪽 가리킴 point right', 'people'], ['👆', '위 가리킴 point up', 'people'], ['👇', '아래 가리킴 point down', 'people'], ['☝️', '검지 하나 위 index up', 'people'],
  ['👍', '좋아요 엄지 최고 thumbs up like good', 'people'], ['👎', '싫어요 엄지 아래 thumbs down dislike bad', 'people'], ['✊', '주먹 화이팅 fist', 'people'], ['👊', '주먹 펀치 punch', 'people'],
  ['👏', '박수 clap applause', 'people'], ['🙌', '만세 두손 hooray raised hands', 'people'], ['👐', '두손 펼침 open hands', 'people'], ['🤲', '두손 모음 palms up', 'people'],
  ['🤝', '악수 협력 계약 handshake deal', 'people'], ['🙏', '기도 부탁 감사 pray please thanks', 'people'], ['✍️', '글쓰기 필기 서명 writing', 'people'], ['💅', '매니큐어 네일 nail polish', 'people'],
  ['💪', '근육 힘 알통 운동 muscle strong', 'people'], ['🦵', '다리 leg', 'people'], ['🦶', '발 foot', 'people'], ['👂', '귀 듣기 ear', 'people'],
  ['👃', '코 nose', 'people'], ['🧠', '뇌 두뇌 생각 brain', 'people'], ['🦷', '이 치아 치과 tooth', 'people'], ['👀', '눈 보기 주목 eyes look', 'people'],
  ['👁️', '눈 eye', 'people'], ['👅', '혀 tongue', 'people'], ['👄', '입 입술 mouth lips', 'people'], ['👶', '아기 baby', 'people'],
  ['🧒', '아이 어린이 child', 'people'], ['👦', '소년 남자아이 boy', 'people'], ['👧', '소녀 여자아이 girl', 'people'], ['🧑', '사람 어른 person', 'people'],
  ['👨', '남자 man', 'people'], ['👩', '여자 woman', 'people'], ['🧓', '노인 older person', 'people'], ['👴', '할아버지 old man', 'people'],
  ['👵', '할머니 old woman', 'people'], ['👮', '경찰 police', 'people'], ['🕵️', '탐정 조사 detective', 'people'], ['💂', '근위병 guard', 'people'],
  ['👷', '건설 노동자 공사 construction worker', 'people'], ['🤴', '왕자 prince', 'people'], ['👸', '공주 princess', 'people'], ['🧙', '마법사 mage wizard', 'people'],
  ['🧚', '요정 fairy', 'people'], ['🧛', '뱀파이어 vampire', 'people'], ['🧜', '인어 merperson', 'people'], ['🧟', '좀비 zombie', 'people'],
  ['🎅', '산타 크리스마스 santa', 'people'], ['🦸', '슈퍼히어로 영웅 superhero', 'people'], ['🙋', '손들기 저요 질문 raising hand', 'people'], ['🙇', '절 사과 죄송 bow sorry', 'people'],
  ['🤦', '이마 짚기 한숨 facepalm', 'people'], ['🤷', '모름 어깨 으쓱 shrug', 'people'], ['💁', '안내 information desk', 'people'], ['🙅', '안돼 금지 엑스 no', 'people'],
  ['🙆', '오케이 동그라미 ok gesture', 'people'], ['🧑‍💻', '개발자 프로그래머 컴퓨터 technologist developer', 'people'], ['🧑‍🎓', '학생 졸업 student', 'people'], ['🧑‍🏫', '선생님 교사 teacher', 'people'],
  ['🧑‍⚕️', '의사 간호사 의료 health worker doctor', 'people'], ['🧑‍🍳', '요리사 셰프 cook chef', 'people'], ['🧑‍🔬', '과학자 연구원 scientist', 'people'], ['🧑‍🎨', '화가 예술가 artist', 'people'],
  ['🧑‍🚀', '우주비행사 astronaut', 'people'], ['🧑‍🌾', '농부 farmer', 'people'], ['🧑‍🔧', '정비사 수리 mechanic', 'people'], ['🧑‍💼', '직장인 회사원 office worker', 'people'],
  ['💃', '춤 댄스 여자 dancer', 'people'], ['🕺', '춤 댄스 남자 dancing', 'people'], ['🚶', '걷기 산책 walking', 'people'], ['🏃', '달리기 러닝 조깅 running', 'people'],
  ['🧘', '명상 요가 meditation yoga', 'people'], ['👫', '커플 남녀 couple', 'people'], ['👪', '가족 family', 'people'], ['👥', '사람들 팀 그룹 people team group', 'people'],
  ['👤', '사람 프로필 사용자 person profile user', 'people'], ['🗣️', '말하기 발표 speaking', 'people'], ['👣', '발자국 footprints', 'people'],
  ['👓', '안경 glasses', 'people'], ['🕶️', '선글라스 sunglasses', 'people'], ['👔', '넥타이 셔츠 정장 necktie shirt', 'people'], ['👕', '티셔츠 옷 tshirt', 'people'],
  ['👖', '청바지 바지 jeans', 'people'], ['🧣', '목도리 scarf', 'people'], ['🧤', '장갑 gloves', 'people'], ['🧥', '코트 외투 coat', 'people'],
  ['🧦', '양말 socks', 'people'], ['👗', '원피스 드레스 dress', 'people'], ['👘', '기모노 kimono', 'people'], ['👙', '비키니 수영복 bikini', 'people'],
  ['👜', '핸드백 가방 handbag', 'people'], ['🎒', '책가방 배낭 backpack', 'people'], ['👞', '구두 shoe', 'people'], ['👟', '운동화 sneaker', 'people'],
  ['👠', '하이힐 high heel', 'people'], ['👑', '왕관 crown', 'people'], ['🎩', '모자 신사 top hat', 'people'], ['🧢', '모자 캡 cap', 'people'],
  ['🎓', '학사모 졸업 graduation', 'people'], ['⛑️', '안전모 헬멧 helmet', 'people'], ['💄', '립스틱 화장 lipstick', 'people'], ['💍', '반지 결혼 ring', 'people'],
  ['💎', '보석 다이아몬드 gem diamond', 'people'], ['☂️', '우산 umbrella', 'people'],

  ['🐶', '강아지 개 dog puppy', 'nature'], ['🐱', '고양이 cat', 'nature'], ['🐭', '쥐 mouse', 'nature'], ['🐹', '햄스터 hamster', 'nature'],
  ['🐰', '토끼 rabbit bunny', 'nature'], ['🦊', '여우 fox', 'nature'], ['🐻', '곰 bear', 'nature'], ['🐼', '판다 panda', 'nature'],
  ['🐨', '코알라 koala', 'nature'], ['🐯', '호랑이 tiger', 'nature'], ['🦁', '사자 lion', 'nature'], ['🐮', '소 cow', 'nature'],
  ['🐷', '돼지 pig', 'nature'], ['🐸', '개구리 frog', 'nature'], ['🐵', '원숭이 monkey', 'nature'], ['🐔', '닭 chicken', 'nature'],
  ['🐧', '펭귄 penguin', 'nature'], ['🐦', '새 bird', 'nature'], ['🐤', '병아리 chick', 'nature'], ['🦆', '오리 duck', 'nature'],
  ['🦅', '독수리 eagle', 'nature'], ['🦉', '부엉이 올빼미 owl', 'nature'], ['🦇', '박쥐 bat', 'nature'], ['🐺', '늑대 wolf', 'nature'],
  ['🐗', '멧돼지 boar', 'nature'], ['🐴', '말 horse', 'nature'], ['🦄', '유니콘 unicorn', 'nature'], ['🐝', '벌 꿀벌 bee', 'nature'],
  ['🐛', '애벌레 벌레 bug', 'nature'], ['🦋', '나비 butterfly', 'nature'], ['🐌', '달팽이 snail', 'nature'], ['🐞', '무당벌레 ladybug', 'nature'],
  ['🐜', '개미 ant', 'nature'], ['🕷️', '거미 spider', 'nature'], ['🦂', '전갈 scorpion', 'nature'], ['🦟', '모기 mosquito', 'nature'],
  ['🐢', '거북이 turtle', 'nature'], ['🐍', '뱀 snake', 'nature'], ['🦎', '도마뱀 lizard', 'nature'], ['🦖', '공룡 티라노 dinosaur trex', 'nature'],
  ['🦕', '공룡 dinosaur sauropod', 'nature'], ['🐙', '문어 octopus', 'nature'], ['🦑', '오징어 squid', 'nature'], ['🦐', '새우 shrimp', 'nature'],
  ['🦀', '게 crab', 'nature'], ['🐡', '복어 blowfish', 'nature'], ['🐠', '열대어 물고기 tropical fish', 'nature'], ['🐟', '물고기 생선 fish', 'nature'],
  ['🐬', '돌고래 dolphin', 'nature'], ['🐳', '고래 whale', 'nature'], ['🦈', '상어 shark', 'nature'], ['🐊', '악어 crocodile', 'nature'],
  ['🐅', '호랑이 tiger', 'nature'], ['🐆', '표범 leopard', 'nature'], ['🦓', '얼룩말 zebra', 'nature'], ['🦍', '고릴라 gorilla', 'nature'],
  ['🐘', '코끼리 elephant', 'nature'], ['🦛', '하마 hippo', 'nature'], ['🦏', '코뿔소 rhino', 'nature'], ['🐪', '낙타 camel', 'nature'],
  ['🦒', '기린 giraffe', 'nature'], ['🦘', '캥거루 kangaroo', 'nature'], ['🐂', '황소 ox', 'nature'], ['🐎', '경주마 말 horse racing', 'nature'],
  ['🐖', '돼지 pig', 'nature'], ['🐑', '양 sheep', 'nature'], ['🐐', '염소 goat', 'nature'], ['🦌', '사슴 deer', 'nature'],
  ['🐕', '개 dog', 'nature'], ['🐩', '푸들 poodle', 'nature'], ['🐈', '고양이 cat', 'nature'], ['🐓', '수탉 rooster', 'nature'],
  ['🦃', '칠면조 turkey', 'nature'], ['🦚', '공작 peacock', 'nature'], ['🦜', '앵무새 parrot', 'nature'], ['🦢', '백조 swan', 'nature'],
  ['🕊️', '비둘기 평화 dove peace', 'nature'], ['🐇', '토끼 rabbit', 'nature'], ['🦝', '너구리 raccoon', 'nature'], ['🦔', '고슴도치 hedgehog', 'nature'],
  ['🐿️', '다람쥐 squirrel chipmunk', 'nature'], ['🐾', '발자국 동물 paw prints', 'nature'], ['🐉', '용 dragon', 'nature'], ['🌵', '선인장 cactus', 'nature'],
  ['🎄', '크리스마스 트리 christmas tree', 'nature'], ['🌲', '나무 상록수 소나무 evergreen tree', 'nature'], ['🌳', '나무 tree', 'nature'], ['🌴', '야자수 palm tree', 'nature'],
  ['🌱', '새싹 싹 seedling sprout', 'nature'], ['🌿', '허브 풀 잎 herb', 'nature'], ['☘️', '토끼풀 클로버 shamrock', 'nature'], ['🍀', '네잎클로버 행운 four leaf clover luck', 'nature'],
  ['🎍', '대나무 bamboo', 'nature'], ['🍃', '잎 바람 leaves', 'nature'], ['🍂', '낙엽 가을 fallen leaf autumn', 'nature'], ['🍁', '단풍 가을 maple leaf', 'nature'],
  ['🍄', '버섯 mushroom', 'nature'], ['🌾', '벼 곡식 rice plant', 'nature'], ['💐', '꽃다발 bouquet', 'nature'], ['🌷', '튤립 tulip', 'nature'],
  ['🌹', '장미 rose', 'nature'], ['🥀', '시든 꽃 wilted', 'nature'], ['🌺', '히비스커스 꽃 hibiscus', 'nature'], ['🌸', '벚꽃 봄 cherry blossom spring', 'nature'],
  ['🌼', '꽃 blossom', 'nature'], ['🌻', '해바라기 sunflower', 'nature'], ['🌞', '해 태양 얼굴 sun face', 'nature'], ['🌝', '보름달 얼굴 full moon face', 'nature'],
  ['🌚', '그믐달 얼굴 new moon face', 'nature'], ['🌕', '보름달 full moon', 'nature'], ['🌙', '초승달 달 밤 crescent moon night', 'nature'], ['🌎', '지구 세계 아메리카 earth world globe', 'nature'],
  ['🌍', '지구 세계 유럽 아프리카 earth world globe', 'nature'], ['🌏', '지구 세계 아시아 earth world globe asia', 'nature'], ['🪐', '행성 토성 planet saturn', 'nature'], ['💫', '어질 별 dizzy star', 'nature'],
  ['⭐', '별 즐겨찾기 star favorite', 'nature'], ['🌟', '반짝 별 glowing star', 'nature'], ['✨', '반짝반짝 새로운 sparkles new', 'nature'], ['⚡', '번개 전기 빠름 lightning zap fast', 'nature'],
  ['☄️', '혜성 comet', 'nature'], ['💥', '폭발 충돌 boom collision', 'nature'], ['🔥', '불 화재 인기 fire hot', 'nature'], ['🌪️', '토네이도 회오리 tornado', 'nature'],
  ['🌈', '무지개 rainbow', 'nature'], ['☀️', '해 맑음 태양 sun sunny', 'nature'], ['🌤️', '구름 조금 맑음 partly sunny', 'nature'], ['⛅', '구름 해 partly cloudy', 'nature'],
  ['☁️', '구름 흐림 cloud', 'nature'], ['🌧️', '비 rain', 'nature'], ['⛈️', '천둥 번개 비 thunderstorm', 'nature'], ['🌩️', '번개 구름 lightning', 'nature'],
  ['❄️', '눈 눈송이 겨울 snowflake winter', 'nature'], ['☃️', '눈사람 눈 snowman snow', 'nature'], ['⛄', '눈사람 snowman', 'nature'], ['🌬️', '바람 wind', 'nature'],
  ['💨', '바람 휙 빠름 dash wind', 'nature'], ['💧', '물방울 물 droplet water', 'nature'], ['💦', '땀 물 sweat splash', 'nature'], ['☔', '우산 비 umbrella rain', 'nature'],
  ['🌊', '파도 바다 wave ocean sea', 'nature'], ['🌫️', '안개 fog', 'nature'],

  ['🍏', '풋사과 사과 green apple', 'food'], ['🍎', '사과 apple', 'food'], ['🍐', '배 pear', 'food'], ['🍊', '귤 오렌지 tangerine orange', 'food'],
  ['🍋', '레몬 lemon', 'food'], ['🍌', '바나나 banana', 'food'], ['🍉', '수박 watermelon', 'food'], ['🍇', '포도 grapes', 'food'],
  ['🍓', '딸기 strawberry', 'food'], ['🍈', '멜론 melon', 'food'], ['🍒', '체리 cherries', 'food'], ['🍑', '복숭아 peach', 'food'],
  ['🥭', '망고 mango', 'food'], ['🍍', '파인애플 pineapple', 'food'], ['🥥', '코코넛 coconut', 'food'], ['🥝', '키위 kiwi', 'food'],
  ['🍅', '토마토 tomato', 'food'], ['🍆', '가지 eggplant', 'food'], ['🥑', '아보카도 avocado', 'food'], ['🥦', '브로콜리 broccoli', 'food'],
  ['🥬', '배추 채소 leafy green', 'food'], ['🥒', '오이 cucumber', 'food'], ['🌶️', '고추 매운 pepper spicy', 'food'], ['🌽', '옥수수 corn', 'food'],
  ['🥕', '당근 carrot', 'food'], ['🧄', '마늘 garlic', 'food'], ['🧅', '양파 onion', 'food'], ['🥔', '감자 potato', 'food'],
  ['🍠', '고구마 sweet potato', 'food'], ['🥐', '크루아상 croissant', 'food'], ['🥯', '베이글 bagel', 'food'], ['🍞', '식빵 빵 bread', 'food'],
  ['🥖', '바게트 baguette', 'food'], ['🥨', '프레첼 pretzel', 'food'], ['🧀', '치즈 cheese', 'food'], ['🥚', '달걀 계란 egg', 'food'],
  ['🍳', '계란 프라이 요리 cooking fried egg', 'food'], ['🧈', '버터 butter', 'food'], ['🥞', '팬케이크 pancakes', 'food'], ['🧇', '와플 waffle', 'food'],
  ['🥓', '베이컨 bacon', 'food'], ['🥩', '고기 스테이크 meat steak', 'food'], ['🍗', '닭다리 치킨 chicken leg', 'food'], ['🍖', '고기 뼈 meat bone', 'food'],
  ['🌭', '핫도그 hot dog', 'food'], ['🍔', '햄버거 hamburger burger', 'food'], ['🍟', '감자튀김 fries', 'food'], ['🍕', '피자 pizza', 'food'],
  ['🥪', '샌드위치 sandwich', 'food'], ['🥙', '케밥 stuffed flatbread', 'food'], ['🌮', '타코 taco', 'food'], ['🌯', '부리토 burrito', 'food'],
  ['🥗', '샐러드 salad', 'food'], ['🥘', '찌개 전골 냄비 요리 stew pan', 'food'], ['🍝', '스파게티 파스타 spaghetti pasta', 'food'], ['🍜', '라면 국수 ramen noodle', 'food'],
  ['🍲', '찌개 국 탕 pot of food stew', 'food'], ['🍛', '카레 curry', 'food'], ['🍣', '초밥 스시 sushi', 'food'], ['🍱', '도시락 bento', 'food'],
  ['🥟', '만두 dumpling', 'food'], ['🍤', '새우튀김 fried shrimp', 'food'], ['🍙', '주먹밥 삼각김밥 rice ball', 'food'], ['🍚', '밥 쌀밥 rice', 'food'],
  ['🍘', '쌀과자 전병 rice cracker', 'food'], ['🍥', '어묵 fish cake', 'food'], ['🥮', '월병 moon cake', 'food'], ['🍢', '꼬치 오뎅 oden', 'food'],
  ['🍡', '경단 당고 dango', 'food'], ['🍧', '빙수 shaved ice', 'food'], ['🍨', '아이스크림 ice cream', 'food'], ['🍦', '소프트 아이스크림 soft ice cream', 'food'],
  ['🥧', '파이 pie', 'food'], ['🧁', '컵케이크 cupcake', 'food'], ['🍰', '케이크 조각 cake', 'food'], ['🎂', '생일 케이크 birthday cake', 'food'],
  ['🍮', '푸딩 pudding custard', 'food'], ['🍭', '막대사탕 lollipop', 'food'], ['🍬', '사탕 candy', 'food'], ['🍫', '초콜릿 chocolate', 'food'],
  ['🍿', '팝콘 popcorn', 'food'], ['🍩', '도넛 doughnut', 'food'], ['🍪', '쿠키 cookie', 'food'], ['🌰', '밤 chestnut', 'food'],
  ['🥜', '땅콩 peanuts', 'food'], ['🍯', '꿀 honey', 'food'], ['🥛', '우유 milk', 'food'], ['🍼', '젖병 baby bottle', 'food'],
  ['☕', '커피 차 coffee', 'food'], ['🍵', '녹차 차 tea', 'food'], ['🧃', '주스 팩 juice box', 'food'], ['🥤', '음료 컵 탄산 soda cup', 'food'],
  ['🧋', '버블티 bubble tea', 'food'], ['🍶', '사케 술 sake', 'food'], ['🍺', '맥주 beer', 'food'], ['🍻', '건배 맥주 cheers beers', 'food'],
  ['🥂', '건배 샴페인 clink toast', 'food'], ['🍷', '와인 wine', 'food'], ['🥃', '위스키 whisky', 'food'], ['🍸', '칵테일 cocktail', 'food'],
  ['🍹', '열대 음료 tropical drink', 'food'], ['🍾', '샴페인 축하 champagne', 'food'], ['🧊', '얼음 ice', 'food'], ['🥄', '숟가락 spoon', 'food'],
  ['🍴', '포크 나이프 식사 fork knife', 'food'], ['🍽️', '식사 접시 식당 plate dinner', 'food'], ['🥢', '젓가락 chopsticks', 'food'], ['🧂', '소금 salt', 'food'],

  ['⚽', '축구 soccer football', 'activity'], ['🏀', '농구 basketball', 'activity'], ['🏈', '미식축구 american football', 'activity'], ['⚾', '야구 baseball', 'activity'],
  ['🥎', '소프트볼 softball', 'activity'], ['🎾', '테니스 tennis', 'activity'], ['🏐', '배구 volleyball', 'activity'], ['🏉', '럭비 rugby', 'activity'],
  ['🎱', '당구 billiards', 'activity'], ['🏓', '탁구 ping pong', 'activity'], ['🏸', '배드민턴 badminton', 'activity'], ['🏒', '하키 hockey', 'activity'],
  ['⛳', '골프 golf', 'activity'], ['🏹', '활 양궁 archery bow', 'activity'], ['🎣', '낚시 fishing', 'activity'], ['🥊', '권투 복싱 boxing', 'activity'],
  ['🥋', '도복 태권도 유도 martial arts', 'activity'], ['⛸️', '스케이트 ice skate', 'activity'], ['🎿', '스키 ski', 'activity'], ['🏂', '스노보드 snowboard', 'activity'],
  ['🏋️', '역도 헬스 운동 weight lifting gym', 'activity'], ['🤸', '체조 옆구르기 cartwheel', 'activity'], ['⛹️', '농구 드리블 bouncing ball', 'activity'], ['🤾', '핸드볼 handball', 'activity'],
  ['🏌️', '골프 golfing', 'activity'], ['🏄', '서핑 surfing', 'activity'], ['🏊', '수영 swimming', 'activity'], ['🚣', '조정 보트 rowing', 'activity'],
  ['🧗', '암벽 등반 클라이밍 climbing', 'activity'], ['🚴', '자전거 사이클 cycling biking', 'activity'], ['🚵', '산악자전거 mountain biking', 'activity'], ['🏆', '트로피 우승 trophy win', 'activity'],
  ['🥇', '금메달 1등 gold medal first', 'activity'], ['🥈', '은메달 2등 silver medal second', 'activity'], ['🥉', '동메달 3등 bronze medal third', 'activity'], ['🏅', '메달 medal', 'activity'],
  ['🎖️', '훈장 military medal', 'activity'], ['🎗️', '리본 ribbon', 'activity'], ['🎫', '티켓 표 ticket', 'activity'], ['🎟️', '입장권 티켓 admission ticket', 'activity'],
  ['🎪', '서커스 circus', 'activity'], ['🎭', '연극 공연 가면 theater', 'activity'], ['🎨', '팔레트 미술 그림 디자인 art palette design', 'activity'], ['🎬', '영화 슬레이트 movie clapper', 'activity'],
  ['🎤', '마이크 노래 microphone sing', 'activity'], ['🎧', '헤드폰 음악 headphone', 'activity'], ['🎼', '악보 score', 'activity'], ['🎹', '피아노 건반 piano keyboard', 'activity'],
  ['🥁', '드럼 북 drum', 'activity'], ['🎷', '색소폰 saxophone', 'activity'], ['🎺', '트럼펫 trumpet', 'activity'], ['🎸', '기타 guitar', 'activity'],
  ['🎻', '바이올린 violin', 'activity'], ['🎲', '주사위 무작위 dice random', 'activity'], ['♟️', '체스 말 chess pawn', 'activity'], ['🎯', '과녁 목표 다트 target goal dart', 'activity'],
  ['🎳', '볼링 bowling', 'activity'], ['🎮', '게임 패드 video game', 'activity'], ['🎰', '슬롯머신 slot machine', 'activity'], ['🧩', '퍼즐 조각 puzzle', 'activity'],
  ['🪁', '연 kite', 'activity'], ['🎈', '풍선 balloon', 'activity'], ['🎉', '축하 파티 폭죽 party tada celebrate', 'activity'], ['🎊', '축하 색종이 confetti', 'activity'],
  ['🎁', '선물 gift present', 'activity'], ['🎀', '리본 ribbon bow', 'activity'], ['🎃', '호박 할로윈 pumpkin halloween', 'activity'], ['🎆', '불꽃놀이 fireworks', 'activity'],
  ['🎇', '불꽃 sparkler', 'activity'], ['🧨', '폭죽 firecracker', 'activity'], ['🧶', '털실 뜨개질 yarn', 'activity'], ['🧵', '실 바느질 thread', 'activity'],

  ['🚗', '자동차 차 car', 'travel'], ['🚕', '택시 taxi', 'travel'], ['🚙', '차 suv', 'travel'], ['🚌', '버스 bus', 'travel'],
  ['🏎️', '경주차 racing car', 'travel'], ['🚓', '경찰차 police car', 'travel'], ['🚑', '구급차 ambulance', 'travel'], ['🚒', '소방차 fire engine', 'travel'],
  ['🚐', '승합차 미니버스 minibus', 'travel'], ['🚚', '트럭 배송 택배 truck delivery', 'travel'], ['🚛', '화물차 트럭 lorry', 'travel'], ['🚜', '트랙터 tractor', 'travel'],
  ['🛵', '스쿠터 scooter', 'travel'], ['🏍️', '오토바이 motorcycle', 'travel'], ['🚲', '자전거 bicycle bike', 'travel'], ['🛴', '킥보드 kick scooter', 'travel'],
  ['🚨', '경광등 긴급 경보 siren alert', 'travel'], ['🚥', '신호등 traffic light', 'travel'], ['🚦', '신호등 traffic light', 'travel'], ['🚧', '공사 중 construction', 'travel'],
  ['⛽', '주유소 gas fuel', 'travel'], ['🚏', '버스 정류장 bus stop', 'travel'], ['🚃', '전차 기차 railway car', 'travel'], ['🚄', '고속열차 ktx 기차 bullet train', 'travel'],
  ['🚅', '고속열차 신칸센 bullet train', 'travel'], ['🚆', '기차 train', 'travel'], ['🚇', '지하철 subway metro', 'travel'], ['🚉', '역 station', 'travel'],
  ['🚂', '증기 기관차 locomotive', 'travel'], ['✈️', '비행기 여행 airplane travel', 'travel'], ['🛫', '이륙 출발 departure', 'travel'], ['🛬', '착륙 도착 arrival', 'travel'],
  ['🚁', '헬리콥터 helicopter', 'travel'], ['🚀', '로켓 출시 발사 rocket launch', 'travel'], ['🛸', '유에프오 ufo', 'travel'], ['🛰️', '인공위성 satellite', 'travel'],
  ['⛵', '요트 돛단배 sailboat', 'travel'], ['🚤', '보트 speedboat', 'travel'], ['🛳️', '여객선 크루즈 cruise ship', 'travel'], ['🚢', '배 선박 ship', 'travel'],
  ['⚓', '닻 anchor', 'travel'], ['🗺️', '지도 map', 'travel'], ['🧭', '나침반 compass', 'travel'], ['🗿', '모아이 moai', 'travel'],
  ['🗽', '자유의 여신상 statue of liberty', 'travel'], ['🗼', '도쿄 타워 tower', 'travel'], ['🏰', '성 castle', 'travel'], ['🏯', '일본 성 castle', 'travel'],
  ['🏟️', '경기장 stadium', 'travel'], ['🎡', '관람차 ferris wheel', 'travel'], ['🎢', '롤러코스터 roller coaster', 'travel'], ['🎠', '회전목마 carousel', 'travel'],
  ['⛲', '분수 fountain', 'travel'], ['⛱️', '파라솔 해변 beach umbrella', 'travel'], ['🏖️', '해변 바닷가 휴가 beach vacation', 'travel'], ['🏝️', '섬 무인도 island', 'travel'],
  ['🏜️', '사막 desert', 'travel'], ['🌋', '화산 volcano', 'travel'], ['⛰️', '산 mountain', 'travel'], ['🏔️', '설산 snow mountain', 'travel'],
  ['🗻', '후지산 mount fuji', 'travel'], ['🏕️', '캠핑 야영 camping', 'travel'], ['⛺', '텐트 tent', 'travel'], ['🏠', '집 home house', 'travel'],
  ['🏡', '집 정원 house garden', 'travel'], ['🏘️', '주택가 마을 houses', 'travel'], ['🏗️', '건설 공사 크레인 construction', 'travel'], ['🏭', '공장 factory', 'travel'],
  ['🏢', '회사 빌딩 사무실 office building', 'travel'], ['🏬', '백화점 department store', 'travel'], ['🏣', '우체국 post office', 'travel'], ['🏥', '병원 hospital', 'travel'],
  ['🏦', '은행 bank', 'travel'], ['🏨', '호텔 hotel', 'travel'], ['🏪', '편의점 convenience store', 'travel'], ['🏫', '학교 school', 'travel'],
  ['🏛️', '박물관 관공서 고전 건물 classical building museum', 'travel'], ['⛪', '교회 church', 'travel'], ['🕌', '모스크 mosque', 'travel'], ['⛩️', '신사 shrine', 'travel'],
  ['🛣️', '고속도로 motorway', 'travel'], ['🛤️', '철길 railway track', 'travel'], ['🌅', '일출 해돋이 sunrise', 'travel'], ['🌄', '산 일출 sunrise mountains', 'travel'],
  ['🌠', '별똥별 shooting star', 'travel'], ['🌇', '노을 도시 sunset city', 'travel'], ['🌆', '저녁 도시 cityscape dusk', 'travel'], ['🏙️', '도시 cityscape', 'travel'],
  ['🌃', '밤 도시 야경 night city', 'travel'], ['🌌', '은하수 우주 milky way galaxy', 'travel'], ['🌉', '다리 야경 bridge night', 'travel'], ['🧳', '여행 가방 캐리어 luggage', 'travel'],

  ['⌚', '손목시계 watch', 'objects'], ['📱', '휴대폰 스마트폰 모바일 phone mobile', 'objects'], ['💻', '노트북 컴퓨터 laptop computer', 'objects'], ['⌨️', '키보드 keyboard', 'objects'],
  ['🖥️', '컴퓨터 모니터 desktop', 'objects'], ['🖨️', '프린터 인쇄 printer', 'objects'], ['🖱️', '마우스 mouse', 'objects'], ['💽', '디스크 minidisc', 'objects'],
  ['💾', '저장 플로피 디스크 save floppy', 'objects'], ['💿', '씨디 cd disc', 'objects'], ['📷', '카메라 사진 camera photo', 'objects'], ['📸', '카메라 플래시 사진 camera flash', 'objects'],
  ['📹', '비디오 카메라 영상 video camera', 'objects'], ['🎥', '영화 카메라 촬영 movie camera', 'objects'], ['📞', '전화 수화기 phone call', 'objects'], ['☎️', '전화 telephone', 'objects'],
  ['📟', '삐삐 호출기 pager', 'objects'], ['📠', '팩스 fax', 'objects'], ['📺', '텔레비전 티비 tv', 'objects'], ['📻', '라디오 radio', 'objects'],
  ['🎙️', '마이크 녹음 팟캐스트 studio microphone podcast', 'objects'], ['⏱️', '스톱워치 stopwatch', 'objects'], ['⏲️', '타이머 timer', 'objects'], ['⏰', '알람 시계 alarm clock', 'objects'],
  ['🕰️', '탁상시계 clock', 'objects'], ['⌛', '모래시계 hourglass', 'objects'], ['⏳', '모래시계 대기 진행 hourglass waiting', 'objects'], ['📡', '안테나 위성 satellite antenna', 'objects'],
  ['🔋', '배터리 건전지 battery', 'objects'], ['🔌', '플러그 전원 연결 plug', 'objects'], ['💡', '전구 아이디어 bulb idea', 'objects'], ['🔦', '손전등 flashlight', 'objects'],
  ['🕯️', '촛불 양초 candle', 'objects'], ['🧯', '소화기 fire extinguisher', 'objects'], ['🛢️', '드럼통 기름 oil drum', 'objects'], ['💸', '돈 날개 지출 money wings', 'objects'],
  ['💵', '달러 지폐 돈 dollar money', 'objects'], ['💴', '엔 지폐 yen', 'objects'], ['💶', '유로 지폐 euro', 'objects'], ['💷', '파운드 지폐 pound', 'objects'],
  ['💰', '돈 자루 예산 money bag budget', 'objects'], ['💳', '신용카드 결제 credit card payment', 'objects'], ['🧾', '영수증 receipt', 'objects'], ['⚖️', '저울 법 균형 scale law balance', 'objects'],
  ['🧰', '공구함 도구 toolbox', 'objects'], ['🔧', '렌치 스패너 설정 wrench', 'objects'], ['🔨', '망치 hammer', 'objects'], ['⚒️', '망치 곡괭이 hammer pick', 'objects'],
  ['🛠️', '도구 수리 공구 tools', 'objects'], ['⛏️', '곡괭이 pick', 'objects'], ['🔩', '볼트 너트 nut bolt', 'objects'], ['⚙️', '톱니바퀴 설정 gear settings', 'objects'],
  ['🧱', '벽돌 brick', 'objects'], ['⛓️', '사슬 체인 chains', 'objects'], ['🧲', '자석 magnet', 'objects'], ['🔫', '물총 총 pistol', 'objects'],
  ['💣', '폭탄 bomb', 'objects'], ['🔪', '칼 식칼 knife', 'objects'], ['🗡️', '단검 dagger', 'objects'], ['⚔️', '칼 검 전투 swords', 'objects'],
  ['🛡️', '방패 보안 shield security', 'objects'], ['🔮', '수정구슬 예측 crystal ball', 'objects'], ['📿', '염주 묵주 beads', 'objects'], ['🧿', '부적 나자르 nazar amulet', 'objects'],
  ['💈', '이발소 barber', 'objects'], ['⚗️', '증류기 화학 alembic', 'objects'], ['🔭', '망원경 telescope', 'objects'], ['🔬', '현미경 연구 과학 microscope science', 'objects'],
  ['🧪', '시험관 실험 테스트 test tube experiment', 'objects'], ['🧫', '배양 접시 petri dish', 'objects'], ['🧬', '디엔에이 유전자 dna', 'objects'], ['💊', '알약 약 pill medicine', 'objects'],
  ['💉', '주사 백신 syringe vaccine', 'objects'], ['🩺', '청진기 진료 stethoscope', 'objects'], ['🩹', '반창고 bandage', 'objects'], ['🌡️', '온도계 thermometer', 'objects'],
  ['🧹', '빗자루 청소 broom clean', 'objects'], ['🧺', '바구니 basket', 'objects'], ['🧻', '휴지 toilet paper', 'objects'], ['🚽', '변기 화장실 toilet', 'objects'],
  ['🚿', '샤워 shower', 'objects'], ['🛁', '욕조 목욕 bathtub', 'objects'], ['🧼', '비누 soap', 'objects'], ['🧽', '스펀지 sponge', 'objects'],
  ['🧴', '로션 병 lotion bottle', 'objects'], ['🛎️', '호출 벨 bell service', 'objects'], ['🔑', '열쇠 키 key', 'objects'], ['🗝️', '옛 열쇠 old key', 'objects'],
  ['🚪', '문 door', 'objects'], ['🛋️', '소파 sofa couch', 'objects'], ['🛏️', '침대 bed', 'objects'], ['🧸', '곰인형 teddy bear', 'objects'],
  ['🖼️', '액자 그림 picture frame', 'objects'], ['🛍️', '쇼핑백 쇼핑 shopping bags', 'objects'], ['🛒', '장바구니 카트 쇼핑 shopping cart', 'objects'], ['📦', '상자 택배 패키지 package box', 'objects'],
  ['✉️', '편지 봉투 메일 envelope mail', 'objects'], ['📧', '이메일 email', 'objects'], ['📩', '받은 편지 envelope arrow', 'objects'], ['📨', '수신 편지 incoming envelope', 'objects'],
  ['💌', '러브레터 love letter', 'objects'], ['📥', '받은편지함 수신 다운로드 inbox', 'objects'], ['📤', '보낸편지함 발신 업로드 outbox', 'objects'], ['📫', '우편함 mailbox', 'objects'],
  ['📮', '우체통 postbox', 'objects'], ['📯', '나팔 postal horn', 'objects'], ['📜', '두루마리 문서 scroll', 'objects'], ['📃', '문서 페이지 page curl', 'objects'],
  ['📄', '문서 페이지 종이 page document', 'objects'], ['📑', '책갈피 탭 문서 bookmark tabs', 'objects'], ['📊', '막대 그래프 차트 통계 bar chart', 'objects'], ['📈', '상승 그래프 성장 chart up growth', 'objects'],
  ['📉', '하락 그래프 감소 chart down', 'objects'], ['🗒️', '메모장 수첩 notepad', 'objects'], ['🗓️', '달력 일정 calendar', 'objects'], ['📆', '달력 날짜 calendar date', 'objects'],
  ['📅', '달력 일정 calendar', 'objects'], ['🗑️', '휴지통 삭제 trash', 'objects'], ['📇', '카드 색인 명함 card index', 'objects'], ['🗃️', '카드 파일 상자 보관 card file box', 'objects'],
  ['🗳️', '투표함 ballot box', 'objects'], ['🗄️', '서류함 캐비닛 file cabinet', 'objects'], ['📋', '클립보드 목록 clipboard', 'objects'], ['📁', '폴더 folder', 'objects'],
  ['📂', '열린 폴더 open folder', 'objects'], ['🗂️', '색인 분류 데이터베이스 dividers database', 'objects'], ['🗞️', '신문 뉴스 newspaper', 'objects'], ['📰', '신문 뉴스 기사 newspaper news', 'objects'],
  ['📓', '공책 노트 notebook', 'objects'], ['📔', '공책 노트 notebook', 'objects'], ['📒', '장부 노트 ledger', 'objects'], ['📕', '빨간 책 closed book red', 'objects'],
  ['📗', '초록 책 green book', 'objects'], ['📘', '파란 책 blue book', 'objects'], ['📙', '주황 책 orange book', 'objects'], ['📚', '책 도서 독서 books library', 'objects'],
  ['📖', '펼친 책 독서 open book read', 'objects'], ['🔖', '책갈피 북마크 bookmark', 'objects'], ['🧷', '옷핀 safety pin', 'objects'], ['🔗', '링크 연결 link', 'objects'],
  ['📎', '클립 첨부 paperclip attach', 'objects'], ['🖇️', '클립 연결 paperclips', 'objects'], ['📐', '삼각자 triangular ruler', 'objects'], ['📏', '자 ruler', 'objects'],
  ['🧮', '주판 계산 abacus', 'objects'], ['📌', '압정 핀 고정 pushpin pin', 'objects'], ['📍', '위치 핀 장소 round pushpin location', 'objects'], ['✂️', '가위 자르기 scissors cut', 'objects'],
  ['🖊️', '펜 pen', 'objects'], ['🖋️', '만년필 fountain pen', 'objects'], ['✒️', '펜촉 nib', 'objects'], ['🖌️', '붓 paintbrush', 'objects'],
  ['🖍️', '크레용 crayon', 'objects'], ['📝', '메모 노트 작성 memo note write', 'objects'], ['✏️', '연필 편집 pencil edit', 'objects'], ['🔍', '돋보기 검색 찾기 search magnifier', 'objects'],
  ['🔎', '돋보기 검색 search', 'objects'], ['🔏', '잠금 펜 locked pen', 'objects'], ['🔐', '잠금 열쇠 locked key', 'objects'], ['🔒', '잠금 자물쇠 보안 lock locked', 'objects'],
  ['🔓', '잠금 해제 열림 unlock', 'objects'], ['🏷️', '태그 라벨 꼬리표 tag label', 'objects'], ['🔔', '종 알림 bell notification', 'objects'], ['🔕', '알림 끔 무음 bell off mute', 'objects'],
  ['📣', '확성기 응원 megaphone', 'objects'], ['📢', '확성기 공지 loudspeaker announcement', 'objects'], ['🔈', '스피커 소리 speaker', 'objects'], ['🔊', '스피커 큰 소리 loud', 'objects'],
  ['🔇', '음소거 mute', 'objects'], ['🎵', '음표 음악 music note', 'objects'], ['🎶', '음표 음악 노래 music notes', 'objects'], ['🪑', '의자 chair', 'objects'],

  ['❤️', '빨간 하트 사랑 red heart love', 'symbols'], ['🧡', '주황 하트 orange heart', 'symbols'], ['💛', '노란 하트 yellow heart', 'symbols'], ['💚', '초록 하트 green heart', 'symbols'],
  ['💙', '파란 하트 blue heart', 'symbols'], ['💜', '보라 하트 purple heart', 'symbols'], ['🖤', '검은 하트 black heart', 'symbols'], ['🤍', '흰 하트 white heart', 'symbols'],
  ['🤎', '갈색 하트 brown heart', 'symbols'], ['💔', '깨진 하트 이별 broken heart', 'symbols'], ['❣️', '하트 느낌표 heart exclamation', 'symbols'], ['💕', '두 하트 two hearts', 'symbols'],
  ['💞', '회전 하트 revolving hearts', 'symbols'], ['💓', '두근 하트 beating heart', 'symbols'], ['💗', '커지는 하트 growing heart', 'symbols'], ['💖', '반짝 하트 sparkling heart', 'symbols'],
  ['💘', '화살 하트 큐피드 heart arrow', 'symbols'], ['💝', '리본 하트 선물 heart ribbon', 'symbols'], ['💟', '하트 장식 heart decoration', 'symbols'], ['☮️', '평화 peace', 'symbols'],
  ['☯️', '음양 태극 yin yang', 'symbols'], ['♻️', '재활용 recycle', 'symbols'], ['⚜️', '백합 문장 fleur de lis', 'symbols'], ['🔰', '초보 beginner', 'symbols'],
  ['⚛️', '원자 atom', 'symbols'], ['☢️', '방사능 radioactive', 'symbols'], ['☣️', '생물 위험 biohazard', 'symbols'], ['🆚', '대결 브이에스 vs versus', 'symbols'],
  ['💮', '참 잘했어요 꽃 white flower', 'symbols'], ['🉐', '이득 bargain', 'symbols'], ['㊙️', '비밀 secret', 'symbols'], ['㊗️', '축하 congratulations', 'symbols'],
  ['🅰️', '에이 a', 'symbols'], ['🅱️', '비 b', 'symbols'], ['🆎', '에이비 ab', 'symbols'], ['🅾️', '오 o', 'symbols'],
  ['🆑', '지우기 cl clear', 'symbols'], ['🆘', '에스오에스 구조 도움 sos help', 'symbols'], ['❌', '엑스 취소 틀림 cross x no', 'symbols'], ['⭕', '동그라미 맞음 circle o', 'symbols'],
  ['🛑', '정지 멈춤 stop', 'symbols'], ['⛔', '진입 금지 no entry', 'symbols'], ['📛', '이름표 name badge', 'symbols'], ['🚫', '금지 prohibited', 'symbols'],
  ['💯', '백점 100 완벽 hundred', 'symbols'], ['💢', '화남 빠직 anger', 'symbols'], ['♨️', '온천 hot springs', 'symbols'], ['🚷', '보행 금지 no pedestrians', 'symbols'],
  ['🚭', '금연 no smoking', 'symbols'], ['❗', '느낌표 중요 exclamation important', 'symbols'], ['❕', '흰 느낌표 white exclamation', 'symbols'], ['❓', '물음표 질문 question', 'symbols'],
  ['❔', '흰 물음표 white question', 'symbols'], ['‼️', '느낌표 둘 double exclamation', 'symbols'], ['⁉️', '느낌표 물음표 interrobang', 'symbols'], ['⚠️', '경고 주의 warning', 'symbols'],
  ['🚸', '어린이 보호 children crossing', 'symbols'], ['🔱', '삼지창 trident', 'symbols'], ['✅', '체크 완료 확인 check done', 'symbols'], ['☑️', '체크박스 완료 checkbox', 'symbols'],
  ['✔️', '체크 표시 check mark', 'symbols'], ['❎', '엑스 버튼 cross button', 'symbols'], ['➕', '더하기 플러스 plus add', 'symbols'], ['➖', '빼기 마이너스 minus', 'symbols'],
  ['➗', '나누기 divide', 'symbols'], ['✖️', '곱하기 multiply', 'symbols'], ['♾️', '무한 infinity', 'symbols'], ['💲', '달러 기호 dollar sign', 'symbols'],
  ['💱', '환전 currency exchange', 'symbols'], ['™️', '상표 trademark', 'symbols'], ['©️', '저작권 copyright', 'symbols'], ['®️', '등록 상표 registered', 'symbols'],
  ['〰️', '물결 wavy dash', 'symbols'], ['➰', '고리 curly loop', 'symbols'], ['🔚', '끝 end', 'symbols'], ['🔙', '뒤로 back', 'symbols'],
  ['🔛', '켜짐 on', 'symbols'], ['🔝', '위로 맨위 top', 'symbols'], ['🔜', '곧 soon', 'symbols'], ['🌐', '지구본 인터넷 웹 globe web internet', 'symbols'],
  ['Ⓜ️', '엠 m circle', 'symbols'], ['🏧', '현금인출기 atm', 'symbols'], ['♿', '휠체어 장애인 wheelchair', 'symbols'], ['🅿️', '주차 parking', 'symbols'],
  ['🚹', '남자 화장실 mens', 'symbols'], ['🚺', '여자 화장실 womens', 'symbols'], ['🚻', '화장실 restroom', 'symbols'], ['🚾', '화장실 wc', 'symbols'],
  ['ℹ️', '정보 안내 information info', 'symbols'], ['🔤', '알파벳 abc', 'symbols'], ['🔡', '소문자 lowercase', 'symbols'], ['🔠', '대문자 uppercase', 'symbols'],
  ['🆖', '엔지 ng', 'symbols'], ['🆗', '오케이 ok', 'symbols'], ['🆙', '업 up', 'symbols'], ['🆒', '쿨 cool', 'symbols'],
  ['🆕', '새로운 뉴 new', 'symbols'], ['🆓', '무료 free', 'symbols'], ['0️⃣', '숫자 0 영 zero', 'symbols'], ['1️⃣', '숫자 1 일 one', 'symbols'],
  ['2️⃣', '숫자 2 이 two', 'symbols'], ['3️⃣', '숫자 3 삼 three', 'symbols'], ['4️⃣', '숫자 4 사 four', 'symbols'], ['5️⃣', '숫자 5 오 five', 'symbols'],
  ['6️⃣', '숫자 6 육 six', 'symbols'], ['7️⃣', '숫자 7 칠 seven', 'symbols'], ['8️⃣', '숫자 8 팔 eight', 'symbols'], ['9️⃣', '숫자 9 구 nine', 'symbols'],
  ['🔟', '숫자 10 십 ten', 'symbols'], ['🔢', '숫자 1234 numbers', 'symbols'], ['#️⃣', '샵 해시 hash', 'symbols'], ['*️⃣', '별표 asterisk', 'symbols'],
  ['▶️', '재생 play', 'symbols'], ['⏸️', '일시정지 pause', 'symbols'], ['⏯️', '재생 일시정지 play pause', 'symbols'], ['⏹️', '정지 stop', 'symbols'],
  ['⏺️', '녹화 record', 'symbols'], ['⏭️', '다음 곡 next track', 'symbols'], ['⏮️', '이전 곡 previous track', 'symbols'], ['⏩', '빨리 감기 fast forward', 'symbols'],
  ['⏪', '되감기 rewind', 'symbols'], ['🔼', '위 버튼 up button', 'symbols'], ['🔽', '아래 버튼 down button', 'symbols'], ['➡️', '오른쪽 화살표 right arrow', 'symbols'],
  ['⬅️', '왼쪽 화살표 left arrow', 'symbols'], ['⬆️', '위 화살표 up arrow', 'symbols'], ['⬇️', '아래 화살표 down arrow', 'symbols'], ['↗️', '오른쪽 위 화살표 up right arrow', 'symbols'],
  ['↘️', '오른쪽 아래 화살표 down right arrow', 'symbols'], ['↙️', '왼쪽 아래 화살표 down left arrow', 'symbols'], ['↖️', '왼쪽 위 화살표 up left arrow', 'symbols'], ['↕️', '위아래 화살표 up down arrow', 'symbols'],
  ['↔️', '좌우 화살표 left right arrow', 'symbols'], ['↪️', '오른쪽 꺾임 화살표 right hook', 'symbols'], ['↩️', '되돌리기 왼쪽 꺾임 return undo', 'symbols'], ['⤴️', '위로 꺾임 화살표 arrow up', 'symbols'],
  ['⤵️', '아래로 꺾임 화살표 arrow down', 'symbols'], ['🔀', '섞기 셔플 shuffle', 'symbols'], ['🔁', '반복 repeat', 'symbols'], ['🔂', '한 곡 반복 repeat one', 'symbols'],
  ['🔄', '새로고침 동기화 refresh sync', 'symbols'], ['🔃', '시계 방향 새로고침 clockwise reload', 'symbols'], ['🔅', '밝기 낮음 dim', 'symbols'], ['🔆', '밝기 높음 bright', 'symbols'],
  ['📶', '신호 안테나 signal', 'symbols'], ['📳', '진동 vibration', 'symbols'], ['📴', '휴대폰 끔 phone off', 'symbols'], ['♀️', '여성 female', 'symbols'],
  ['♂️', '남성 male', 'symbols'], ['⚕️', '의료 medical', 'symbols'], ['🔴', '빨간 원 red circle', 'symbols'], ['🟠', '주황 원 orange circle', 'symbols'],
  ['🟡', '노란 원 yellow circle', 'symbols'], ['🟢', '초록 원 green circle', 'symbols'], ['🔵', '파란 원 blue circle', 'symbols'], ['🟣', '보라 원 purple circle', 'symbols'],
  ['🟤', '갈색 원 brown circle', 'symbols'], ['⚫', '검은 원 black circle', 'symbols'], ['⚪', '흰 원 white circle', 'symbols'], ['🟥', '빨간 네모 red square', 'symbols'],
  ['🟧', '주황 네모 orange square', 'symbols'], ['🟨', '노란 네모 yellow square', 'symbols'], ['🟩', '초록 네모 green square', 'symbols'], ['🟦', '파란 네모 blue square', 'symbols'],
  ['🟪', '보라 네모 purple square', 'symbols'], ['🟫', '갈색 네모 brown square', 'symbols'], ['⬛', '검은 네모 black square', 'symbols'], ['⬜', '흰 네모 white square', 'symbols'],
  ['🔶', '주황 마름모 orange diamond', 'symbols'], ['🔷', '파란 마름모 blue diamond', 'symbols'], ['🔺', '빨간 삼각형 red triangle', 'symbols'], ['🔻', '빨간 역삼각형 red triangle down', 'symbols'],
  ['💠', '마름모 꽃 diamond dot', 'symbols'], ['🔘', '라디오 버튼 radio button', 'symbols'], ['💬', '말풍선 댓글 대화 speech comment chat', 'symbols'], ['💭', '생각 풍선 thought', 'symbols'],
  ['🗯️', '화난 말풍선 anger bubble', 'symbols'], ['💤', '잠 쿨쿨 zzz sleep', 'symbols'], ['♠️', '스페이드 spade', 'symbols'], ['♣️', '클로버 club', 'symbols'],
  ['♥️', '하트 카드 heart suit', 'symbols'], ['♦️', '다이아 카드 diamond suit', 'symbols'], ['🃏', '조커 joker', 'symbols'], ['🀄', '마작 mahjong', 'symbols'],
  ['🕐', '1시 시계 시간 one oclock time', 'symbols'], ['🕒', '3시 시계 시간 three oclock time', 'symbols'], ['🕕', '6시 시계 시간 six oclock time', 'symbols'], ['🕘', '9시 시계 시간 nine oclock time', 'symbols'],
  ['🕛', '12시 시계 정오 자정 twelve oclock time', 'symbols'],

  ['🏁', '체크 깃발 결승 완주 checkered flag finish', 'flags'], ['🚩', '빨간 깃발 표시 red flag', 'flags'], ['🎌', '교차 깃발 crossed flags', 'flags'], ['🏴', '검은 깃발 black flag', 'flags'],
  ['🏳️', '흰 깃발 white flag', 'flags'], ['🏳️‍🌈', '무지개 깃발 rainbow flag pride', 'flags'], ['🏴‍☠️', '해적 깃발 pirate flag', 'flags'], ['🇰🇷', '한국 대한민국 태극기 korea kr', 'flags'],
  ['🇰🇵', '북한 north korea kp', 'flags'], ['🇺🇸', '미국 united states usa us', 'flags'], ['🇯🇵', '일본 japan jp', 'flags'], ['🇨🇳', '중국 china cn', 'flags'],
  ['🇹🇼', '대만 taiwan tw', 'flags'], ['🇭🇰', '홍콩 hong kong hk', 'flags'], ['🇬🇧', '영국 united kingdom uk gb', 'flags'], ['🇫🇷', '프랑스 france fr', 'flags'],
  ['🇩🇪', '독일 germany de', 'flags'], ['🇮🇹', '이탈리아 italy it', 'flags'], ['🇪🇸', '스페인 spain es', 'flags'], ['🇵🇹', '포르투갈 portugal pt', 'flags'],
  ['🇳🇱', '네덜란드 netherlands nl', 'flags'], ['🇧🇪', '벨기에 belgium be', 'flags'], ['🇨🇭', '스위스 switzerland ch', 'flags'], ['🇦🇹', '오스트리아 austria at', 'flags'],
  ['🇸🇪', '스웨덴 sweden se', 'flags'], ['🇳🇴', '노르웨이 norway no', 'flags'], ['🇩🇰', '덴마크 denmark dk', 'flags'], ['🇫🇮', '핀란드 finland fi', 'flags'],
  ['🇮🇪', '아일랜드 ireland ie', 'flags'], ['🇵🇱', '폴란드 poland pl', 'flags'], ['🇨🇿', '체코 czechia cz', 'flags'], ['🇬🇷', '그리스 greece gr', 'flags'],
  ['🇹🇷', '튀르키예 터키 turkey tr', 'flags'], ['🇷🇺', '러시아 russia ru', 'flags'], ['🇺🇦', '우크라이나 ukraine ua', 'flags'], ['🇨🇦', '캐나다 canada ca', 'flags'],
  ['🇲🇽', '멕시코 mexico mx', 'flags'], ['🇧🇷', '브라질 brazil br', 'flags'], ['🇦🇷', '아르헨티나 argentina ar', 'flags'], ['🇨🇱', '칠레 chile cl', 'flags'],
  ['🇦🇺', '호주 오스트레일리아 australia au', 'flags'], ['🇳🇿', '뉴질랜드 new zealand nz', 'flags'], ['🇮🇳', '인도 india in', 'flags'], ['🇮🇩', '인도네시아 indonesia id', 'flags'],
  ['🇹🇭', '태국 thailand th', 'flags'], ['🇻🇳', '베트남 vietnam vn', 'flags'], ['🇵🇭', '필리핀 philippines ph', 'flags'], ['🇲🇾', '말레이시아 malaysia my', 'flags'],
  ['🇸🇬', '싱가포르 singapore sg', 'flags'], ['🇲🇳', '몽골 mongolia mn', 'flags'], ['🇸🇦', '사우디아라비아 saudi arabia sa', 'flags'], ['🇦🇪', '아랍에미리트 uae ae', 'flags'],
  ['🇮🇱', '이스라엘 israel il', 'flags'], ['🇪🇬', '이집트 egypt eg', 'flags'], ['🇿🇦', '남아프리카공화국 남아공 south africa za', 'flags'], ['🇳🇬', '나이지리아 nigeria ng', 'flags'],
  ['🇰🇪', '케냐 kenya ke', 'flags'], ['🇪🇺', '유럽연합 european union eu', 'flags'], ['🇺🇳', '유엔 국제연합 united nations un', 'flags'],
]
const EMOJI_CATS = [['people', '😀', tt('사람·표정')], ['nature', '🌿', tt('동물·자연')], ['food', '🍔', tt('음식')], ['activity', '⚽', tt('활동')],
  ['travel', '✈️', tt('여행·장소')], ['objects', '💡', tt('사물')], ['symbols', '🔣', tt('기호')], ['flags', '🏳️', tt('깃발')]]
const RECENT_EMOJI_KEY = 'offidia:emoji-recent'
/** 이모지 키워드 중 화면에 보일 낱말: 한국어 화면은 전부, 다른 언어는 한글이 아닌 낱말(없으면 전부). 검색은 늘 전부로 한다. */
function emojiWords(e) {
  const all = e[1].split(' ').filter(Boolean)
  if (UI_LANG === 'ko') return all
  const en = all.filter((w) => !/[\uac00-\ud7a3]/.test(w))
  return en.length ? en : all
}
function searchEmoji(q) {
  const terms = str(q).trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return []
  return EMOJI_DATA.filter((e) => e[0] === terms[0] || terms.every((t) => e[1].includes(t)))
}
const ICON_TAB_KEY = 'offidia:icon-tab'
/** 아이콘 고르기: 이모지(검색·분류·최근·무작위), 선 아이콘(Lucide — 검색·색·최근), 이미지 올리기.
 *  onPick(이모지 | 'icon:이름:색' | 'asset:키' | 'https://…'). 처음 보이는 탭은 지난번에 고른 쪽(이모지 · 아이콘) */
function openEmojiPicker(anchor, onPick, { onRemove = null, image = true } = {}) {
  const pick = (em) => {
    closeMenu()
    if (isPageIcon(em)) {
      const name = pageIconOf(em).name
      lsSet(PI_RECENT_KEY, [em, ...lsGet(PI_RECENT_KEY, []).filter((x) => isPageIcon(x) && pageIconOf(x).name !== name)].slice(0, 20))
      lsSet(ICON_TAB_KEY, 'icon')
    } else if (!isIconImg(em)) {
      lsSet(RECENT_EMOJI_KEY, [em, ...lsGet(RECENT_EMOJI_KEY, []).filter((x) => x !== em)].slice(0, 20))
      lsSet(ICON_TAB_KEY, 'emoji')
    }
    onPick(em)
  }
  const emojiTab = () => {
    const input = h('input', { type: 'text', placeholder: tt('검색 (예: 책, 하트, rocket)'), spellcheck: 'false', 'aria-label': tt('이모지 검색') })
    const cats = h('div', { class: 'ep-cats' })
    const scroll = h('div', { class: 'ep-scroll' })
    const cell = lazyEmoji(scroll) // 그림은 보이게 될 칸에만 넣는다
    const grid = (list) => h('div', { class: 'emoji-grid' }, list.map((e) => h('button', { title: emojiWords(e).join(' ') || null, onclick: () => pick(e[0]) }, cell(e[0]))))
    const jump = (key) => { const s = scroll.querySelector(`[data-cat="${key}"]`); if (s) scroll.scrollTop = s.offsetTop }
    const paint = () => {
      const q = input.value.trim()
      scroll.textContent = ''
      scroll.scrollTop = 0
      cats.hidden = !!q
      if (q) {
        const hits = searchEmoji(q), mine = searchCustomEmoji(q)
        if (mine.length) scroll.append(h('div', { class: 'ep-sec' }, tt('사용자 이모지')), customEmojiGrid(mine, pick))
        if (hits.length) scroll.append(grid(hits)); else if (!mine.length) scroll.append(h('div', { class: 'ep-none' }, tt('결과 없음')))
        return
      }
      const known = new Map(EMOJI_DATA.map((e) => [e[0], e]))
      const recent = lsGet(RECENT_EMOJI_KEY, []).filter((x) => typeof x === 'string' && x).map((x) => known.get(x) || [x, '', ''])
      if (recent.length) scroll.append(h('div', { class: 'ep-sec', dataset: { cat: 'recent' } }, tt('최근 사용')), grid(recent))
      const mine = customEmojis() // 최근 사용 다음, 분류 앞. 편집 모드에서는 비어 있어도 + 단추로 추가할 수 있게 보인다
      if (mine.length || S.mode === 'edit') scroll.append(h('div', { class: 'ep-sec', dataset: { cat: 'custom' } }, tt('사용자 이모지')), customEmojiGrid(mine, pick, { add: true }))
      for (const [key, , label] of EMOJI_CATS) scroll.append(h('div', { class: 'ep-sec', dataset: { cat: key } }, label), grid(EMOJI_DATA.filter((e) => e[2] === key)))
      if (emojiArt.state !== 'off') scroll.append(h('div', { class: 'ep-credit' }, tt('이모지 그림: Twemoji (Twitter, Inc and other contributors) · CC-BY 4.0')))
      cats.replaceChildren(...[recent.length && h('button', { title: tt('최근 사용'), onclick: () => jump('recent') }, svgIcon('clock')), mine.length && h('button', { title: tt('사용자 이모지'), onclick: () => jump('custom') }, svgIcon('star')),
        ...EMOJI_CATS.map(([key, em, label]) => h('button', { title: label, onclick: () => jump(key) }, emojiNode(em)))].filter(Boolean))
    }
    input.addEventListener('input', paint)
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return
      e.preventDefault()
      const mine = searchCustomEmoji(input.value)[0], hit = searchEmoji(input.value)[0]
      if (mine) pick(mine.src) // 사용자 이모지 칸이 결과 맨 위에 보이므로 Enter도 그것을 고른다
      else if (hit) pick(hit[0])
    })
    paint()
    return h('div', null,
      h('div', { class: 'ep-search' }, input, h('button', { class: 'ep-rand', title: tt('무작위'), onclick: () => {
        const pool = EMOJI_DATA.filter((e) => e[2] !== 'flags' && e[2] !== 'symbols')
        pick(pool[Math.floor(Math.random() * pool.length)][0])
      } }, svgIcon('dices'))), cats, scroll)
  }
  const iconTab = () => {
    const input = h('input', { type: 'text', placeholder: tt('검색 (예: 집, 달력, rocket)'), spellcheck: 'false', 'aria-label': tt('아이콘 검색') })
    let color = lsGet(PI_COLOR_KEY, '')
    if (!COLOR_NAMES.includes(color)) color = ''
    const scroll = h('div', { class: 'ep-scroll pi-scroll' })
    // 칸이 2천 개 넘으므로 그림은 보이게 될 칸에만 넣는다. 전체 · 검색 결과 칸(data-all)은 지금 고른 색으로 그린다
    const valueOf = (b) => (b.dataset.all ? pageIconValue(b.dataset.n, color) : b.dataset.v)
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((ents) => {
      for (const en of ents) if (en.isIntersecting) { io.unobserve(en.target); en.target.replaceChildren(pageIconNode(valueOf(en.target))) }
    }, { root: scroll, rootMargin: '200px 0px' }) : null
    const cell = (v, all) => {
      const name = pageIconOf(v).name
      const b = h('button', { type: 'button', title: name, dataset: all ? { n: name, all: '1' } : { v, n: name }, onclick: () => pick(valueOf(b)) })
      if (io) io.observe(b); else b.append(pageIconNode(valueOf(b)))
      return b
    }
    const grid = (list, all) => h('div', { class: 'emoji-grid pi-grid' }, list.map((v) => cell(v, all)))
    const sws = h('div', { class: 'pi-colors', role: 'radiogroup', 'aria-label': tt('아이콘 색') })
    const paintSws = () => { for (const b of sws.children) { const on = b.dataset.c === color; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)) } }
    sws.append(...['', ...COLOR_NAMES].map((c) => h('button', { class: 'pi-sw', type: 'button', role: 'radio', dataset: { c }, title: c ? COLOR_LABEL[c] : tt('기본'), 'aria-label': c ? COLOR_LABEL[c] : tt('기본'), onclick: () => {
      color = c
      lsSet(PI_COLOR_KEY, c)
      paintSws()
      for (const s of scroll.querySelectorAll('[data-all] .pgi')) { if (c) s.dataset.c = c; else delete s.dataset.c }
    } })))
    paintSws()
    const paint = () => {
      scroll.textContent = ''
      scroll.scrollTop = 0
      if (piArt.state !== 'ready') {
        scroll.append(h('div', { class: 'ep-none' }, piArt.state === 'off' ? tt('이 브라우저에서는 아이콘 묶음을 풀 수 없습니다') : tt('아이콘을 불러오는 중…')))
        if (piArt.state !== 'off') loadPageIcons().then(() => { if (scroll.isConnected) paint() })
        return
      }
      const q = input.value.trim()
      if (q) {
        const hits = searchPageIcons(q)
        scroll.append(hits.length ? grid(hits.map((n) => pageIconValue(n)), true) : h('div', { class: 'ep-none' }, tt('결과 없음')))
        return
      }
      const recent = lsGet(PI_RECENT_KEY, []).filter((v) => isPageIcon(v) && pageIconOf(v).name)
      if (recent.length) scroll.append(h('div', { class: 'ep-sec' }, tt('최근 사용')), grid(recent, false))
      scroll.append(h('div', { class: 'ep-sec' }, tt('추천')), grid(PI_FEATURED.map((n) => pageIconValue(n)), true),
        h('div', { class: 'ep-sec' }, tt('모든 아이콘')), grid(PI_NAMES.map((n) => pageIconValue(n)), true),
        h('div', { class: 'ep-credit' }, tt('아이콘: Lucide (Lucide Contributors) · ISC License')))
    }
    input.addEventListener('input', paint)
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return
      e.preventDefault()
      const hit = searchPageIcons(input.value)[0]
      if (hit) pick(pageIconValue(hit, color))
    })
    paint()
    return h('div', null,
      h('div', { class: 'ep-search' }, input, h('button', { class: 'ep-rand', title: tt('무작위'), onclick: () => {
        if (piArt.state === 'ready') pick(pageIconValue(PI_NAMES[Math.floor(Math.random() * PI_NAMES.length)], color))
      } }, svgIcon('dices'))), sws, scroll)
  }
  const uploadTab = () => h('div', { class: 'ep-up' },
    h('button', { class: 'primary', onclick: () => { closeMenu(); pickImages(async (f) => { if (f[0]) onPick(await iconToAsset(f[0])) }) } }, tt('이미지 올리기')),
    urlRow(tt('또는 이미지 주소 붙여넣기…'), (v) => pick(v)),
    h('small', null, tt('올린 이미지는 정사각형으로 줄여 이 HTML 파일 안에 담깁니다(권장 280×280). 주소로 넣은 이미지는 인터넷에 연결되어 있을 때만 보입니다.')))
  loadPageIcons() // 아이콘 탭을 열기 전에 미리 풀어 둔다
  openPicker(anchor, [{ label: tt('이모지'), build: emojiTab, focus: 'input' }, { label: tt('아이콘'), build: iconTab, focus: 'input' },
    image && { label: tt('이미지 올리기'), build: uploadTab }].filter(Boolean), { onRemove, start: lsGet(ICON_TAB_KEY, '') === 'icon' ? 1 : 0 })
}

