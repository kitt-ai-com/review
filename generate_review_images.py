import json
import time
import os
import requests
from urllib.parse import urlparse

API_KEY = "FPSX7b030f87e14454bdcd29b521098f3013"
API_URL = "https://api.freepik.com/v1/ai/mystic"
HEADERS = {
    "x-freepik-api-key": API_KEY,
    "Content-Type": "application/json",
}
OUTPUT_DIR = "/Users/jasonmac/Claude/review/review_images"
REVIEWS_FILE = "/Users/jasonmac/Claude/review/generated_reviews.json"


# 키워드별 이미지 프롬프트 템플릿
PROMPT_TEMPLATES = {
    "돼지국밥": [
        "A steaming bowl of Korean pork bone soup (dwaeji-gukbap) with tender sliced pork, green onions, white milky broth, served on a wooden Korean table with rice and kimchi side dishes, top-down food photography, warm lighting, appetizing",
        "Korean pork soup in a traditional ceramic bowl, rich white broth, generous pork slices, topped with chopped green onions, side of rice, Korean restaurant setting, natural lighting, food blog style photo",
        "Homemade Korean dwaeji gukbap, milky white pork bone broth in a stone pot, soft pork meat, garnished with scallions, accompanied by radish kimchi and rice, cozy kitchen table, overhead shot, delicious food photography",
        "Close-up of Korean pork bone soup bowl, steaming hot, chunks of tender pork, clear white broth, green onion garnish, chopsticks and spoon beside, warm ambient light, mouth-watering food photo",
        "Korean pork soup meal set, ceramic bowl of white broth with pork, small dishes of kimchi and pickled radish, steamed rice, wooden tray, traditional Korean dining, top view food photography",
    ],
    "부대찌개": [
        "A bubbling pot of Korean army stew (budae-jjigae) with spam, sausages, ramen noodles, tofu, cheese melting on top, kimchi, beans, vibrant red broth, gas stove, top-down food photography",
        "Korean budae jjigae in a large pot, loaded with ham, hot dogs, instant noodles, sliced cheese melting, vegetables, spicy red soup, Korean dining table, appetizing overhead shot",
        "Homemade Korean army base stew, bubbling with various sausages, spam, tofu cubes, mushrooms, green onions, kimchi, glass noodles, cheese on top, warm kitchen setting, food blog photo",
        "Close-up of budae-jjigae pot on portable stove, rich red broth, variety of meats and vegetables, melted cheese strings, steam rising, chopsticks picking up noodles, cozy dinner atmosphere",
        "Korean army stew meal kit prepared at home, colorful ingredients in a boiling pot, spam, franks, ramen, tofu, kimchi, rice bowls on the side, family dinner table, warm lighting food photography",
    ],
    "곰탕": [
        "A bowl of Korean beef bone soup (gomtang), clear milky white broth, thin slices of tender beef, chopped green onions on top, served with rice and salt on the side, elegant Korean restaurant, food photography",
        "Traditional Korean gomtang in a ceramic bowl, rich ivory-colored beef bone broth, soft beef slices, minimalist garnish of scallions, side of steamed rice, clean wooden table, natural light photo",
        "Homemade Korean ox bone soup, deep white broth in a stone bowl, generous portions of slow-cooked beef, green onion garnish, small dish of sea salt, warm home kitchen setting, overhead food photo",
        "Close-up of Korean gomtang, steaming hot clear white beef broth, tender meat pieces, simple elegant presentation, chopsticks and Korean spoon, traditional dining setup, appetizing food photography",
        "Korean beef bone soup meal, porcelain bowl of gomtang with milky broth and soft beef, accompanied by rice, kimchi, and side dishes, traditional Korean table setting, warm ambient lighting, top view",
    ],
}


