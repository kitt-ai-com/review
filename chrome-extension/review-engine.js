// =============================================
// 리뷰 자동 생성 엔진 — 상품명/키워드 분석 기반
// =============================================

// 상품 특성 분석 키워드 매핑
const PRODUCT_TRAITS = {
  // 식품 카테고리
  "국밥": { category: "국물요리", traits: ["국물맛", "간편조리", "든든함"] },
  "돼지국밥": { category: "국물요리", traits: ["국물맛", "고기맛", "간편조리", "해장"] },
  "부대찌개": { category: "국물요리", traits: ["매콤함", "재료풍성", "간편조리", "소시지"] },
  "곰탕": { category: "국물요리", traits: ["담백함", "국물맛", "보양식", "간편조리"] },
  "갈비찜": { category: "고기요리", traits: ["고기맛", "부드러움", "양념맛", "푸짐함"] },
  "갈바짬": { category: "고기요리", traits: ["고기맛", "부드러움", "양념맛", "푸짐함"] },
  "갈비": { category: "고기요리", traits: ["고기맛", "부드러움", "양념맛"] },
  "삼겹살": { category: "고기요리", traits: ["고기맛", "육즙", "두께감"] },
  "항정살": { category: "고기요리", traits: ["고기맛", "식감", "특수부위"] },
  "수육": { category: "고기요리", traits: ["고기맛", "부드러움", "담백함"] },
  "족발": { category: "고기요리", traits: ["고기맛", "쫄깃함", "콜라겐"] },
  "치킨": { category: "고기요리", traits: ["바삭함", "양념맛", "간식"] },
  "떡볶이": { category: "분식", traits: ["매콤함", "떡식감", "간식"] },
  "만두": { category: "분식", traits: ["속재료", "식감", "간편조리"] },
  "밀키트": { category: "밀키트", traits: ["간편조리", "신선재료", "가성비"] },
  "세트": { category: "세트", traits: ["구성", "가성비", "다양함"] },
  "3종": { category: "세트", traits: ["구성", "다양함", "선물용"] },
};

// 상품 속성 키워드
const ATTRIBUTE_TRAITS = {
  "국내산": ["안심", "품질"],
  "한돈": ["안심", "품질"],
  "한우": ["안심", "프리미엄"],
  "손질": ["간편조리", "편의성"],
  "소스포함": ["간편조리", "올인원"],
  "양념": ["양념맛", "간편조리"],
  "냉장": ["신선도"],
  "냉동": ["보관편리", "유통기한"],
  "1kg": ["대용량", "푸짐함"],
  "500g": ["1인분", "적당량"],
  "600g": ["1인분", "적당량"],
  "무첨가": ["건강", "안심"],
  "HACCP": ["안심", "품질"],
  "구이용": ["구이", "캠핑"],
  "수육용": ["수육", "간편조리"],
  "숯불": ["향", "풍미"],
};

