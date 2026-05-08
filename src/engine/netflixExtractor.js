// 백그라운드 추출용 BrowserView 안에서 실행되는 스크립트들.
// 사용자에게 보이는 좌측 원본 뷰에는 절대 주입하지 않는다.

// lazy-load된 row까지 모두 트리거하기 위해 끝까지 스크롤
const SCROLL_SCRIPT = `
new Promise(async (resolve) => {
  // 첫 렌더 대기
  await new Promise(r => setTimeout(r, 3000));
  // 끝까지 스크롤
  for (let i = 0; i < 15; i++) {
    window.scrollBy(0, 800);
    await new Promise(r => setTimeout(r, 600));
  }
  window.scrollTo(0, 0);
  await new Promise(r => setTimeout(r, 1000));
  resolve();
});
`;

// 카드 데이터 추출 (id, 제목, 썸네일, href)
// 셀렉터는 넷플릭스 분기마다 바뀌므로 폴백을 여러 겹 둠
const EXTRACT_SCRIPT = `
(function() {
  const cards = document.querySelectorAll(
    '.title-card, [data-uia="title-card"], .slider-item, [data-uia*="title-card"]'
  );

  const seen = new Set();
  const results = [];

  cards.forEach(card => {
    const link = card.querySelector('a[href*="/watch/"], a[href*="jbv="]');
    if (!link) return;

    const href = link.href;
    const idMatch = href.match(/\\/watch\\/(\\d+)/) || href.match(/jbv=(\\d+)/);
    if (!idMatch) return;
    const id = idMatch[1];
    if (seen.has(id)) return;
    seen.add(id);

    const img = card.querySelector('img');
    const title = (img && img.alt)
                || card.getAttribute('aria-label')
                || link.getAttribute('aria-label')
                || '';

    results.push({
      id,
      title: title.trim(),
      thumbnail: (img && img.src) || '',
      href
    });
  });

  return results;
})();
`;

// 현재 URL 확인용 (로그인 상태 판별)
const CURRENT_URL_SCRIPT = `window.location.href`;

module.exports = { SCROLL_SCRIPT, EXTRACT_SCRIPT, CURRENT_URL_SCRIPT };
