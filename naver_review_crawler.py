import json
import time
import re
import sys

try:
    import undetected_chromedriver as uc
    USE_UC = True
except ImportError:
    from selenium import webdriver
    from selenium.webdriver.chrome.options import Options
    USE_UC = False

from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC


def create_driver():
    if USE_UC:
        options = uc.ChromeOptions()
        options.add_argument("--headless=new")
        options.add_argument("--window-size=1920,1080")
        driver = uc.Chrome(options=options)
    else:
        from selenium.webdriver.chrome.options import Options
        options = Options()
        options.add_argument("--headless=new")
        options.add_argument("--window-size=1920,1080")
        options.add_argument("--disable-blink-features=AutomationControlled")
        options.add_experimental_option("excludeSwitches", ["enable-automation"])
        driver = webdriver.Chrome(options=options)
    return driver


def search_and_get_reviews(driver, keyword, review_count=50):
    """키워드로 네이버 쇼핑 검색 후 리뷰 수집"""
    print(f"\n{'='*60}")
    print(f"  키워드: {keyword}")
    print(f"{'='*60}")

    # 네이버 쇼핑 검색
    search_url = f"https://search.shopping.naver.com/search/all?query={keyword}&sort=review"
    print(f"  검색 중...")
    driver.get(search_url)
    time.sleep(4)

    # 봇 차단 확인
    page_text = driver.find_element(By.TAG_NAME, "body").text
    if "접속이 일시적으로 제한" in page_text:
        print("  [!] 네이버 쇼핑 접근 차단됨 - 쿠팡으로 전환")
        return search_coupang(driver, keyword, review_count)

    products = extract_naver_products(driver)
    if not products:
        print("  네이버 상품 없음 - 쿠팡으로 전환")
        return search_coupang(driver, keyword, review_count)

    print(f"\n  [검색된 상품 {len(products)}개]")
    for i, p in enumerate(products[:5], 1):
        print(f"  {i}. {p['name'][:50]} | 리뷰:{p.get('review_count', '?')}개")

    # 리뷰 수집
    all_reviews = []
    for p in products[:5]:
        if len(all_reviews) >= review_count:
            break
        remaining = review_count - len(all_reviews)
        reviews = collect_naver_reviews(driver, p, remaining)
        if reviews:
            all_reviews.extend(reviews)
            print(f"     -> {len(reviews)}개 수집")
        time.sleep(1)

    print(f"\n  [총 {len(all_reviews)}개 리뷰 수집]")
    return products, all_reviews[:review_count]


def extract_naver_products(driver):
    """네이버 쇼핑 상품 추출"""
    products = []
    try:
        page_source = driver.page_source
        match = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', page_source, re.DOTALL)
        if match:
            data = json.loads(match.group(1))
            items = data.get("props", {}).get("pageProps", {}).get("initialState", {}).get("products", {}).get("list", [])
            for item in items[:10]:
                if isinstance(item, dict) and item.get("item"):
                    it = item["item"]
                    products.append({
                        "name": re.sub(r'<[^>]+>', '', it.get("productTitle", "")),
                        "nvMid": it.get("nvMid", it.get("id", "")),
                        "review_count": it.get("reviewCount", 0),
                        "price": it.get("price", ""),
                        "mall": it.get("mallName", ""),
                        "link": it.get("mallProductUrl", ""),
                    })
    except:
        pass
    return products


def collect_naver_reviews(driver, product, count=50):
    """네이버 카탈로그 리뷰 수집"""
    nvmid = product.get("nvMid", "")
    if not nvmid:
        return []

    reviews = []
    review_url = f"https://search.shopping.naver.com/catalog/{nvmid}?tab=review"
    print(f"  >> '{product['name'][:40]}' 리뷰 수집 중...")

    try:
        driver.get(review_url)
        time.sleep(3)

        for page in range(1, 6):
            els = driver.find_elements(By.CSS_SELECTOR, "[class*='reviewItems_text']")
            if not els:
                els = driver.find_elements(By.CSS_SELECTOR, "p[class*='review'], div[class*='reviewContent'], [class*='review_txt']")

            for el in els:
                text = el.text.strip()
                if text and len(text) > 10 and text not in [r["content"] for r in reviews]:
                    reviews.append({
                        "content": text[:500],
                        "rating": 0,
                        "date": "",
                        "title": "",
                    })
                if len(reviews) >= count:
                    break

            if len(reviews) >= count:
                break

            # 다음 페이지
            try:
                page_btns = driver.find_elements(By.CSS_SELECTOR, "[class*='pagination'] a, button[class*='page']")
                clicked = False
                for btn in page_btns:
                    if btn.text.strip() == str(page + 1):
                        btn.click()
                        time.sleep(2)
                        clicked = True
                        break
                if not clicked:
                    break
            except:
                break
    except Exception as e:
        print(f"     [리뷰 수집 오류] {e}")

    return reviews[:count]