// 특성별 리뷰 템플릿 (짧은/중간/긴)
const REVIEW_TEMPLATES = {
  "고기맛": {
    short: [
      "고기가 진짜 맛있어요",
      "고기 퀄리티 최고입니다",
      "이 가격에 이 고기면 대만족",
      "고기가 신선하고 맛있어요",
    ],
    medium: [
      "고기가 진짜 맛있어요. {product}으로 이런 맛을 낼수 있다니 놀랍습니다",
      "다른데서 시킨것보다 고기 퀄리티가 확실히 좋아요. 추천합니다",
      "고기에서 잡내가 전혀 안나고 깔끔해요. {product} 강추에요",
    ],
    long: [
      "고기가 진짜 맛있어요.\n다른데서 시킨건 잡내도 나고 질겼는데 여기는 확실히 달라요.\n\n{product} 재구매 의사 100%입니다.",
    ],
  },
  "부드러움": {
    short: [
      "고기가 진짜 부드러워요",
      "입에서 살살 녹아요",
      "질기지 않고 부드럽습니다",
    ],
    medium: [
      "고기가 진짜 부드러워요. 다른데는 질겨서 못먹겠던데 여기는 확실히 달라요",
      "어르신들도 편하게 드실수 있을만큼 부드러워요. {product} 선물하기 딱이에요",
    ],
    long: [
      "고기가 입에서 녹는 수준이에요.\n어머니한테 보내드렸더니 부드럽고 맛있다고 좋아하셨어요.\n\n{product} 효도템 인정합니다.",
    ],
  },
  "양념맛": {
    short: [
      "양념이 진짜 맛있어요",
      "양념 맛이 딱 제 스타일",
      "밥도둑이에요 ㅋㅋ",
      "밥 비벼먹으면 진짜 맛있어요",
    ],
    medium: [
      "양념이 달짝지근한게 밥이랑 완벽하게 어울려요. 밥도둑이에요",
      "소스 맛이 진해서 따로 양념 안해도 돼요. 간편하고 맛있어요",
    ],
    long: [
      "양념이 고기에 잘 배어서 따로 재울 필요가 없어요.\n달짝지근한게 밥이랑 완벽하게 어울려요.\n\n{product} 밥 한공기 뚝딱이에요.",
    ],
  },
  "국물맛": {
    short: [
      "국물이 진짜 진해요",
      "국물 맛이 끝내줘요",
      "국물 한숟갈에 피로가 풀리는 느낌",
      "뽀얀 국물이 보기만해도 힐링",
    ],
    medium: [
      "국물이 진하고 깔끔해요. 잡내 전혀 없고 깊은 맛이 나요",
      "국물 색깔이 뽀얗고 맑아서 식욕 돋아요. 맛도 비주얼만큼 좋아요",
    ],
    long: [
      "국물이 진짜 진하고 깔끔해요.\n다른데는 물 탄 느낌인데 여기는 제대로 우려낸 맛이에요.\n\n{product} 국물 깊이가 다릅니다.",
    ],
  },
  "간편조리": {
    short: [
      "조리가 너무 간편해요",
      "5분이면 끝나서 좋아요",
      "요리 못하는 저도 성공 ㅋㅋ",
      "자취생 구원템이에요",
    ],
    medium: [
      "조리가 간편해서 퇴근후에 바로 해먹기 좋아요. 맞벌이한테 구세주에요",
      "요리 못하는데 설명대로만 하면 실패가 없어요. {product} 강추",
    ],
    long: [
      "퇴근하고 지쳐서 요리할 기운 없을때 이거만큼 고마운게 없어요.\n간편하고 맛있고 든든하고.\n\n{product} 냉동실 필수템이에요.",
    ],
  },
  "가성비": {
    short: [
      "가성비 최고에요",
      "이 가격에 이 퀄리티면 대만족",
      "식당보다 반값이에요",
    ],
    medium: [
      "가격 착하고 맛 좋고 양도 넉넉해요. 뭐 더 바랄게 없어요",
      "식당에서 먹으면 두세배인데 집에서 반값에 먹을수 있어서 좋아요",
    ],
    long: [
      "이 가격에 이 퀄리티면 진짜 가성비 끝판왕이에요.\n맛도 좋고 양도 넉넉하고.\n\n{product} 이래서 재구매하는거에요.",
    ],
  },
  "푸짐함": {
    short: [
      "양이 진짜 많아요",
      "양이 푸짐해서 놀랐어요",
      "혼자 먹기엔 2끼 가능",
    ],
    medium: [
      "양이 넉넉해서 가족이 먹어도 충분해요. 가격대비 양이 푸짐합니다",
      "다른데는 양이 적어서 불만이었는데 {product}은 확실히 넉넉해요",
    ],
    long: [
      "양이 진짜 많아요.\n3인 가족이 먹었는데도 남았어요.\n\n{product} 가격대비 이 양이면 대만족입니다.",
    ],
  },
  "안심": {
    short: [
      "국내산이라 안심이에요",
      "원재료가 믿음직해요",
    ],
    medium: [
      "국내산 재료라 안심하고 먹을수 있어요. 아이들한테도 걱정 없이 줄수 있어요",
    ],
  },
  "올인원": {
    short: [
      "따로 준비할게 없어서 편해요",
      "올인원이라 간편해요",
    ],
    medium: [
      "소스랑 야채까지 다 포함이라 따로 살 필요 없어요. 완벽한 올인원 세트에요",
      "다른데는 소스가 별매라 따로 사야했는데 여기는 다 포함이라 좋아요",
    ],
  },
  "편의성": {
    short: [
      "야채가 손질되어 있어서 편해요",
      "그냥 넣고 끓이면 끝이에요",
    ],
    medium: [
      "야채 손질이 제일 귀찮은데 다 되어있어서 너무 좋아요. {product} 완전 편해요",
    ],
  },
  "대용량": {
    short: [
      "대용량이라 넉넉해요",
      "파티할때 딱이에요",
    ],
    medium: [
      "대용량이라 여러명이서 먹어도 충분해요. 모임때 딱 좋아요",
    ],
  },
  "담백함": {
    short: [
      "담백하고 구수해요",
      "자극적이지 않아서 좋아요",
      "속이 편한 맛이에요",
    ],
    medium: [
      "담백하고 구수해요. 자극적인 음식에 지쳤을때 딱이에요",
    ],
  },
  "해장": {
    short: [
      "해장으로 최고에요",
      "술 다음날 이거 먹으면 살것같아요",
    ],
  },
  "매콤함": {
    short: [
      "매콤한게 중독성 있어요",
      "칼칼한 맛이 딱 좋아요",
    ],
    medium: [
      "매콤달콤한 맛이 밥이랑 완벽하게 어울려요. 자꾸 생각나는 맛이에요",
    ],
  },
  "보양식": {
    short: [
      "보양식으로 딱이에요",
      "몸보신 하기 좋아요",
    ],
  },
  "재료풍성": {
    short: [
      "재료가 알차요",
      "구성이 푸짐해요",
    ],
    medium: [
      "재료가 하나하나 신선하고 양도 넉넉해요. 밀키트 맞나 싶을 정도에요",
    ],
  },
  "신선도": {
    short: [
      "재료가 신선해서 놀랐어요",
      "냉동 상태 완벽했어요",
    ],
  },
  "선물용": {
    medium: [
      "선물로 보내드렸더니 너무 좋아하셨어요. 실용적인 선물 찾으시면 {product} 추천",
      "명절 선물로 딱이에요. 다들 맛있다고 난리였어요",
    ],
  },
};