def create_task(prompt):
    """Freepik Mystic API로 이미지 생성 요청"""
    body = {
        "prompt": prompt,
        "resolution": "2k",
        "aspect_ratio": "square_1_1",
        "model": "realism",
    }
    try:
        resp = requests.post(API_URL, headers=HEADERS, json=body, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        task_id = data["data"]["task_id"]
        return task_id
    except Exception as e:
        print(f"  [생성 오류] {e}")
        if hasattr(e, 'response') and e.response is not None:
            print(f"  응답: {e.response.text[:200]}")
        return None


def wait_for_task(task_id, max_wait=120):
    """작업 완료 대기 후 이미지 URL 반환"""
    url = f"{API_URL}/{task_id}"
    elapsed = 0
    interval = 5

    while elapsed < max_wait:
        try:
            resp = requests.get(url, headers=HEADERS, timeout=30)
            resp.raise_for_status()
            data = resp.json()["data"]
            status = data["status"]

            if status == "COMPLETED":
                images = data.get("generated", [])
                return images[0] if images else None
            elif status == "FAILED":
                print(f"  [실패] task_id: {task_id}")
                return None
        except Exception as e:
            print(f"  [조회 오류] {e}")

        time.sleep(interval)
        elapsed += interval

    print(f"  [타임아웃] task_id: {task_id}")
    return None


def download_image(url, filepath):
    """이미지 다운로드"""
    try:
        resp = requests.get(url, timeout=60)
        resp.raise_for_status()
        with open(filepath, "wb") as f:
            f.write(resp.content)
        return True
    except Exception as e:
        print(f"  [다운로드 오류] {e}")
        return False


def generate_images_for_keyword(keyword, review_count=50):
    """키워드별 리뷰 이미지 생성 (프롬프트 변형으로 다양한 이미지)"""
    keyword_dir = os.path.join(OUTPUT_DIR, keyword)
    os.makedirs(keyword_dir, exist_ok=True)

    prompts = PROMPT_TEMPLATES.get(keyword, [])
    if not prompts:
        print(f"  [{keyword}] 프롬프트 없음")
        return {}

    results = {}
    print(f"\n{'='*60}")
    print(f"  {keyword} - 이미지 생성 시작 ({review_count}개)")
    print(f"{'='*60}")

    for i in range(1, review_count + 1):
        # 프롬프트 순환 사용 (5개 프롬프트를 돌려씀)
        prompt = prompts[(i - 1) % len(prompts)]

        # 약간의 변형을 위해 번호 기반 수식어 추가
        variations = [
            ", slightly angled shot",
            ", straight overhead shot",
            ", 45 degree angle shot",
            ", close-up detail shot",
            ", wide table setting shot",
            ", warm golden hour lighting",
            ", soft natural window light",
            ", bright studio lighting",
            ", moody ambient lighting",
            ", rustic wooden table background",
        ]
        variation = variations[(i - 1) % len(variations)]
        full_prompt = prompt + variation

        filepath = os.path.join(keyword_dir, f"{keyword}_{i:03d}.png")

        # 이미 존재하면 스킵
        if os.path.exists(filepath):
            print(f"  [{i:2d}/50] 이미 존재 - 스킵")
            results[i] = filepath
            continue

        print(f"  [{i:2d}/50] 생성 중...", end=" ", flush=True)

        task_id = create_task(full_prompt)
        if not task_id:
            print("요청 실패")
            continue

        image_url = wait_for_task(task_id)
        if not image_url:
            print("생성 실패")
            continue

        if download_image(image_url, filepath):
            print(f"완료 -> {os.path.basename(filepath)}")
            results[i] = filepath
        else:
            print("다운로드 실패")

        # API 속도 제한 대비
        time.sleep(2)

    print(f"\n  [{keyword}] {len(results)}/{review_count}개 이미지 생성 완료")
    return results


def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    # 리뷰 파일 로드
    with open(REVIEWS_FILE, "r", encoding="utf-8") as f:
        reviews_data = json.load(f)

    all_results = {}

    for keyword in ["돼지국밥", "부대찌개", "곰탕"]:
        if keyword not in reviews_data:
            continue

        review_count = len(reviews_data[keyword]["reviews"])
        results = generate_images_for_keyword(keyword, review_count)
        all_results[keyword] = results

    # 리뷰 데이터에 이미지 경로 추가
    for keyword in all_results:
        for review in reviews_data[keyword]["reviews"]:
            no = review["no"]
            if no in all_results[keyword]:
                review["image_path"] = all_results[keyword][no]

    # 업데이트된 리뷰 저장
    output_file = "/Users/jasonmac/Claude/review/generated_reviews_with_images.json"
    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(reviews_data, f, ensure_ascii=False, indent=2)

    print(f"\n\n{'='*60}")
    print(f"  완료! 결과: {output_file}")
    print(f"  이미지 폴더: {OUTPUT_DIR}")
    print(f"{'='*60}")

    # 요약
    for kw in all_results:
        print(f"  {kw}: {len(all_results[kw])}개 이미지")


if __name__ == "__main__":
    main()