def search_coupang(driver, keyword, review_count=50):
    """쿠팡에서 상품 검색 및 리뷰 수집"""
    print(f"  쿠팡 검색 중: {keyword}")

    search_url = f"https://www.coupang.com/np/search?component=&q={keyword}&channel=user"
    driver.get(search_url)
    time.sleep(3)

    products = []
    all_reviews = []

    try:
        # 상품 추출
        items = driver.find_elements(By.CSS_SELECTOR, "li.search-product, li[class*='product']")
        if not items:
            items = driver.find_elements(By.CSS_SELECTOR, "a.search-product-link")

        print(f"  쿠팡 상품 {len(items)}개 발견")

        for item in items[:10]:
            try:
                name_el = item.find_elements(By.CSS_SELECTOR, "div.name, [class*='name'], [class*='title']")
                name = name_el[0].text.strip() if name_el else ""

                link_el = item.find_elements(By.CSS_SELECTOR, "a[href*='/vp/products/']")
                if not link_el:
                    link_el = item.find_elements(By.TAG_NAME, "a")
                link = link_el[0].get_attribute("href") if link_el else ""

                review_el = item.find_elements(By.CSS_SELECTOR, "[class*='rating-total-count'], [class*='count']")
                review_text = review_el[0].text if review_el else "(0)"
                review_num = re.findall(r'[\d,]+', review_text)
                review_num = int(review_num[0].replace(",", "")) if review_num else 0

                price_el = item.find_elements(By.CSS_SELECTOR, "strong.price-value, [class*='price']")
                price = price_el[0].text.strip() if price_el else ""

                if name and link:
                    products.append({
                        "name": name[:60],
                        "link": link,
                        "review_count": review_num,
                        "price": price,
                        "mall": "쿠팡",
                    })
            except:
                continue

        if products:
            print(f"\n  [쿠팡 검색 결과]")
            for i, p in enumerate(products[:5], 1):
                print(f"  {i}. {p['name']} | 리뷰:{p['review_count']}개 | {p['price']}")

            # 리뷰 수집 (리뷰 많은 순)
            products_sorted = sorted(products, key=lambda x: x.get("review_count", 0), reverse=True)
            for p in products_sorted[:5]:
                if len(all_reviews) >= review_count:
                    break
                if not p.get("link"):
                    continue

                remaining = review_count - len(all_reviews)
                reviews = collect_coupang_reviews(driver, p["link"], remaining)
                if reviews:
                    print(f"     '{p['name'][:30]}' -> {len(reviews)}개 수집")
                    all_reviews.extend(reviews)
                time.sleep(1)

    except Exception as e:
        print(f"  [쿠팡 검색 오류] {e}")

    print(f"\n  [총 {len(all_reviews)}개 리뷰 수집]")
    return products, all_reviews[:review_count]


def collect_coupang_reviews(driver, product_url, count=50):
    """쿠팡 상품 리뷰 수집"""
    reviews = []
    try:
        driver.get(product_url)
        time.sleep(3)

        # 리뷰 섹션으로 스크롤
        driver.execute_script("window.scrollTo(0, document.body.scrollHeight * 0.6);")
        time.sleep(2)

        for page in range(1, 6):
            # 리뷰 텍스트 추출
            review_els = driver.find_elements(By.CSS_SELECTOR,
                "div.sdp-review__article__list__review__content, "
                "div[class*='review__content'], "
                "div.js_reviewArticleContentContainer, "
                "span.js_reviewArticleContent")

            if not review_els:
                review_els = driver.find_elements(By.CSS_SELECTOR, "div[class*='review'] p, section[class*='review'] div")

            for el in review_els:
                text = el.text.strip()
                if text and len(text) > 10 and text not in [r["content"] for r in reviews]:
                    # 별점
                    rating = 0
                    try:
                        parent = el.find_element(By.XPATH, "./ancestor::article | ./ancestor::div[contains(@class,'review')]")
                        star_els = parent.find_elements(By.CSS_SELECTOR, "[class*='star'], [class*='rating']")
                        for s in star_els:
                            width_match = re.search(r'width:\s*(\d+)', s.get_attribute("style") or "")
                            if width_match:
                                rating = int(int(width_match.group(1)) / 20)
                                break
                    except:
                        pass

                    reviews.append({
                        "content": text[:500],
                        "rating": rating,
                        "date": "",
                        "title": "",
                    })
                if len(reviews) >= count:
                    break

            if len(reviews) >= count:
                break

            # 다음 페이지
            try:
                next_btn = driver.find_elements(By.CSS_SELECTOR, "button[class*='next'], a[class*='next']")
                if next_btn:
                    next_btn[0].click()
                    time.sleep(2)
                else:
                    break
            except:
                break

    except Exception as e:
        print(f"     [쿠팡 리뷰 오류] {e}")

    return reviews[:count]