// 범용 리뷰 (특성 무관)
const UNIVERSAL_REVIEWS = {
  short: [
    "또 시킬 예정이에요",
    "강력 추천합니다",
    "만족이에요",
    "맛있어요 ㅎㅎ",
    "기대 이상이었어요",
    "재구매 의사 있어요",
  ],
  medium: [
    "처음 시켜봤는데 바로 재구매 결정했어요. 냉동실에 비축해둘 생각입니다",
    "직장동료가 추천해줘서 시켜봤는데 왜 인기인지 바로 알겠더라구요",
    "와이프가 맛있다고 또 시켜달래요 ㅋㅋ",
    "캠핑에서 먹었는데 대박이었어요. 야외에서 먹으니 맛이 두배에요",
  ],
  long: [
    "어머니한테 보내드렸더니 맛있다고 또 보내달라고 하세요 ㅎㅎ\n효도 제대로 한 느낌이에요.",
    "입맛 까다로운 아빠도 인정한 맛이에요.\n{product} 온 가족이 만족하는 메뉴가 됐습니다.",
  ],
};

// 4점 리뷰 템플릿
const FOUR_STAR_TEMPLATES = [
  "맛은 좋은데 배송이 하루 밀렸어요. 상품 자체는 만족이에요.",
  "맛은 확실한데 양이 살짝 아쉬웠어요. 많이 드시는 분은 2개 추천합니다.",
  "전체적으로 만족인데 좀 더 매콤했으면 좋겠어요. 그래도 재구매 할 예정이에요.",
  "맛은 별 다섯개인데 포장이 좀 뜯기 어려웠어요. 가위 필요합니다.",
  "맛은 좋은데 택배 박스가 좀 찌그러져서 왔어요. 제품은 멀쩡했지만 포장 보강되면 좋겠어요.",
  "전체적으로 만족인데 간이 살짝 싱거웠어요. 소금 넣으면 해결되긴 해요.",
];

