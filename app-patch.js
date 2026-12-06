/* 53데시벨 v1.0.3 경량 패치 (온보딩 스플래시 UI/문구 개선 + 미리보기 복구 + 112 고도화 + 로고 통일) */
(function () {
  'use strict';

  const MANUAL_LOC_KEY = '53db_manual_loc_v1';
  const NEW_LOGO_SRC = './icon-192.png?v=1.0.3';
  const OLD_LOGO_SIG = 'UklGRkoxAABXRUJQ';
  const IS_DESKTOP = !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  function getAppState() {
    return typeof state !== 'undefined' ? state : null;
  }

  function safeToast(msg) {
    if (typeof showToast === 'function') showToast(msg);
    else alert(msg);
  }

  function formatNowKST() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /* =========================================================================
     0. 앱 내부 구 3D 로고 → 새 플랫 53dB 로고(icon-192.png) 자동 통일
        (온보딩 2·3·4번 미리보기 이미지는 건드리지 않도록 조건 정밀화)
     ========================================================================= */
  function replaceOldLogos(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const imgs = scope.querySelectorAll('img');
    imgs.forEach((img) => {
      if (img.dataset.logoUnified) return;
      const src = img.getAttribute('src') || '';
      const alt = img.getAttribute('alt') || '';
      const cls = typeof img.className === 'string' ? img.className : '';

      // 온보딩 미리보기(폰 목업 내부 화면)는 절대 교체하지 않음
      const isPreviewImg = cls.includes('mockup') || cls.includes('preview') || cls.includes('shot') ||
        alt.includes('소음지도') || alt.includes('패턴') || alt.includes('변호사') || alt.includes('화면');
      if (isPreviewImg) return;

      const isOldLogo = src.includes(OLD_LOGO_SIG) ||
        (src.startsWith('data:image/webp;base64,') && (alt.includes('로고') || cls.includes('logo') || cls.includes('avatar')));

      if (isOldLogo) {
        img.dataset.logoUnified = '1';
        img.src = NEW_LOGO_SRC;
        img.style.borderRadius = '22%';
        img.style.objectFit = 'cover';
        img.style.boxShadow = '0 4px 12px rgba(11, 27, 68, 0.22)';
      }
    });
  }

  function setupLogoUnify() {
    document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((lnk) => {
      lnk.href = NEW_LOGO_SRC;
    });

    replaceOldLogos(document);

    const logoObs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.addedNodes && m.addedNodes.length) {
          replaceOldLogos(document);
          patchOnboardingUI();
          break;
        }
      }
    });
    if (document.body) {
      logoObs.observe(document.body, { childList: true, subtree: true });
    }
  }

  /* =========================================================================
     0-1. 스플래시(온보딩) 1번 & 4번 화면 UI·문구 패치
     ========================================================================= */
  function patchOnboardingUI() {
    const allEls = document.querySelectorAll('div, section, p, h1, h2, h3, span');

    allEls.forEach((el) => {
      // 1) 1번 화면 상단 문구 교체 ("더이상 참지마세요. 주민들과 소음피해를 공유하세요.")
      if (el.childElementCount === 0 && el.textContent.trim() === '참지 말고 기록하고, 이웃과 함께') {
        if (el.dataset.patchedSplash1) return;
        el.dataset.patchedSplash1 = '1';
        el.textContent = '더이상 참지마세요.';
        el.style.cssText = 'font-size:16px; font-weight:600; color:#475569; text-align:center; margin-bottom:6px; letter-spacing:-0.02em;';

        const nextEl = el.nextElementSibling;
        if (nextEl && nextEl.textContent.trim() === '53데시벨') {
          nextEl.innerHTML = '주민들과 소음피해를<br>공유하세요.';
          nextEl.style.cssText = 'font-size:22px; font-weight:800; color:#0F172A; text-align:center; line-height:1.35; letter-spacing:-0.03em; margin:0 auto;';
        }

        // 스플래시 전체 배경을 깨끗한 화이트(#FFFFFF)로 통일
        let container = el.closest('[id*="onboard"], [class*="onboard"], [id*="splash"], [class*="splash"], [class*="modal"], [class*="overlay"]');
        if (!container) container = el.parentElement && el.parentElement.parentElement;
        if (container) {
          container.style.background = '#FFFFFF';
          container.style.backgroundColor = '#FFFFFF';
        }
      }

      // 2) 1번 화면 WHO 경고 문구 카드 박스 제거 & 아이콘 축소 + 하단 '53데시벨' 추가
      if (el.childElementCount === 0 && el.textContent.trim() === 'WHO 환경소음 가이드라인') {
        if (el.dataset.patchedWho) return;
        el.dataset.patchedWho = '1';

        const cardBox = el.closest('div[style], div[class]') || el.parentElement;
        if (cardBox) {
          // 카드 공간(배경·테두리·그림자) 완전 제거 후 바탕에 직접 깔끔하게 배치
          cardBox.style.background = 'transparent';
          cardBox.style.backgroundColor = 'transparent';
          cardBox.style.boxShadow = 'none';
          cardBox.style.border = 'none';
          cardBox.style.borderRadius = '0';
          cardBox.style.padding = '0 20px';
          cardBox.style.marginTop = '42px';
          cardBox.style.textAlign = 'center';

          // 카드 위쪽 중앙 로고 찾기 및 축소 + '53데시벨' 라벨 추가
          const slideWrap = cardBox.parentElement;
          if (slideWrap) {
            slideWrap.style.background = '#FFFFFF';
            const centerImg = slideWrap.querySelector('img');
            if (centerImg && !centerImg.dataset.patchedSplashLogo) {
              centerImg.dataset.patchedSplashLogo = '1';
              centerImg.src = NEW_LOGO_SRC;
              centerImg.style.width = '76px';
              centerImg.style.height = '76px';
              centerImg.style.maxWidth = '76px';
              centerImg.style.maxHeight = '76px';
              centerImg.style.borderRadius = '18px';
              centerImg.style.boxShadow = '0 6px 18px rgba(11, 27, 68, 0.14)';
              centerImg.style.display = 'block';
              centerImg.style.margin = '28px auto 12px auto';

              const brandLabel = document.createElement('div');
              brandLabel.textContent = '53데시벨';
              brandLabel.style.cssText = 'font-size:17px; font-weight:800; color:#0F172A; text-align:center; letter-spacing:-0.02em; margin-bottom:4px;';
              centerImg.insertAdjacentElement('afterend', brandLabel);
            }
          }
        }
      }

      // 3) 4번 화면 상단 문구 교체 (무료 법률 대응 & 핵심 가치 반영)
      if (el.childElementCount === 0 && el.textContent.trim() === '피해주민 수임료 0원') {
        el.textContent = '기록이 모여 시작되는 무료 법률 대응';
      }
      if (el.childElementCount === 0 && el.textContent.trim() === '변호사가 먼저 찾아와 해결해요') {
        el.innerHTML = '누적된 피해 사례,<br>변호사가 직접 찾아옵니다';
        el.style.lineHeight = '1.35';
      }
    });
  }

  /* =========================================================================
     1. 112 문자 신고 고도화 (정확한 주소 · 시각/패턴 · AI 규칙 요약 · 편집 지원)
     ========================================================================= */
  function buildSmart112Text() {
    const st = getAppState();
    const post = st && Array.isArray(st.posts)
      ? (st.posts.find((p) => p.id === st.selectedPostId) || st.posts[0] || null)
      : null;

    const nowStr = formatNowKST();

    if (!post) {
      const dong = (st && st.viewportDong) ? st.viewportDong : '현재 위치';
      return [
        '[53데시벨 소음신고]',
        `일시: ${nowStr}`,
        `장소: ${dong} 인근 (상세 주소/건물명을 입력해 주세요)`,
        '유형/강도: 생활소음',
        '내용: 지속적인 소음으로 피해가 심각합니다. 현장 확인 및 계도 부탁드립니다.'
      ].join('\n');
    }

    const metrics = (typeof computePostMetrics === 'function') ? computePostMetrics(post) : null;
    const who = (typeof WHO_LEVELS !== 'undefined' && WHO_LEVELS[post.whoLevel])
      ? WHO_LEVELS[post.whoLevel]
      : { full: '체감 강도 높음' };

    const dayStr = post.day || '반복 발생';
    const peakH = (metrics && typeof metrics.peakHour === 'number')
      ? metrics.peakHour
      : (typeof post.hour === 'number' ? post.hour : null);
    const hourStr = (peakH !== null)
      ? (typeof formatKoreanHour === 'function' ? formatKoreanHour(peakH) : `${String(peakH).padStart(2, '0')}시`)
      : '';
    const patternStr = hourStr ? ` (패턴: ${dayStr} · ${hourStr} 집중)` : ` (패턴: ${dayStr})`;

    const road = (post.roadAddr || '').trim();
    const jibun = (post.jibunAddr || '').trim();
    const bldg = (post.bldgName || '').trim();
    const dong = (post.adminDong || (st && st.viewportDong) || '').trim();

    let addr = road || jibun || dong || '위치 정보 확인 필요';
    if (road && jibun && !road.includes(jib