def analyze_reviews(reviews, keyword):
    """리뷰 분석"""
    if not reviews:
        return {}

    total = len(reviews)
    ratings = [r.get("rating", 0) for r in reviews if r.get("rating")]
    avg_rating = sum(ratings) / len(ratings) if ratings else 0

    rating_dist = {}
    for r in ratings:
        score = int(r)
        rating_dist[score] = rating_dist.get(score, 0) + 1

    lengths = [len(r.get("content", "")) for r in reviews]
    avg_length = sum(lengths) / len(lengths) if lengths else 0

    all_text = " ".join([r.get("content", "") for r in reviews])

    positive_words = ["맛있", "좋", "최고", "만족", "추천", "신선", "깔끔", "든든", "진하", "푸짐",
                      "재구매", "또 시", "감동", "훌륭", "대박", "굿", "괜찮", "간편", "편리", "고소"]
    negative_words = ["별로", "실망", "아쉬", "짜", "싱겁", "느끼", "비싸", "양이 적", "늦",
                      "불만", "안좋", "맛없", "비추", "냄새"]

    pos_count = {w: all_text.count(w) for w in positive_words if all_text.count(w) > 0}
    neg_count = {w: all_text.count(w) for w in negative_words if all_text.count(w) > 0}

    return {
        "keyword": keyword,
        "total_reviews": total,
        "avg_rating": round(avg_rating, 1),
        "rating_distribution": dict(sorted(rating_dist.items(), reverse=True)),
        "avg_review_length": round(avg_length),
        "positive_keywords": dict(sorted(pos_count.items(), key=lambda x: x[1], reverse=True)),
        "negative_keywords": dict(sorted(neg_count.items(), key=lambda x: x[1], reverse=True)),
    }


def print_analysis(analysis, reviews):
    if not analysis or not reviews:
        print("  분석할 리뷰가 없습니다.")
        return

    print(f"\n{'─'*60}")
    print(f"  [{analysis['keyword']}] 리뷰 분석 결과")
    print(f"{'─'*60}")
    print(f"  총 리뷰 수: {analysis['total_reviews']}개")
    if analysis['avg_rating'] > 0:
        print(f"  평균 별점: {analysis['avg_rating']}/5")
    print(f"  평균 리뷰 길이: {analysis['avg_review_length']}자")

    if analysis['rating_distribution']:
        print(f"\n  [별점 분포]")
        for score in sorted(analysis['rating_distribution'].keys(), reverse=True):
            count = analysis['rating_distribution'][score]
            bar = '█' * min(count, 40)
            print(f"    {score}점: {bar} ({count}개)")

    if analysis['positive_keywords']:
        print(f"\n  [긍정 키워드]")
        for w, c in list(analysis['positive_keywords'].items())[:10]:
            print(f"    '{w}' - {c}회")

    if analysis['negative_keywords']:
        print(f"\n  [부정 키워드]")
        for w, c in list(analysis['negative_keywords'].items())[:10]:
            print(f"    '{w}' - {c}회")

    print(f"\n  [리뷰 샘플 (상위 10개)]")
    shown = 0
    for r in reviews:
        if shown >= 10:
            break
        content = r.get("content", "").replace("\n", " ").strip()
        if len(content) > 20:
            shown += 1
            rating_str = f"[{r['rating']}점] " if r.get('rating') else ""
            print(f"    {shown}. {rating_str}{content[:150]}")


def main():
    keywords = ["돼지국밥", "부대찌개", "곰탕"]
    all_results = {}

    print("드라이버 초기화 중...")
    driver = create_driver()
    print("드라이버 준비 완료\n")

    try:
        for kw in keywords:
            products, reviews = search_and_get_reviews(driver, kw, review_count=50)
            analysis = analyze_reviews(reviews, kw)
            print_analysis(analysis, reviews)
            all_results[kw] = {
                "products": products,
                "reviews": reviews,
                "analysis": analysis,
            }
            time.sleep(2)
    finally:
        driver.quit()

    # JSON 저장
    output_file = "/Users/jasonmac/Claude/review/naver_reviews_result.json"
    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(all_results, f, ensure_ascii=False, indent=2)

    print(f"\n{'='*60}")
    print(f"  결과 저장: {output_file}")
    print(f"{'='*60}")


if __name__ == "__main__":
    main()