// =============================================
// 상품명 분석 → 특성 추출
// =============================================
function analyzeProduct(productName, keywords) {
  const traits = new Set();
  const text = (productName + " " + (keywords || "")).toLowerCase();

  // 상품 카테고리 매칭
  for (const [key, info] of Object.entries(PRODUCT_TRAITS)) {
    if (text.includes(key.toLowerCase())) {
      info.traits.forEach(t => traits.add(t));
    }
  }

  // 속성 키워드 매칭
  for (const [key, attrTraits] of Object.entries(ATTRIBUTE_TRAITS)) {
    if (text.includes(key.toLowerCase())) {
      attrTraits.forEach(t => traits.add(t));
    }
  }

  // 기본 특성 (아무것도 매칭 안 되면)
  if (traits.size === 0) {
    traits.add("가성비");
    traits.add("간편조리");
  }

  return [...traits];
}

// =============================================
// 리뷰 생성
// =============================================
function generateSmartReviews(count, productName, dateFrom, dateTo, ratingMode, fourStarInterval, keywords) {
  const reviews = [];
  const traits = analyzeProduct(productName, keywords);
  const productShort = productName ? productName.split(" ").slice(0, 3).join(" ") : "이 제품";

  console.log("[리뷰엔진] 분석된 특성:", traits);

  // 사용 가능한 리뷰 풀 구축
  let pool5 = [];
  let pool5long = [];

  // 특성별 템플릿 수집
  for (const trait of traits) {
    const tmpl = REVIEW_TEMPLATES[trait];
    if (tmpl) {
      if (tmpl.short) pool5.push(...tmpl.short);
      if (tmpl.medium) pool5.push(...tmpl.medium);
      if (tmpl.long) pool5long.push(...tmpl.long);
    }
  }

  // 범용 리뷰 추가
  pool5.push(...UNIVERSAL_REVIEWS.short);
  pool5.push(...UNIVERSAL_REVIEWS.medium);
  pool5long.push(...UNIVERSAL_REVIEWS.long);

  // {product} 치환
  pool5 = pool5.map(r => r.replace(/\{product\}/g, productShort));
  pool5long = pool5long.map(r => r.replace(/\{product\}/g, productShort));

  // 키워드 목록
  const keywordList = keywords ? keywords.split(",").map(k => k.trim()).filter(k => k) : [];

  // 날짜 생성
  const start = new Date(dateFrom).getTime();
  const end = new Date(dateTo + "T23:59:59").getTime();
  const dates = [];
  for (let i = 0; i < count; i++) dates.push(new Date(start + Math.random() * (end - start)));
  dates.sort((a, b) => a - b);

  // 이름
  const shuffledNames = [...NAMES_POOL].sort(() => Math.random() - 0.5);

  // 중복 방지
  const usedContents = new Set();

  for (let i = 0; i < count; i++) {
    let rating = 5;
    if (ratingMode === "mix" && (i + 1) % fourStarInterval === 0) rating = 4;
    else if (ratingMode === "all4") rating = 4;

    let content;
    let attempts = 0;

    do {
      if (rating === 4) {
        content = FOUR_STAR_TEMPLATES[Math.floor(Math.random() * FOUR_STAR_TEMPLATES.length)];
      } else if (Math.random() < 0.2 && pool5long.length > 0) {
        content = pool5long[Math.floor(Math.random() * pool5long.length)];
      } else {
        content = pool5[Math.floor(Math.random() * pool5.length)];
      }
      attempts++;
    } while (usedContents.has(content) && attempts < 20);

    usedContents.add(content);

    // 키워드 삽입 (20% 확률)
    if (keywordList.length > 0 && Math.random() < 0.2 && rating === 5 && !content.includes("\n")) {
      const kw = keywordList[Math.floor(Math.random() * keywordList.length)];
      if (!content.includes(kw)) {
        content = kw + " " + content.charAt(0).toLowerCase() + content.slice(1);
      }
    }

    const dt = dates[i];
    const dateStr = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,"0")}-${String(dt.getDate()).padStart(2,"0")} ${String(dt.getHours()).padStart(2,"0")}:${String(dt.getMinutes()).padStart(2,"0")}`;

    reviews.push({
      no: i + 1,
      date: dateStr,
      name: shuffledNames[i % shuffledNames.length],
      rating,
      content,
    });
  }

  return reviews;
}
