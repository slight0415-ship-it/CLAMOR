/* 53데시벨 v1.2.3 경량 패치 (변호사 전용 맵 카드 컨테이너 탐색 버그 수정·풀폭 정렬·다건 가로 스와이프 + PC 초기위치 보정 개선 + 메인화면 정상 진입 + 스플래시 5장·404 0건) */
(function () {
  'use strict';

  const MANUAL_LOC_KEY = '53db_manual_loc_v1';
  const CONSENT_LOC_KEY = '53db_lawyer_consents_v1';
  const NEW_LOGO_SRC = './icon-192.png?v=1.2.3';
  const OLD_LOGO_SIG = 'UklGRkoxAABXRUJQ';
  const IS_DESKTOP = !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  const PERM_PROMPT_KEY = '53db_perm_prompted_v1';

  // ★ 5장 스플래시 최종 문구 & 순서 설정 (전 슬라이드 상단 1줄 서브 + 1줄 메인 통일)
  const SPLASH_SLIDES = [
    {
      id: 'intro',
      type: 'intro',
      sub: '소음 없는 쾌적한 우리 동네',
      titleHtml: '조용히 살 권리 지킴이'
    },
    {
      id: 'map',
      type: 'image',
      sub: '공공데이터 기반, 소음 위치와 상태 표시',
      titleHtml: '우리 동네 소음지도',
      sources: ['./splash-2.png?v=1.2.3', './splash-2.jpg?v=1.2.3'],
      pos: 'top center'
    },
    {
      id: 'community',
      type: 'image',
      sub: '소음 피해를 주민들과 공유하세요',
      titleHtml: '소음 퇴치 커뮤니티',
      sources: ['./splash-community-3.jpg?v=1.2.3', './splash-community.jpg?v=1.2.3', './splash-community.png?v=1.2.3'],
      pos: 'top center'
    },
    {
      id: 'pattern',
      type: 'image',
      sub: '소음 정보를 AI 분석한 신뢰지수(NRI)',
      titleHtml: '24시간 소음 패턴 예측',
      sources: ['./splash-3.png?v=1.2.3', './splash-3.jpg?v=1.2.3'],
      pos: 'top center'
    },
    {
      id: 'lawyer',
      type: 'image',
      sub: '우리가 만든 소음 기록',
      titleHtml: '찾아오는 변호사, 무료 법률 대응',
      sources: ['./splash-4.png?v=1.2.3', './splash-4.jpg?v=1.2.3'],
      pos: 'top center'
    }
  ];

  // 스크립트 파싱 즉시 스플래시 이미지 선행 프리로드 (네트워크 지연으로 인한 빈 화면 방지)
  try {
    SPLASH_SLIDES.forEach((s) => {
      if (s.type === 'image' && Array.isArray(s.sources) && s.sources[0]) {
        const pre = new Image();
        pre.src = s.sources[0];
      }
    });
  } catch (e) {}

  let isApplyingPatches = false;
  let patchTimer = null;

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

  function setImp(el, prop, val) {
    if (!el || !el.style) return;
    if (el.style.getPropertyValue(prop) === val && el.style.getPropertyPriority(prop) === 'important') return;
    el.style.setProperty(prop, val, 'important');
  }

  function schedulePatches(delay) {
    if (patchTimer) return;
    patchTimer = setTimeout(() => {
      patchTimer = null;
      runAllUIPatches();
    }, typeof delay === 'number' ? delay : 100);
  }

  function runAllUIPatches() {
    if (isApplyingPatches) return;
    isApplyingPatches = true;
    try {
      replaceOldLogos(document);
      patchOnboardingUI();
      injectConsentStatusBtn(false);
      patchNRICardReadability();
      patchCommentInputUX();
      patchLawyerMapUX();
    } catch (err) {
      console.warn('[53dB v1.2.3] UI patch warning:', err);
    } finally {
      isApplyingPatches = false;
    }
  }

  /* =========================================================================
     0. 앱 내부 구 3D 로고 → 새 플랫 53dB 로고(icon-192.png) 자동 통일
     ========================================================================= */
  function replaceOldLogos(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const imgs = scope.querySelectorAll('img');
    imgs.forEach((img) => {
      if (img.dataset.logoUnified || img.dataset.hdSlide) return;
      if (img.closest('#screen-splash')) return;

      const src = img.getAttribute('src') || '';
      const alt = img.getAttribute('alt') || '';
      const cls = typeof img.className === 'string' ? img.className : '';

      const isPreviewImg = cls.includes('mockup') || cls.includes('preview') || cls.includes('shot') ||
        src.includes('splash-') ||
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

    runAllUIPatches();

    // style 속성 감시 제거 + 디바운스로 무한루프 및 메인 스레드 먹통 원천 차단
    const domObs = new MutationObserver(() => {
      if (isApplyingPatches) return;
      schedulePatches(120);
    });
    if (document.body) {
      domObs.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'class']
      });
    }

    // 모달 열림/화면 전환 클릭 직후 안전하게 한 번 더 반영
    document.addEventListener('click', () => {
      schedulePatches(160);
    }, true);
  }

  /* =========================================================================
     0-1. 스플래시(온보딩) 5장 확장 + 휘슬(Whistle) 풀스크린 반투명 스타일 + 권한 동의 모달
          - 1: 53데시벨 소개(WHO 가이드라인) / 2: 우리 동네 소음지도 / 3: 소음퇴치 커뮤니티
            4: 실시간 소음 패턴 분석 / 5: 변호사가 직접 찾아옵니다
          - 기존 #screen-splash 종료 로직(건너뛰기/시작하기) 100% 연동
          - 좌우 터치 스와이프 + 하단 점(인디케이터) 직접 클릭 이동 지원
     ========================================================================= */
  function isVisibleEl(el) {
    if (!el) return false;
    if (el.hidden) return false;
    if (typeof el.closest === 'function' && el.closest('[hidden]')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function ensureSplashV15Styles() {
    if (document.getElementById('splash-v115-styles')) return;
    const style = document.createElement('style');
    style.id = 'splash-v115-styles';
    style.textContent = [
      '#screen-splash { background: #F8FAFC !important; overflow: hidden !important; position: fixed !important; inset: 0 !important; padding: 0 !important; }',
      '#splash-v115-root {',
      '  position: relative; width: 100%; height: 100%; max-width: 480px; margin: 0 auto;',
      '  display: flex; flex-direction: column; background: #F8FAFC; overflow: hidden;',
      '  font-family: inherit; box-sizing: border-box;',
      '}',
      '.sp15-topbar {',
      '  display: flex; justify-content: space-between; align-items: center;',
      '  padding: 16px 20px 6px 20px; flex-shrink: 0; z-index: 20;',
      '}',
      '.sp15-ver {',
      '  font-size: 12px; font-weight: 700; color: #64748B; background: #E2E8F0;',
      '  padding: 4px 10px; border-radius: 999px; letter-spacing: -0.01em;',
      '}',
      '.sp15-skip {',
      '  border: none; background: transparent; color: #475569; font-size: 14.5px;',
      '  font-weight: 700; cursor: pointer; padding: 6px 4px; letter-spacing: -0.02em;',
      '}',
      '.sp15-header {',
      '  text-align: center; padding: 12px 16px 8px 16px; flex-shrink: 0; z-index: 20;',
      '}',
      '.sp15-sub {',
      '  font-size: clamp(13.5px, 3.8vw, 15px); font-weight: 600; color: #475569; margin-bottom: 6px;',
      '  letter-spacing: -0.025em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;',
      '}',
      '.sp15-title {',
      '  font-size: clamp(20px, 5.5vw, 24px); font-weight: 800; color: #0F172A; line-height: 1.28;',
      '  letter-spacing: -0.035em; white-space: nowrap; min-height: 31px;',
      '}',
      '.sp15-dots {',
      '  display: flex; justify-content: center; align-items: center; gap: 7px;',
      '  padding: 8px 0 12px 0; flex-shrink: 0; z-index: 20;',
      '}',
      '.sp15-dot {',
      '  width: 7px; height: 7px; border-radius: 999px; background: #CBD5E1;',
      '  border: none; padding: 0; cursor: pointer; transition: all 0.22s ease;',
      '}',
      '.sp15-dot.active { width: 22px; background: #1E3A8A; }',
      '.sp15-stage {',
      '  position: relative; flex: 1; width: 100%; overflow: hidden; display: flex;',
      '  align-items: flex-start; justify-content: center;',
      '}',
      '.sp15-slide {',
      '  display: none; width: 100%; height: 100%; flex-direction: column;',
      '  align-items: center; justify-content: flex-start; box-sizing: border-box;',
      '}',
      '.sp15-slide.active { display: flex; }',
      '.sp15-slide[data-sp15-slide="0"] {',
      '  justify-content: center; padding-bottom: 92px;',
      '}',
      '.sp15-intro-wrap {',
      '  width: 100%; max-width: 336px; padding: 0 24px;',
      '  box-sizing: border-box; display: flex; flex-direction: column; align-items: center;',
      '}',
      '.sp15-logo-img {',
      '  width: 86px; height: 86px; border-radius: 22px; display: block;',
      '  box-shadow: 0 10px 26px rgba(11, 27, 68, 0.18); margin-bottom: 14px;',
      '}',
      '.sp15-brand-name {',
      '  font-size: 21px; font-weight: 800; color: #0F172A; letter-spacing: -0.025em; margin-bottom: 42px;',
      '}',
      '.sp15-who-wrap {',
      '  width: 100%; text-align: left; padding-left: 14px;',
      '  border-left: 3px solid #1E3A8A; box-sizing: border-box;',
      '}',
      '.sp15-who-badge {',
      '  display: inline-block; font-size: 13px; font-weight: 800; color: #1E3A8A;',
      '  background: #DBEAFE; padding: 4px 11px; border-radius: 999px; margin-bottom: 10px;',
      '}',
      '.sp15-who-desc {',
      '  font-size: 15.5px; line-height: 1.68; color: #1E293B; font-weight: 500;',
      '  word-break: keep-all; margin: 0; letter-spacing: -0.02em;',
      '}',
      '.sp15-frame {',
      '  width: 84%; max-width: 350px; min-width: 260px;',
      '  height: calc(100% + 12px);',
      '  margin: 4px auto 0 auto;',
      '  border-radius: 28px 28px 0 0;',
      '  background: #FFFFFF;',
      '  border: 1px solid rgba(203, 213, 225, 0.8);',
      '  border-bottom: none;',
      '  box-shadow: 0 18px 44px rgba(15, 23, 42, 0.13);',
      '  overflow: hidden; position: relative; box-sizing: border-box;',
      '}',
      '.sp15-frame img {',
      '  width: 100%; height: 100%; object-fit: cover; object-position: top center;',
      '  display: block; border-radius: 0; margin: 0; filter: none;',
      '  opacity: 0; transition: opacity 0.22s ease-out; color: transparent; font-size: 0;',
      '}',
      '.sp15-frame img.loaded { opacity: 1; }',
      '.sp15-cta-bar {',
      '  position: absolute; left: 0; right: 0; bottom: 0; z-index: 30;',
      '  padding: 46px 20px 22px 20px;',
      '  background: linear-gradient(180deg, rgba(248,250,252,0) 0%, rgba(248,250,252,0.74) 36%, rgba(248,250,252,0.97) 72%, #F8FAFC 100%);',
      '  display: flex; align-items: center; gap: 10px; box-sizing: border-box;',
      '}',
      '.sp15-btn-prev {',
      '  flex: 0 0 76px; height: 52px; border-radius: 14px; border: 1px solid #CBD5E1;',
      '  background: rgba(255, 255, 255, 0.92); color: #334155; font-size: 15px;',
      '  font-weight: 700; cursor: pointer;',
      '}',
      '.sp15-btn-next {',
      '  flex: 1; height: 52px; border-radius: 14px; border: none;',
      '  background: #0F172A; color: #FFFFFF; font-size: 16px; font-weight: 800;',
      '  cursor: pointer; letter-spacing: -0.02em; box-shadow: 0 6px 16px rgba(15, 23, 42, 0.18);',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function showSplashPermissionModal() {
    if (document.getElementById('modal-splash-permission-v14')) return;
    try {
      if (localStorage.getItem(PERM_PROMPT_KEY) === 'done') return;
    } catch (e) {}

    const modal = document.createElement('div');
    modal.id = 'modal-splash-permission-v14';
    modal.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:100000',
      'display:flex', 'align-items:center', 'justify-content:center',
      'background:rgba(15, 23, 42, 0.58)', 'padding:22px', 'box-sizing:border-box'
    ].join(';');

    modal.innerHTML = [
      '<div style="width:100%; max-width:340px; background:#FFFFFF; border-radius:24px; padding:26px 22px 20px; box-shadow:0 20px 48px rgba(15,23,42,0.28); text-align:center; font-family:inherit; box-sizing:border-box;">',
      '  <img src="' + NEW_LOGO_SRC + '" alt="53데시벨" style="width:48px; height:48px; border-radius:13px; margin:0 auto 14px auto; display:block; box-shadow:0 4px 12px rgba(11,27,68,0.16);" />',
      '  <div style="font-size:18px; font-weight:800; color:#0F172A; letter-spacing:-0.03em; margin-bottom:10px;">53데시벨 접근 권한 안내</div>',
      '  <div style="font-size:14.5px; font-weight:700; color:#DC2626; text-decoration:underline; text-underline-offset:4px; line-height:1.45; margin-bottom:14px; word-break:keep-all;">우리 동네 소음 지도와 알림을 받기 위해<br>권한 허용이 필요합니다.</div>',
      '  <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:14px; padding:12px 14px; text-align:left; margin-bottom:14px; display:flex; flex-direction:column; gap:10px;">',
      '    <div style="display:flex; align-items:flex-start; gap:8px;">',
      '      <span style="font-size:15px; line-height:1.3;">📍</span>',
      '      <div style="font-size:13px; line-height:1.45; color:#334155;"><b style="color:#0F172A;">위치 권한 (필수)</b><br>내 주변 소음 지도 확인 및 정확한 위치 제보</div>',
      '    </div>',
      '    <div style="display:flex; align-items:flex-start; gap:8px;">',
      '      <span style="font-size:15px; line-height:1.3;">🔔</span>',
      '      <div style="font-size:13px; line-height:1.45; color:#334155;"><b style="color:#0F172A;">알림 권한 (권장)</b><br>이웃 공감·댓글 및 변호사 매칭 진행 알림</div>',
      '    </div>',
      '  </div>',
      '  <div style="font-size:12px; color:#64748B; line-height:1.45; margin-bottom:18px; word-break:keep-all;">권한은 서비스 이용 중 언제든지 기기 설정에서 변경할 수 있습니다.</div>',
      '  <button type="button" id="btn-perm-allow-v14" style="width:100%; padding:14px; border:none; border-radius:14px; background:#0F172A; color:#FFFFFF; font-size:15px; font-weight:800; cursor:pointer; margin-bottom:8px;">권한 설정하고 시작하기</button>',
      '  <button type="button" id="btn-perm-skip-v14" style="width:100%; padding:10px; border:none; background:transparent; color:#64748B; font-size:14px; font-weight:600; cursor:pointer;">나중에</button>',
      '</div>'
    ].join('');

    document.body.appendChild(modal);

    const finish = () => {
      try { localStorage.setItem(PERM_PROMPT_KEY, 'done'); } catch (e) {}
      modal.remove();
    };

    modal.querySelector('#btn-perm-skip-v14').onclick = finish;

    modal.querySelector('#btn-perm-allow-v14').onclick = async () => {
      const btn = modal.querySelector('#btn-perm-allow-v14');
      btn.disabled = true;
      btn.textContent = '권한 확인 중...';

      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'default' && typeof Notification.requestPermission === 'function') {
          await Notification.requestPermission();
        }
      } catch (e) {}

      try {
        if (navigator.geolocation) {
          await new Promise((resolve) => {
            let done = false;
            const end = () => { if (!done) { done = true; resolve(); } };
            setTimeout(end, 3500);
            navigator.geolocation.getCurrentPosition(end, end, { enableHighAccuracy: false, timeout: 3000, maximumAge: 60000 });
          });
        }
      } catch (e) {}

      finish();
    };
  }

  function loadImageWithFallback(imgEl, sources, idx) {
    if (!imgEl || !Array.isArray(sources) || idx >= sources.length) return;
    const url = sources[idx];
    imgEl.onload = () => {
      imgEl.classList.add('loaded');
    };
    imgEl.onerror = () => {
      if (idx + 1 < sources.length) {
        loadImageWithFallback(imgEl, sources, idx + 1);
      }
    };
    imgEl.src = url;
    if (imgEl.complete && imgEl.naturalWidth > 0) {
      imgEl.classList.add('loaded');
    }
  }

  function finishOriginalSplash(splashRoot) {
    // 1) 기존 숨겨둔 '건너뛰기' 또는 '시작하기' 버튼 클릭 트리거 (기존 앱 전환·스토리지 로직 100% 보존)
    const origBtns = Array.from(splashRoot.querySelectorAll('button')).filter((b) => !b.closest('#splash-v115-root'));
    const skipBtn = origBtns.find((b) => {
      const t = (b.textContent || '').trim();
      return t.includes('건너뛰기') || t.includes('둘러보기') || t.includes('시작하기');
    });
    if (skipBtn) {
      skipBtn.click();
    } else {
      splashRoot.hidden = true;
      splashRoot.style.display = 'none';
    }
  }

  function buildFiveSlideSplash(splashRoot) {
    if (document.getElementById('splash-v115-root')) return;

    // 기존 4장 스플래시 DOM은 삭제하지 않고 숨김 처리 (종료 버튼 이벤트 보존)
    Array.from(splashRoot.children).forEach((child) => {
      if (child.id !== 'splash-v115-root') {
        setImp(child, 'display', 'none');
      }
    });

    const wrap = document.createElement('div');
    wrap.id = 'splash-v115-root';

    const dotsHtml = SPLASH_SLIDES.map((_, idx) =>
      `<button type="button" class="sp15-dot ${idx === 0 ? 'active' : ''}" data-sp15-dot="${idx}" aria-label="${idx + 1}번 화면"></button>`
    ).join('');

    // 기존 index.html 스플래시에 들어있던 WHO 건강 경고 원문을 우선 추출 (없으면 강력 경고 문구 사용)
    let origWhoHtml = '';
    try {
      const whoCandidates = Array.from(splashRoot.querySelectorAll('div, p, span'))
        .filter((el) => !el.closest('#splash-v115-root'));
      const badgeEl = whoCandidates.find((el) => el.childElementCount === 0 && (el.textContent || '').trim() === 'WHO 환경소음 가이드라인');
      if (badgeEl) {
        const box = badgeEl.closest('div[style], div[class]') || badgeEl.parentElement;
        if (box) {
          const descEls = Array.from(box.querySelectorAll('p, div, span')).filter((c) => {
            if (c === badgeEl || c.contains(badgeEl)) return false;
            const t = (c.textContent || '').trim();
            return t.length >= 25 && c.querySelectorAll('p, div').length === 0;
          });
          if (descEls.length > 0) {
            origWhoHtml = descEls.map((d) => d.innerHTML.trim()).join('<br>');
          }
        }
      }
    } catch (e) {}

    if (!origWhoHtml) {
      origWhoHtml = '세계보건기구(WHO)는 <b style="color:#DC2626;">53dB 이상의 소음</b>에 지속 노출될 경우 <b>수면장애, 만성 스트레스, 심혈관 질환 등 건강에 심각한 악영향</b>을 미친다고 경고합니다.';
    }

    const slidesHtml = SPLASH_SLIDES.map((s, idx) => {
      if (s.type === 'intro') {
        return [
          `<div class="sp15-slide ${idx === 0 ? 'active' : ''}" data-sp15-slide="${idx}">`,
          '  <div class="sp15-intro-wrap">',
          `    <img class="sp15-logo-img" src="${NEW_LOGO_SRC}" alt="53데시벨" />`,
          '    <div class="sp15-brand-name">53데시벨</div>',
          '    <div class="sp15-who-wrap">',
          '      <div class="sp15-who-badge">WHO 환경소음 가이드라인</div>',
          `      <p class="sp15-who-desc">${origWhoHtml}</p>`,
          '    </div>',
          '  </div>',
          '</div>'
        ].join('');
      }
      return [
        `<div class="sp15-slide ${idx === 0 ? 'active' : ''}" data-sp15-slide="${idx}">`,
        '  <div class="sp15-frame">',
        `    <img data-sp15-img="${idx}" alt="" decoding="async" fetchpriority="high" style="object-position:${s.pos || 'top center'};" />`,
        '  </div>',
        '</div>'
      ].join('');
    }).join('');

    wrap.innerHTML = [
      '<div class="sp15-topbar">',
      '  <span class="sp15-ver">v1.0.0</span>',
      '  <button type="button" class="sp15-skip" id="sp15-btn-skip">건너뛰기</button>',
      '</div>',
      '<div class="sp15-header">',
      `  <div class="sp15-sub" id="sp15-sub">${SPLASH_SLIDES[0].sub}</div>`,
      `  <div class="sp15-title" id="sp15-title">${SPLASH_SLIDES[0].titleHtml}</div>`,
      '</div>',
      `<div class="sp15-dots">${dotsHtml}</div>`,
      `<div class="sp15-stage" id="sp15-stage">${slidesHtml}</div>`,
      '<div class="sp15-cta-bar">',
      '  <button type="button" class="sp15-btn-prev" id="sp15-btn-prev" style="display:none;">이전</button>',
      '  <button type="button" class="sp15-btn-next" id="sp15-btn-next">다음</button>',
      '</div>'
    ].join('');

    splashRoot.appendChild(wrap);

    // 이미지 프리로드 (.jpg 우선, 없으면 폴백 순서대로 자동 로드)
    SPLASH_SLIDES.forEach((s, idx) => {
      if (s.type === 'image' && Array.isArray(s.sources)) {
        const imgEl = wrap.querySelector(`[data-sp15-img="${idx}"]`);
        loadImageWithFallback(imgEl, s.sources, 0);
      }
    });

    let cur = 0;
    const total = SPLASH_SLIDES.length;
    const subEl = wrap.querySelector('#sp15-sub');
    const titleEl = wrap.querySelector('#sp15-title');
    const prevBtn = wrap.querySelector('#sp15-btn-prev');
    const nextBtn = wrap.querySelector('#sp15-btn-next');
    const skipBtn = wrap.querySelector('#sp15-btn-skip');
    const dotEls = Array.from(wrap.querySelectorAll('[data-sp15-dot]'));
    const slideEls = Array.from(wrap.querySelectorAll('[data-sp15-slide]'));

    function renderSlide(index) {
      cur = Math.max(0, Math.min(total - 1, index));
      const cfg = SPLASH_SLIDES[cur];
      subEl.textContent = cfg.sub;
      titleEl.innerHTML = cfg.titleHtml;

      slideEls.forEach((el, i) => el.classList.toggle('active', i === cur));
      dotEls.forEach((el, i) => el.classList.toggle('active', i === cur));

      prevBtn.style.display = cur === 0 ? 'none' : 'block';
      nextBtn.textContent = cur === total - 1 ? '53데시벨 시작하기' : '다음';
    }

    prevBtn.onclick = () => renderSlide(cur - 1);
    nextBtn.onclick = () => {
      if (cur < total - 1) renderSlide(cur + 1);
      else finishOriginalSplash(splashRoot);
    };
    skipBtn.onclick = () => finishOriginalSplash(splashRoot);
    dotEls.forEach((d, idx) => {
      d.onclick = () => renderSlide(idx);
    });

    // 모바일 좌우 스와이프 지원
    let touchStartX = 0;
    const stage = wrap.querySelector('#sp15-stage');
    stage.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) touchStartX = e.touches[0].clientX;
    }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (dx < -45 && cur < total - 1) renderSlide(cur + 1);
      else if (dx > 45 && cur > 0) renderSlide(cur - 1);
    }, { passive: true });

    renderSlide(0);
  }

  function patchOnboardingUI() {
    ensureSplashV15Styles();

    const splashRoot = document.getElementById('screen-splash');
    if (!splashRoot || splashRoot.hidden || !isVisibleEl(splashRoot)) return;

    showSplashPermissionModal();
    buildFiveSlideSplash(splashRoot);
  }

  /* =========================================================================
     0-2. 방식 2: 변호사 매칭 시 연락처 제3자 제공 사전 동의 (Firestore 연동)
     ========================================================================= */
  function loadLocalConsents() {
    try {
      return JSON.parse(localStorage.getItem(CONSENT_LOC_KEY) || '{}');
    } catch (e) {
      return {};
    }
  }

  function saveLocalConsent(postId, data) {
    try {
      const map = loadLocalConsents();
      if (data) map[postId] = data;
      else delete map[postId];
      localStorage.setItem(CONSENT_LOC_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function getSelectedPost() {
    const st = getAppState();
    if (!st || !Array.isArray(st.posts)) return null;
    return st.posts.find((p) => p.id === st.selectedPostId) || null;
  }

  function getCurrentUserInfo() {
    let uid = '';
    let name = '참여 주민';
    try {
      if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
        const u = firebase.auth().currentUser;
        uid = u.uid || '';
        name = u.displayName || u.email || '참여 주민';
      }
    } catch (e) {}
    if (!uid) {
      let anon = localStorage.getItem('53db_anon_uid');
      if (!anon) {
        anon = 'anon_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        try { localStorage.setItem('53db_anon_uid', anon); } catch (e) {}
      }
      uid = anon;
    }
    return { uid, name };
  }

  function ensureConsentModal() {
    let modal = document.getElementById('modal-lawyer-consent');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'modal-lawyer-consent';
    modal.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:99999', 'display:none',
      'align-items:flex-end', 'justify-content:center',
      'background:rgba(15, 23, 42, 0.55)', 'padding:16px', 'box-sizing:border-box'
    ].join(';');

    modal.innerHTML = [
      '<div style="width:100%; max-width:440px; background:#FFFFFF; border-radius:20px; padding:22px 20px 20px; box-shadow:0 12px 36px rgba(15,23,42,0.22); font-family:inherit;">',
      '  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">',
      '    <div style="font-size:17px; font-weight:800; color:#0F172A;">변호사 매칭 시 연락처 제공 동의</div>',
      '    <button type="button" id="btn-consent-close" style="border:none; background:transparent; font-size:20px; color:#64748B; cursor:pointer; padding:2px 6px;">✕</button>',
      '  </div>',
      '  <div style="font-size:13.5px; line-height:1.55; color:#475569; background:#F8FAFC; border-radius:12px; padding:12px; margin-bottom:14px;">',
      '    누적된 소음 기록이 임계치에 도달해 <b>담당 변호사가 수임을 결정</b>할 경우, 변호사가 피해 주민분께 직접 연락드릴 수 있도록 연락처를 안전하게 보관합니다.<br>',
      '    <span style="color:#1E3A8A; font-weight:600;">※ 호수는 비공개 유지 · 무료 법률 대응 매칭 외 용도 사용 금지</span>',
      '  </div>',
      '  <label style="display:block; font-size:13px; font-weight:700; color:#334155; margin-bottom:6px;">연락처 (휴대폰 번호 또는 이메일)</label>',
      '  <input id="input-consent-contact" type="text" placeholder="예: 010-1234-5678 또는 email@example.com" style="width:100%; box-sizing:border-box; padding:11px 12px; border:1.5px solid #CBD5E1; border-radius:10px; font-size:14px; color:#0F172A; outline:none; margin-bottom:12px;" />',
      '  <label style="display:flex; align-items:flex-start; gap:8px; font-size:13px; line-height:1.45; color:#334155; cursor:pointer; margin-bottom:16px;">',
      '    <input id="chk-consent-agree" type="checkbox" style="margin-top:3px; width:16px; height:16px; accent-color:#1E3A8A;" />',
      '    <span><b>[필수]</b> 임계치 도달 및 변호사 수임 시, 담당 변호사에게 위 연락처를 제3자 제공하는 데 동의합니다.</span>',
      '  </label>',
      '  <div style="display:flex; gap:8px;">',
      '    <button type="button" id="btn-consent-cancel" style="flex:1; padding:12px; border-radius:12px; border:1px solid #CBD5E1; background:#FFFFFF; color:#475569; font-size:14px; font-weight:700; cursor:pointer;">나중에</button>',
      '    <button type="button" id="btn-consent-submit" style="flex:2; padding:12px; border-radius:12px; border:none; background:#1E3A8A; color:#FFFFFF; font-size:14px; font-weight:700; cursor:pointer;">동의하고 등록</button>',
      '  </div>',
      '  <button type="button" id="btn-consent-revoke" style="display:none; width:100%; margin-top:8px; padding:8px; border:none; background:transparent; color:#DC2626; font-size:13px; font-weight:600; cursor:pointer;">연락처 제공 동의 철회하기</button>',
      '</div>'
    ].join('');

    document.body.appendChild(modal);

    const close = () => { modal.style.display = 'none'; };
    modal.querySelector('#btn-consent-close').onclick = close;
    modal.querySelector('#btn-consent-cancel').onclick = close;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });

    modal.querySelector('#btn-consent-submit').onclick = async () => {
      const post = getSelectedPost();
      if (!post) {
        safeToast('선택된 소음 게시글 정보를 찾을 수 없습니다.');
        return;
      }
      const contact = (modal.querySelector('#input-consent-contact').value || '').trim();
      const agreed = modal.querySelector('#chk-consent-agree').checked;

      if (!contact || contact.length < 6) {
        safeToast('연락받으실 휴대폰 번호 또는 이메일을 정확히 입력해 주세요.');
        return;
      }
      if (!agreed) {
        safeToast('변호사 연락처 제공 동의에 체크해 주세요.');
        return;
      }

      const user = getCurrentUserInfo();
      const payload = {
        postId: String(post.id),
        postTitle: post.title || post.category || '소음 제보',
        adminDong: post.adminDong || '',
        bldgName: post.bldgName || '',
        roadAddr: post.roadAddr || '',
        uid: user.uid,
        nickname: user.name,
        contact,
        agreed: true,
        agreedAt: new Date().toISOString(),
        policyVersion: 'v1.2.3'
      };

      saveLocalConsent(post.id, payload);

      try {
        if (typeof firebase !== 'undefined' && firebase.firestore) {
          const docId = `${post.id}_${user.uid}`.replace(/[^a-zA-Z0-9_-]/g, '_');
          await firebase.firestore().collection('lawyer_match_consents').doc(docId).set(payload, { merge: true });
        }
      } catch (err) {
        console.warn('[53dB] Firestore consent sync warning:', err);
      }

      close();
      injectConsentStatusBtn(true);
      safeToast('변호사 매칭 시 연락처 제공 동의가 등록되었습니다.');
    };

    modal.querySelector('#btn-consent-revoke').onclick = async () => {
      const post = getSelectedPost();
      if (!post) return;
      const user = getCurrentUserInfo();
      saveLocalConsent(post.id, null);

      try {
        if (typeof firebase !== 'undefined' && firebase.firestore) {
          const docId = `${post.id}_${user.uid}`.replace(/[^a-zA-Z0-9_-]/g, '_');
          await firebase.firestore().collection('lawyer_match_consents').doc(docId).delete();
        }
      } catch (err) {
        console.warn('[53dB] Firestore consent delete warning:', err);
      }

      close();
      injectConsentStatusBtn(true);
      safeToast('연락처 제공 동의가 철회되었습니다.');
    };

    return modal;
  }

  function openConsentModal() {
    const post = getSelectedPost();
    if (!post) return;
    const modal = ensureConsentModal();
    const existing = loadLocalConsents()[post.id] || null;

    modal.querySelector('#input-consent-contact').value = existing ? (existing.contact || '') : '';
    modal.querySelector('#chk-consent-agree').checked = !!existing;
    modal.querySelector('#btn-consent-revoke').style.display = existing ? 'block' : 'none';
    modal.style.display = 'flex';
  }

  function injectConsentStatusBtn(forceRefresh) {
    const post = getSelectedPost();
    if (!post) return;

    const btns = document.querySelectorAll('button');
    let legalBtn = null;
    btns.forEach((b) => {
      const t = (b.textContent || '').replace(/\s+/g, '');
      if (t.includes('법적대응') && (t.includes('찬성') || t.includes('참여') || t.includes('동의'))) {
        legalBtn = b;
      }
    });
    if (!legalBtn || !legalBtn.parentElement) return;

    if (!legalBtn.dataset.consentHooked) {
      legalBtn.dataset.consentHooked = '1';
      legalBtn.addEventListener('click', () => {
        setTimeout(() => {
          const cur = getSelectedPost();
          if (cur && !loadLocalConsents()[cur.id]) {
            openConsentModal();
          }
        }, 250);
      });
    }

    let statusBtn = document.getElementById('btn-lawyer-consent-status');
    if (statusBtn && !forceRefresh && statusBtn.dataset.postId === String(post.id)) return;

    if (!statusBtn) {
      statusBtn = document.createElement('button');
      statusBtn.id = 'btn-lawyer-consent-status';
      statusBtn.type = 'button';
      statusBtn.onclick = openConsentModal;
      legalBtn.parentElement.insertAdjacentElement('afterend', statusBtn);
    }

    const saved = loadLocalConsents()[post.id];
    statusBtn.dataset.postId = String(post.id);
    if (saved) {
      statusBtn.textContent = '✓ 변호사 매칭 시 연락처 제공 동의 완료 (수정)';
      statusBtn.style.cssText = 'display:block; width:100%; margin-top:8px; padding:10px 12px; border-radius:10px; border:1px solid #BFDBFE; background:#EFF6FF; color:#1E3A8A; font-size:13.5px; font-weight:700; text-align:center; cursor:pointer;';
    } else {
      statusBtn.textContent = '변호사 수임 시 연락받을 연락처 사전 동의하기 →';
      statusBtn.style.cssText = 'display:block; width:100%; margin-top:8px; padding:10px 12px; border-radius:10px; border:1px dashed #94A3B8; background:#F8FAFC; color:#334155; font-size:13.5px; font-weight:700; text-align:center; cursor:pointer;';
    }
  }

  /* =========================================================================
     0-3. 소음 정보 및 패턴 분석 팝업 전면 개편 (v1.2.3)
          1) WHO 기준 문구: 'WHO 환경소음 기준 (53dB·야간)' 형태로 1줄 고정
          2) 4번(24시간 소음 발생 패턴) 전면 개편:
             - '1건 = 1칸' 제거, '총 N건'은 별도 뱃지/카운터로 분리
             - '4. 24시간 소음 발생 패턴' 및 '최다 집중 시간대' 라벨/값 줄바꿈 깨짐 방지
             - 세로 높이 대폭 압축하여 '신뢰지수 카드 + 24시간 패턴'이 한 화면에 캡처되도록 구성
     ========================================================================= */
  function ensureNRIStyles() {
    if (document.getElementById('nri-v112-styles')) return;
    const style = document.createElement('style');
    style.id = 'nri-v112-styles';
    style.textContent = [
      '@keyframes nriLivePulse {',
      '  0% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.75); opacity: 1; }',
      '  70% { box-shadow: 0 0 0 6px rgba(52, 211, 153, 0); opacity: 0.85; }',
      '  100% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0); opacity: 1; }',
      '}',
      '.nri-live-dot-v11 { display:inline-block; width:8px; height:8px; border-radius:50%; background:#34D399; animation:nriLivePulse 1.8s infinite; flex-shrink:0; }',
      '.pattern-v112-box { margin-top:8px !important; padding:10px 11px !important; border-radius:14px !important; box-sizing:border-box !important; }',
      '.pattern-v112-head { display:flex !important; justify-content:space-between !important; align-items:center !important; gap:6px !important; margin-bottom:7px !important; }',
      '.pattern-v112-title { font-size:13.5px !important; font-weight:800 !important; color:#0F172A !important; white-space:nowrap !important; letter-spacing:-0.02em !important; }',
      '.pattern-v112-total-badge { display:inline-flex !important; align-items:center !important; gap:4px !important; font-size:12px !important; font-weight:800 !important; color:#1E3A8A !important; background:#EFF6FF !important; border:1px solid #BFDBFE !important; padding:2px 8px !important; border-radius:999px !important; white-space:nowrap !important; font-variant-numeric:tabular-nums !important; }',
      '.pattern-v112-peak-row { display:flex !important; justify-content:space-between !important; align-items:center !important; gap:8px !important; background:#F8FAFC !important; border:1px solid #E2E8F0 !important; border-radius:10px !important; padding:6px 9px !important; margin-bottom:7px !important; }',
      '.pattern-v112-peak-lbl { font-size:12.5px !important; font-weight:700 !important; color:#475569 !important; white-space:nowrap !important; }',
      '.pattern-v112-peak-val { font-size:12.5px !important; font-weight:800 !important; color:#DC2626 !important; white-space:nowrap !important; overflow:hidden !important; text-overflow:ellipsis !important; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function getNRIStageInfo(score) {
    if (score >= 85) {
      return { label: '임계치 도달', color: '#A855F7', bg: 'rgba(168, 85, 247, 0.22)', border: 'rgba(192, 132, 252, 0.45)' };
    }
    if (score >= 70) {
      return { label: '높음 · 검증중', color: '#60A5FA', bg: 'rgba(59, 130, 246, 0.22)', border: 'rgba(96, 165, 250, 0.45)' };
    }
    if (score >= 40) {
      return { label: '주의 단계', color: '#FBBF24', bg: 'rgba(245, 158, 11, 0.22)', border: 'rgba(251, 191, 36, 0.45)' };
    }
    return { label: '초기 기록', color: '#CBD5E1', bg: 'rgba(148, 163, 184, 0.20)', border: 'rgba(203, 213, 225, 0.35)' };
  }

  function redesignPatternSection(dialog) {
    if (!dialog) return;

    const allDivs = Array.from(dialog.querySelectorAll('div, section'));
    let patternBox = null;

    for (const box of allDivs) {
      const txt = (box.textContent || '').trim();
      if (
        txt.includes('24시간 소음 발생 패턴') &&
        !txt.includes('소음 정보 및 패턴 분석') &&
        !txt.includes('신뢰지수') &&
        box.querySelectorAll('div').length >= 2
      ) {
        patternBox = box;
        break;
      }
    }
    if (!patternBox) return;

    patternBox.classList.add('pattern-v112-box');
    setImp(patternBox, 'margin-top', '8px');
    setImp(patternBox, 'padding', '10px 11px');

    const rawAll = (patternBox.textContent || '').replace(/\s+/g, ' ').trim();
    const totalMatch = rawAll.match(/총\s*(\d+)\s*건/);
    const totalCount = totalMatch ? totalMatch[1] : '1';

    const peakMatch = rawAll.match(/최다\s*집중\s*시간대\s*(.+?)(?=\s*0\s+1\s+2|\s*텍스트\s*분석|$)/);
    const peakText = peakMatch ? peakMatch[1].trim() : '매일 반복 · 새벽 02시 (1건)';

    if (!patternBox.dataset.headerRedesignedV12) {
      patternBox.dataset.headerRedesignedV12 = '1';

      patternBox.querySelectorAll('div, span, p').forEach((el) => {
        if (el.children.length > 0) return;
        const t = (el.textContent || '').trim();
        if (t.includes('1건') && (t.includes('칸') || t.includes('총'))) {
          setImp(el, 'display', 'none');
        }
        if (t.includes('24시간 소음 발생 패턴') && el.parentElement) {
          const pRow = el.parentElement;
          if (!pRow.dataset.rowV12) {
            pRow.dataset.rowV12 = '1';
            pRow.classList.add('pattern-v112-head');
            pRow.innerHTML = [
              '<span class="pattern-v112-title">4. 24시간 소음 발생 패턴</span>',
              `<span class="pattern-v112-total-badge">누적 총 <b>${totalCount}</b>건</span>`
            ].join('');
          }
        }
        if (t === '최다 집중 시간대' && el.parentElement) {
          const cRow = el.parentElement;
          if (!cRow.dataset.peakV12) {
            cRow.dataset.peakV12 = '1';
            cRow.classList.add('pattern-v112-peak-row');
            cRow.innerHTML = [
              '<span class="pattern-v112-peak-lbl">최다 집중 시간대</span>',
              `<span class="pattern-v112-peak-val">${peakText}</span>`
            ].join('');
          }
        }
      });
    }

    patternBox.querySelectorAll('div').forEach((sub) => {
      if (sub === patternBox || sub.classList.contains('pattern-v112-head') || sub.classList.contains('pattern-v112-peak-row')) return;
      const st = window.getComputedStyle(sub);
      const h = parseFloat(st.height) || 0;
      const subTxt = (sub.textContent || '').trim();
      if (h >= 110 && h <= 240 && !subTxt.includes('24시간 소음')) {
        setImp(sub, 'height', '68px');
        setImp(sub, 'min-height', '62px');
        setImp(sub, 'margin-top', '4px');
        setImp(sub, 'margin-bottom', '4px');
      }
      if (subTxt.startsWith('텍스트 분석 감지 시간대')) {
        setImp(sub, 'margin-top', '6px');
        setImp(sub, 'padding', '6px 9px');
        setImp(sub, 'font-size', '12px');
      }
    });
  }

  function optimizeAnalysisModalFrame(foundCard) {
    let dialog = foundCard.parentElement;
    for (let i = 0; i < 6 && dialog && dialog !== document.body; i++) {
      const t = dialog.textContent || '';
      if (t.includes('소음 정보 및 패턴 분석') && t.includes('24시간 소음 발생 패턴')) {
        break;
      }
      dialog = dialog.parentElement;
    }
    if (!dialog || dialog === document.body) return;

    const overlay = dialog.parentElement;
    if (overlay && overlay !== document.body) {
      setImp(overlay, 'padding', '6px 12px');
      setImp(overlay, 'align-items', 'center');
    }

    setImp(dialog, 'width', '92%');
    setImp(dialog, 'max-width', '368px');
    setImp(dialog, 'max-height', '94vh');
    setImp(dialog, 'padding', '11px 12px 12px 12px');
    setImp(dialog, 'box-sizing', 'border-box');

    Array.from(dialog.children).forEach((child) => {
      const cTxt = child.textContent || '';
      if (cTxt.includes('1. 소음 유형') || cTxt.includes('2. 발생 위치')) {
        setImp(child, 'padding', '9px 11px');
        setImp(child, 'margin-top', '7px');
        setImp(child, 'margin-bottom', '7px');
      }
    });

    redesignPatternSection(dialog);
  }

  function patchNRICardReadability() {
    ensureNRIStyles();

    const scopes = document.querySelectorAll('[id*="modal"], [class*="modal"], [id*="analysis"], [id*="pattern"], [id*="sheet"]');
    const searchRoots = scopes.length ? scopes : [document.body];

    searchRoots.forEach((root) => {
      if (!root || root.hidden || root.id === 'screen-splash') return;
      const rootTxt = root.textContent || '';
      if (!rootTxt.includes('WHO Lden') && !rootTxt.includes('WHO 환경소음')) return;

      const candidates = root.querySelectorAll('div, p, span');
      candidates.forEach((el) => {
        if (el.querySelectorAll('div, p, section, article, ul, li').length > 0) return;
        const txt = (el.textContent || '').trim();
        if (txt.length === 0 || txt.length > 120) return;
        if (!txt.includes('WHO Lden') && !txt.includes('WHO 환경소음')) return;
        if (Array.from(el.children).some((c) => (c.textContent || '').includes('WHO'))) return;

        let cardRoot = el.parentElement;
        let foundCard = null;
        for (let i = 0; i < 8 && cardRoot && cardRoot !== document.body; i++) {
          const cTxt = cardRoot.textContent || '';
          if (
            cTxt.includes('신뢰지수') &&
            cTxt.includes('이웃 교차검증') &&
            !cTxt.includes('24시간 소음 발생 패턴') &&
            !cTxt.includes('건물 참고:')
          ) {
            foundCard = cardRoot;
            break;
          }
          cardRoot = cardRoot.parentElement;
        }
        if (!foundCard || foundCard.dataset.nriRedesignedV12) return;
        foundCard.dataset.nriRedesignedV12 = '1';

        const raw = (foundCard.textContent || '').replace(/\s+/g, ' ').trim();
        const scoreMatch = raw.match(/신뢰지수\s*(\d+)\s*(점|%)/);
        const scoreNum = scoreMatch ? Math.min(100, Math.max(0, parseInt(scoreMatch[1], 10))) : 70;
        const scoreUnit = scoreMatch ? scoreMatch[2] : '점';

        const statusMatch = raw.match(/(이웃 참여 모집 중|변호사 법률대응 진행 중|임계치 달성|임계치 근접|수임 완료|검증 진행 중)/);
        const statusText = statusMatch ? statusMatch[1] : '이웃 참여 모집 중';

        const pickVal = (re, fallback) => {
          const m = raw.match(re);
          return m ? m[1] : fallback;
        };

        const vShock = pickVal(/충격[·.\s]*진동\s*(\d+)/, '0');
        const vNight = pickVal(/심야교란\s*(\d+)/, '0');
        const vRepeat = pickVal(/반복성\s*(\d+)/, '0');
        const vNeighbor = pickVal(/이웃검증\s*(\d+)/, '0');

        const cntPart = pickVal(/참여\s*(\d+)\s*명/, '0');
        const cntEmpathy = pickVal(/공감\s*(\d+)\s*명/, '0');
        const cntComment = pickVal(/댓글\s*(\d+)\s*건/, '0');
        const pctLegal = pickVal(/법적대응\s*찬성\s*(\d+%)/, '0%');
        const dongMatch = raw.match(/위치\s*확인\s*[·•]\s*([^\s]+)/);
        const dongName = dongMatch ? dongMatch[1] : '';

        const stage = getNRIStageInfo(scoreNum);
        const markerLeft = Math.max(4, Math.min(96, scoreNum));

        setImp(foundCard, 'padding', '12px');
        setImp(foundCard, 'border-radius', '15px');
        setImp(foundCard, 'background', 'linear-gradient(180deg, #0F172A 0%, #172554 100%)');
        setImp(foundCard, 'color', '#F8FAFC');
        setImp(foundCard, 'box-sizing', 'border-box');

        foundCard.innerHTML = [
          '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px;">',
          '  <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">',
          '    <span style="font-size:14px; font-weight:800; color:#FFFFFF; letter-spacing:-0.02em;">신뢰지수 (NRI)</span>',
          `    <span style="font-size:11.5px; font-weight:700; color:#0F172A; background:#FFFFFF; padding:2px 8px; border-radius:999px;">${statusText}</span>`,
          '  </div>',
          dongName ? `  <span style="font-size:12px; font-weight:600; color:#CBD5E1; white-space:nowrap;">📍 ${dongName}</span>` : '',
          '</div>',

          '<div style="background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12); border-radius:11px; padding:9px 11px; margin-bottom:8px;">',
          '  <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:7px;">',
          '    <div style="display:flex; align-items:center; gap:7px;">',
          `      <span style="font-size:26px; font-weight:900; line-height:1; color:${stage.color}; font-variant-numeric:tabular-nums;">${scoreNum}<span style="font-size:14px; font-weight:700; margin-left:1px;">${scoreUnit}</span></span>`,
          `      <span style="font-size:12px; font-weight:700; color:${stage.color}; background:${stage.bg}; border:1px solid ${stage.border}; padding:2px 8px; border-radius:999px;">${stage.label}</span>`,
          '    </div>',
          '    <span style="font-size:11.5px; color:#94A3B8; font-weight:600;">100점 만점</span>',
          '  </div>',
          '  <div style="position:relative; height:7px; border-radius:999px; background:linear-gradient(90deg, #64748B 0%, #64748B 39%, #F59E0B 40%, #F59E0B 69%, #2563EB 70%, #2563EB 84%, #9333EA 85%, #9333EA 100%); margin-bottom:5px;">',
          `    <div style="position:absolute; top:50%; left:${markerLeft}%; transform:translate(-50%, -50%); width:13px; height:13px; border-radius:50%; background:#FFFFFF; border:3px solid ${stage.color}; box-shadow:0 0 8px rgba(255,255,255,0.85);"></div>`,
          '  </div>',
          '  <div style="display:flex; justify-content:space-between; font-size:11px; color:#94A3B8; font-weight:600; letter-spacing:-0.02em;">',
          '    <span>0 초기</span><span>40 주의</span><span style="color:#93C5FD;">70 높음</span><span style="color:#D8B4FE;">85+ 임계</span>',
          '  </div>',
          '</div>',

          '<div style="display:grid; grid-template-columns:1fr 1fr; gap:5px; margin-bottom:8px;">',
          `  <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.06); border-radius:8px; padding:6px 9px; font-size:14px;"><span style="color:#CBD5E1; font-weight:500;">충격·진동</span><span style="color:#FFFFFF; font-weight:800; font-variant-numeric:tabular-nums;">${vShock}</span></div>`,
          `  <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.06); border-radius:8px; padding:6px 9px; font-size:14px;"><span style="color:#CBD5E1; font-weight:500;">심야교란</span><span style="color:#FFFFFF; font-weight:800; font-variant-numeric:tabular-nums;">${vNight}</span></div>`,
          `  <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.06); border-radius:8px; padding:6px 9px; font-size:14px;"><span style="color:#CBD5E1; font-weight:500;">반복성</span><span style="color:#FFFFFF; font-weight:800; font-variant-numeric:tabular-nums;">${vRepeat}</span></div>`,
          `  <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.06); border-radius:8px; padding:6px 9px; font-size:14px;"><span style="color:#CBD5E1; font-weight:500;">이웃검증</span><span style="color:#FFFFFF; font-weight:800; font-variant-numeric:tabular-nums;">${vNeighbor}</span></div>`,
          '</div>',

          '<div style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.10); border-radius:10px; padding:8px 10px; margin-bottom:8px; text-align:left;">',
          '  <div style="font-size:12px; font-weight:700; color:#93C5FD; margin-bottom:4px;">공신력 산출 기준</div>',
          '  <div style="display:flex; flex-direction:column; gap:2px; font-size:13.5px; font-weight:600; color:#F1F5F9; line-height:1.35; letter-spacing:-0.02em;">',
          '    <div style="white-space:nowrap;"><span style="color:#60A5FA; margin-right:5px;">•</span>WHO 환경소음 기준 (53dB·야간)</div>',
          '    <div style="white-space:nowrap;"><span style="color:#60A5FA; margin-right:5px;">•</span>ISO 1996-1 충격음 보정 (K<sub>I</sub>)</div>',
          '    <div style="white-space:nowrap;"><span style="color:#60A5FA; margin-right:5px;">•</span>환경부 야간 소음 기준</div>',
          '  </div>',
          '</div>',

          '<div style="background:rgba(15,23,42,0.55); border:1px solid rgba(148,163,184,0.22); border-radius:10px; padding:8px 9px;">',
          '  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">',
          '    <div style="display:flex; align-items:center; gap:6px; font-size:12px; font-weight:700; color:#6EE7B7;">',
          '      <span class="nri-live-dot-v11"></span><span>실시간 이웃 집계</span>',
          '    </div>',
          '    <span style="font-size:11px; color:#94A3B8; font-weight:600;">참여 시 즉시 반영</span>',
          '  </div>',
          '  <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:5px; text-align:center;">',
          `    <div style="background:rgba(255,255,255,0.07); border-radius:7px; padding:5px 2px;"><div style="font-size:11.5px; color:#CBD5E1; margin-bottom:1px;">참여</div><div style="font-size:14.5px; font-weight:900; color:#FFFFFF; font-variant-numeric:tabular-nums;">${cntPart}<span style="font-size:11px; font-weight:600; color:#94A3B8;">명</span></div></div>`,
          `    <div style="background:rgba(255,255,255,0.07); border-radius:7px; padding:5px 2px;"><div style="font-size:11.5px; color:#CBD5E1; margin-bottom:1px;">공감</div><div style="font-size:14.5px; font-weight:900; color:#FFFFFF; font-variant-numeric:tabular-nums;">${cntEmpathy}<span style="font-size:11px; font-weight:600; color:#94A3B8;">명</span></div></div>`,
          `    <div style="background:rgba(255,255,255,0.07); border-radius:7px; padding:5px 2px;"><div style="font-size:11.5px; color:#CBD5E1; margin-bottom:1px;">댓글</div><div style="font-size:14.5px; font-weight:900; color:#FFFFFF; font-variant-numeric:tabular-nums;">${cntComment}<span style="font-size:11px; font-weight:600; color:#94A3B8;">건</span></div></div>`,
          `    <div style="background:rgba(255,255,255,0.07); border-radius:7px; padding:5px 2px;"><div style="font-size:11.5px; color:#CBD5E1; margin-bottom:1px;">법적찬성</div><div style="font-size:14.5px; font-weight:900; color:#93C5FD; font-variant-numeric:tabular-nums;">${pctLegal}</div></div>`,
          '  </div>',
          '</div>'
        ].join('');

        optimizeAnalysisModalFrame(foundCard);
      });
    });
  }

  /* =========================================================================
     0-4. 댓글·답글 입력창 전면 개편 (v1.2.3)
          - 좁은 1줄 입력창 → 전체 폭(100%) 멀티라인 자동확장 textarea(15px · 3줄 기본)로 교체
          - 하단 액션 줄에 [반대의견] (좌) + [등록] (우) 분리 배치하여 가독성·오타 수정 편의성 확보
          - 기존 input 요소의 value/placeholder/focus와 100% 양방향 연동 (기존 등록/답글 로직 무손상)
     ========================================================================= */
  function ensureCommentUXStyles() {
    if (document.getElementById('comment-ux-v113-styles')) return;
    const style = document.createElement('style');
    style.id = 'comment-ux-v113-styles';
    style.textContent = [
      '.comment-textarea-v13 {',
      '  width: 100% !important;',
      '  box-sizing: border-box !important;',
      '  min-height: 76px !important;',
      '  max-height: 150px !important;',
      '  padding: 10px 12px !important;',
      '  border-radius: 12px !important;',
      '  border: 1.5px solid #CBD5E1 !important;',
      '  background: #FFFFFF !important;',
      '  color: #0F172A !important;',
      '  font-size: 15px !important;',
      '  line-height: 1.5 !important;',
      '  font-family: inherit !important;',
      '  resize: none !important;',
      '  outline: none !important;',
      '  overflow-y: auto !important;',
      '  display: block !important;',
      '  -webkit-appearance: none !important;',
      '}',
      '.comment-textarea-v13:focus {',
      '  border-color: #1E3A8A !important;',
      '  box-shadow: 0 0 0 2px rgba(30, 58, 138, 0.14) !important;',
      '}',
      '.comment-textarea-v13::placeholder {',
      '  color: #94A3B8 !important;',
      '  font-size: 14px !important;',
      '}',
      '.comment-action-row-v13 {',
      '  display: flex !important;',
      '  justify-content: space-between !important;',
      '  align-items: center !important;',
      '  gap: 8px !important;',
      '  width: 100% !important;',
      '  box-sizing: border-box !important;',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function patchCommentInputUX() {
    ensureCommentUXStyles();

    const inputs = document.querySelectorAll('input');
    inputs.forEach((inp) => {
      if (inp.type === 'hidden' || inp.type === 'checkbox' || inp.type === 'radio' || inp.type === 'file') return;

      // 이미 업그레이드된 입력창이면 placeholder만 최신 동기화
      if (inp.dataset.commentUpgradedV13 === '1') {
        const linkedTa = inp._linkedTextareaV13;
        if (linkedTa) {
          const curPh = inp.getAttribute('placeholder') || '이 소음에 대한 내 의견 남기기';
          if (linkedTa.placeholder !== curPh) linkedTa.placeholder = curPh;
        }
        return;
      }

      const ph = inp.getAttribute('placeholder') || '';
      const row = inp.parentElement;
      if (!row) return;

      const btnsInRow = Array.from(row.querySelectorAll('button'));
      const submitBtn = btnsInRow.find((b) => (b.textContent || '').trim() === '등록');
      const opposeBtn = btnsInRow.find((b) => (b.textContent || '').replace(/\s+/g, '').includes('반대의견'));

      const isCommentInput =
        (submitBtn && opposeBtn) ||
        (submitBtn && (ph.includes('의견') || ph.includes('답글') || ph.includes('댓글')));

      if (!isCommentInput) return;

      inp.dataset.commentUpgradedV13 = '1';

      // 1) 넓은 멀티라인 textarea 생성 (기본 3줄, 15px)
      const ta = document.createElement('textarea');
      ta.className = 'comment-textarea-v13';
      ta.rows = 3;
      ta.placeholder = ph || '이 소음에 대한 내 의견 남기기';
      ta.value = inp.value || '';
      inp._linkedTextareaV13 = ta;

      const autoResize = () => {
        ta.style.height = 'auto';
        const nextH = Math.min(150, Math.max(76, ta.scrollHeight));
        ta.style.height = nextH + 'px';
      };

      // 2) 기존 input과 양방향 value/focus/placeholder 연동 (기존 등록/답글 로직 100% 보존)
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      const setNativeVal = (v) => {
        if (desc && desc.set) desc.set.call(inp, v);
      };

      try {
        Object.defineProperty(inp, 'value', {
          configurable: true,
          get() {
            return ta.value;
          },
          set(v) {
            const str = v == null ? '' : String(v);
            setNativeVal(str);
            if (ta.value !== str) {
              ta.value = str;
              autoResize();
            }
          }
        });
      } catch (e) {}

      inp.focus = function () {
        ta.focus();
        setTimeout(() => {
          try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {}
        }, 0);
      };

      ta.addEventListener('input', () => {
        setNativeVal(ta.value);
        autoResize();
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      });

      const phObs = new MutationObserver(() => {
        const nextPh = inp.getAttribute('placeholder') || '이 소음에 대한 내 의견 남기기';
        if (ta.placeholder !== nextPh) ta.placeholder = nextPh;
      });
      phObs.observe(inp, { attributes: true, attributeFilter: ['placeholder'] });

      // 3) 기존 1줄 input 숨기고, 2단 구조(위: 전체폭 textarea / 아래: 반대의견 · 등록)로 재배치
      setImp(inp, 'display', 'none');

      setImp(row, 'display', 'flex');
      setImp(row, 'flex-direction', 'column');
      setImp(row, 'align-items', 'stretch');
      setImp(row, 'gap', '8px');
      setImp(row, 'height', 'auto');
      setImp(row, 'max-height', 'none');
      setImp(row, 'padding', '10px 12px');
      setImp(row, 'box-sizing', 'border-box');

      if (row.parentElement && row.parentElement !== document.body) {
        setImp(row.parentElement, 'height', 'auto');
        setImp(row.parentElement, 'max-height', 'none');
      }

      const actionRow = document.createElement('div');
      actionRow.className = 'comment-action-row-v13';

      const leftGroup = document.createElement('div');
      leftGroup.style.cssText = 'display:flex; align-items:center; gap:8px;';

      if (opposeBtn) {
        setImp(opposeBtn, 'padding', '8px 12px');
        setImp(opposeBtn, 'font-size', '13.5px');
        setImp(opposeBtn, 'min-height', '36px');
        setImp(opposeBtn, 'white-space', 'nowrap');
        leftGroup.appendChild(opposeBtn);
      }

      actionRow.appendChild(leftGroup);

      if (submitBtn) {
        setImp(submitBtn, 'padding', '8px 20px');
        setImp(submitBtn, 'font-size', '14px');
        setImp(submitBtn, 'font-weight', '700');
        setImp(submitBtn, 'min-height', '36px');
        setImp(submitBtn, 'white-space', 'nowrap');
        actionRow.appendChild(submitBtn);
      }

      row.insertBefore(ta, row.firstChild);
      row.appendChild(actionRow);

      // 등록 버튼 클릭 직후 안전하게 입력창 초기화 보조 확인
      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          setTimeout(() => {
            if ((desc && desc.get ? desc.get.call(inp) : '') === '' && ta.value !== '') {
              ta.value = '';
              autoResize();
            }
          }, 120);
        });
      }

      autoResize();
    });
  }

  /* =========================================================================
     0-5. 변호사 탭 타이틀('소음 해결 변호사') + 변호사 전용 맵 하단 카드 전면 개편 (v1.2.3)
          - 변호사 전용 맵 1화면(100dvh) 고정 (세로 스크롤 0)
          - 하단 소음카드 좌우 가로 스와이프 + 핵심 정보만 큰 글씨로 간략화
          - 카드 1회 터치 시 '변호사 사건 상세 분석' 별도 모달 오픈 (기존 현장보기·수임 버튼 100% 연동)
     ========================================================================= */
  function ensureLawyerMapV121Styles() {
    if (document.getElementById('lawyer-map-v121-styles')) return;
    const style = document.createElement('style');
    style.id = 'lawyer-map-v121-styles';
    style.textContent = [
      '.lm121-screen-fixed:not([hidden]):not(.hidden) {',
      '  height: 100dvh !important;',
      '  max-height: 100dvh !important;',
      '  overflow: hidden !important;',
      '  flex-direction: column !important;',
      '  box-sizing: border-box !important;',
      '}',
      '.lm121-screen-fixed.lm121-flex-active.active:not([hidden]):not(.hidden) {',
      '  display: flex !important;',
      '}',
      '.lm121-screen-fixed.lm121-flex-attr:not([hidden]):not(.hidden) {',
      '  display: flex !important;',
      '}',
      '.lm121-screen-fixed[hidden], .lm121-screen-fixed.hidden {',
      '  display: none !important;',
      '}',
      '.lm121-map-flex {',
      '  flex: 1 1 auto !important;',
      '  min-height: 220px !important;',
      '  height: auto !important;',
      '  max-height: none !important;',
      '  position: relative !important;',
      '}',
      '.lm121-bottom-panel {',
      '  flex: 0 0 auto !important;',
      '  height: auto !important;',
      '  max-height: none !important;',
      '  overflow: visible !important;',
      '  padding-top: 8px !important;',
      '  padding-bottom: max(12px, env(safe-area-inset-bottom)) !important;',
      '  background: #FFFFFF !important;',
      '  box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.06) !important;',
      '  z-index: 10 !important;',
      '}',
      '.lm121-track {',
      '  display: flex !important;',
      '  flex-direction: row !important;',
      '  flex-wrap: nowrap !important;',
      '  width: 100% !important;',
      '  overflow-x: hidden !important;',
      '  overflow-y: hidden !important;',
      '  gap: 10px !important;',
      '  padding: 4px 14px 6px 14px !important;',
      '  margin: 0 !important;',
      '  box-sizing: border-box !important;',
      '  scrollbar-width: none !important;',
      '}',
      '.lm121-track.lm121-multi {',
      '  overflow-x: auto !important;',
      '  scroll-snap-type: x mandatory !important;',
      '  -webkit-overflow-scrolling: touch !important;',
      '}',
      '.lm121-track::-webkit-scrollbar { display: none !important; }',
      '.lm121-card-shell {',
      '  display: block !important;',
      '  flex: 0 0 100% !important;',
      '  width: 100% !important;',
      '  min-width: 100% !important;',
      '  max-width: 100% !important;',
      '  scroll-snap-align: center !important;',
      '  box-sizing: border-box !important;',
      '  padding: 0 !important;',
      '  margin: 0 !important;',
      '  border: none !important;',
      '  background: transparent !important;',
      '  box-shadow: none !important;',
      '  overflow: visible !important;',
      '}',
      '.lm121-track.lm121-multi .lm121-card-shell {',
      '  flex: 0 0 90% !important;',
      '  width: 90% !important;',
      '  min-width: 90% !important;',
      '  max-width: 90% !important;',
      '}',
      '.lm121-compact {',
      '  width: 100%;',
      '  background: #FFFFFF;',
      '  border: 1.5px solid #DDD6FE;',
      '  border-radius: 18px;',
      '  padding: 14px 15px 13px 15px;',
      '  box-shadow: 0 6px 18px rgba(76, 29, 149, 0.08);',
      '  cursor: pointer;',
      '  box-sizing: border-box;',
      '  transition: transform 0.14s ease, box-shadow 0.14s ease;',
      '  user-select: none;',
      '  -webkit-tap-highlight-color: transparent;',
      '}',
      '.lm121-compact:active { transform: scale(0.985); }',
      '.lm121-row1 {',
      '  display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px;',
      '}',
      '.lm121-badge-wrap { display: flex; align-items: center; gap: 6px; min-width: 0; }',
      '.lm121-badge {',
      '  display: inline-flex; align-items: center; font-size: 12.5px; font-weight: 800;',
      '  padding: 3px 9px; border-radius: 999px; white-space: nowrap; letter-spacing: -0.02em;',
      '}',
      '.lm121-badge.avail { background: #F3E8FF; color: #6D28D9; }',
      '.lm121-badge.prog { background: #FEE2E2; color: #DC2626; }',
      '.lm121-badge.done { background: #DBEAFE; color: #1D4ED8; }',
      '.lm121-dong {',
      '  font-size: 13.5px; font-weight: 700; color: #475569; white-space: nowrap;',
      '  overflow: hidden; text-overflow: ellipsis;',
      '}',
      '.lm121-more-hint {',
      '  font-size: 13px; font-weight: 800; color: #6D28D9; white-space: nowrap; flex-shrink: 0;',
      '}',
      '.lm121-main {',
      '  display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 4px;',
      '}',
      '.lm121-title {',
      '  font-size: 20px; font-weight: 900; color: #0F172A; letter-spacing: -0.03em;',
      '  line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;',
      '}',
      '.lm121-loc {',
      '  font-size: 14px; font-weight: 600; color: #475569; margin-bottom: 11px;',
      '  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; letter-spacing: -0.02em;',
      '}',
      '.lm121-metrics {',
      '  display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px;',
      '}',
      '.lm121-metric-box {',
      '  background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px;',
      '  padding: 8px 6px; text-align: center; box-sizing: border-box;',
      '}',
      '.lm121-metric-lbl {',
      '  font-size: 12px; font-weight: 600; color: #64748B; margin-bottom: 2px; white-space: nowrap;',
      '}',
      '.lm121-metric-val {',
      '  font-size: 16.5px; font-weight: 900; color: #0F172A; font-variant-numeric: tabular-nums;',
      '  white-space: nowrap; letter-spacing: -0.02em;',
      '}',
      '.lm121-metric-val.purple { color: #6D28D9; }',
      '.lm121-metric-val.navy { color: #1E3A8A; }',
      '.lm121-modal-overlay {',
      '  position: fixed; inset: 0; z-index: 99998; background: rgba(15, 23, 42, 0.58);',
      '  display: flex; align-items: center; justify-content: center; padding: 14px; box-sizing: border-box;',
      '}',
      '.lm121-modal-sheet {',
      '  width: 100%; max-width: 392px; max-height: 90dvh; overflow-y: auto;',
      '  background: #FFFFFF; border-radius: 22px; box-shadow: 0 22px 54px rgba(15, 23, 42, 0.30);',
      '  font-family: inherit; box-sizing: border-box; overflow-x: hidden;',
      '}',
      '.lm121-modal-hero {',
      '  background: linear-gradient(135deg, #1E1B4B 0%, #4C1D95 100%);',
      '  color: #FFFFFF; padding: 18px 18px 16px 18px; position: relative;',
      '}',
      '.lm121-modal-close {',
      '  position: absolute; top: 14px; right: 14px; width: 32px; height: 32px;',
      '  border-radius: 999px; border: none; background: rgba(255, 255, 255, 0.16);',
      '  color: #FFFFFF; font-size: 17px; font-weight: 700; cursor: pointer;',
      '  display: flex; align-items: center; justify-content: center;',
      '}',
      '.lm121-modal-body { padding: 16px 18px 18px 18px; }',
      '.lm121-info-card {',
      '  background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px;',
      '  padding: 12px 14px; margin-bottom: 10px;',
      '}',
      '.lm121-info-lbl {',
      '  font-size: 12.5px; font-weight: 800; color: #6D28D9; margin-bottom: 4px;',
      '}',
      '.lm121-info-txt {',
      '  font-size: 14.5px; font-weight: 600; color: #1E293B; line-height: 1.5; word-break: keep-all;',
      '}',
      '.lm121-modal-actions {',
      '  display: flex; gap: 8px; margin-top: 14px;',
      '}',
      '.lm121-btn-spot {',
      '  flex: 1; height: 48px; border-radius: 13px; border: 1.5px solid #CBD5E1;',
      '  background: #FFFFFF; color: #1E293B; font-size: 15px; font-weight: 800; cursor: pointer;',
      '}',
      '.lm121-btn-accept {',
      '  flex: 1.7; height: 48px; border-radius: 13px; border: none;',
      '  background: #6D28D9; color: #FFFFFF; font-size: 15.5px; font-weight: 800; cursor: pointer;',
      '  box-shadow: 0 6px 16px rgba(109, 40, 217, 0.28);',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function escapeHtmlV121(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseLawyerCardData(cardEl) {
    const rawLines = (cardEl.innerText || cardEl.textContent || '')
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const fullText = rawLines.join(' ');

    // 상태 뱃지 추출
    let fullBadge = '★ 임계치 달성 (수임 가능)';
    let shortBadge = '★ 수임 가능';
    let badgeType = 'avail';
    const badgeLine = rawLines.find((l) => l.includes('임계치') || l.includes('수임') || l.includes('충족 진행'));
    if (badgeLine) {
      fullBadge = badgeLine.replace(/현장\s*보기/g, '').trim();
    }
    if (fullBadge.includes('수임 완료')) {
      shortBadge = '● 수임 완료';
      badgeType = 'done';
    } else if (fullBadge.includes('진행 중') || fullBadge.includes('검토')) {
      shortBadge = '● 충족 진행 중';
      badgeType = 'prog';
    } else {
      shortBadge = '★ 수임 가능';
      badgeType = 'avail';
    }

    // 동네명 추출 (예: 만수2동, 구월동, 송도동 등)
    let dong = '';
    const dongMatch = fullText.match(/([가-힣0-9]+(?:동|읍|면|가))\b/);
    if (dongMatch) dong = dongMatch[1];

    // 소음 제목 · dB 추출 (예: 쿠웅 · 102dB)
    let title = '';
    const titleLine = rawLines.find((l) => /\d+\s*dB/i.test(l) && !l.includes('신뢰지수') && l.length <= 40);
    if (titleLine) {
      title = titleLine;
    } else {
      title = rawLines.find((l) => l.includes('·') && !l.includes('임계치') && !l.includes('발생 패턴') && !l.includes('건물 정보') && l.length <= 36) || '소음 피해 사건';
    }

    // 위치/건물명 추출 (예: 엑설런트 (3층 · 호수 비공개))
    let location = '';
    const locLine = rawLines.find((l) => l.includes('호수 비공개') || (l.includes('층') && !l.includes('건물 정보') && !l.includes('준공')));
    if (locLine) {
      location = locLine;
    }

    // 핵심 지표 3종 추출
    const nriMatch = fullText.match(/신뢰지수\s*([0-9]+\s*(?:점|%))/);
    const partMatch = fullText.match(/참여\s*\/?\s*임계치?\s*([0-9]+\s*\/\s*[0-9]+\s*세대?)/);
    const legalMatch = fullText.match(/법적\s*대응\s*찬성\s*([0-9]+%(?:\s*\([0-9]+명\))?)/);

    const nriVal = nriMatch ? nriMatch[1].replace(/\s+/g, '') : '-';
    const partVal = partMatch ? partMatch[1].replace(/\s+/g, '') : '-';
    const legalFull = legalMatch ? legalMatch[1].trim() : '-';
    const legalShort = legalFull.replace(/\s*\([^)]*\)/, '').trim();

    // 상세 정보 (발생 패턴, 건물 정보, 증언 인용구)
    let pattern = '';
    const patLine = rawLines.find((l) => l.startsWith('발생 패턴'));
    if (patLine) pattern = patLine.replace(/^발생\s*패턴\s*[:：]?\s*/, '').trim();

    let bldgInfo = '';
    const bldgIdx = rawLines.findIndex((l) => l.startsWith('건물 정보'));
    if (bldgIdx !== -1) {
      bldgInfo = rawLines[bldgIdx].replace(/^건물\s*정보\s*[:：]?\s*/, '').trim();
      if (rawLines[bldgIdx + 1] && !rawLines[bldgIdx + 1].startsWith('"') && !rawLines[bldgIdx + 1].includes('수임') && rawLines[bldgIdx + 1].length < 25) {
        bldgInfo += ' ' + rawLines[bldgIdx + 1];
      }
    }

    let quote = '';
    const quoteLines = rawLines.filter((l) => l.startsWith('"') || l.startsWith('“') || (bldgIdx !== -1 && rawLines.indexOf(l) > bldgIdx && l.length >= 16 && !l.includes('수임') && !l.includes('현장 보기')));
    if (quoteLines.length > 0) {
      quote = quoteLines.join(' ').trim();
    }

    // 원본 버튼 참조 보관
    const origBtns = Array.from(cardEl.querySelectorAll('button')).filter((b) => !b.closest('.lm121-compact'));
    const viewSpotBtn = origBtns.find((b) => (b.textContent || '').includes('현장'));
    const acceptBtn = origBtns.find((b) => {
      const t = (b.textContent || '').trim();
      return b !== viewSpotBtn && (t.includes('수임') || t.includes('검토') || t.includes('선점') || t.includes('대응') || t.length >= 3);
    });

    return {
      fullBadge, shortBadge, badgeType, dong, title, location,
      nriVal, partVal, legalFull, legalShort,
      pattern, bldgInfo, quote,
      viewSpotBtn, acceptBtn
    };
  }

  function openLawyerCaseModalV121(data) {
    const existing = document.getElementById('modal-lawyer-case-v121');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'modal-lawyer-case-v121';
    overlay.className = 'lm121-modal-overlay';

    const acceptLabel = data.acceptBtn ? (data.acceptBtn.textContent || '').trim() : '사건 수임 검토';
    const acceptDisabled = data.acceptBtn ? !!data.acceptBtn.disabled : false;

    overlay.innerHTML = [
      '<div class="lm121-modal-sheet">',
      '  <div class="lm121-modal-hero">',
      '    <button type="button" class="lm121-modal-close" id="lm121-close-btn" aria-label="닫기">✕</button>',
      `    <div style="display:inline-block; font-size:12px; font-weight:800; background:rgba(255,255,255,0.18); color:#F5F3FF; padding:4px 10px; border-radius:999px; margin-bottom:10px;">${escapeHtmlV121(data.fullBadge)}</div>`,
      `    <div style="font-size:22px; font-weight:900; letter-spacing:-0.03em; line-height:1.25; margin-bottom:4px;">${escapeHtmlV121(data.title)}</div>`,
      `    <div style="font-size:14px; font-weight:600; color:#DDD6FE;">${data.dong ? escapeHtmlV121(data.dong) + ' · ' : ''}${escapeHtmlV121(data.location || '위치 상세 확인')}</div>`,
      '  </div>',
      '  <div class="lm121-modal-body">',
      '    <div class="lm121-metrics" style="margin-bottom:14px;">',
      `      <div class="lm121-metric-box"><div class="lm121-metric-lbl">신뢰지수</div><div class="lm121-metric-val purple">${escapeHtmlV121(data.nriVal)}</div></div>`,
      `      <div class="lm121-metric-box"><div class="lm121-metric-lbl">참여 / 임계치</div><div class="lm121-metric-val">${escapeHtmlV121(data.partVal)}</div></div>`,
      `      <div class="lm121-metric-box"><div class="lm121-metric-lbl">법적대응 찬성</div><div class="lm121-metric-val navy" style="font-size:15px;">${escapeHtmlV121(data.legalFull)}</div></div>`,
      '    </div>',
      data.pattern ? [
        '    <div class="lm121-info-card">',
        '      <div class="lm121-info-lbl">🕒 발생 패턴 분석</div>',
        `      <div class="lm121-info-txt">${escapeHtmlV121(data.pattern)}</div>`,
        '    </div>'
      ].join('') : '',
      data.bldgInfo ? [
        '    <div class="lm121-info-card">',
        '      <div class="lm121-info-lbl">🏢 건물 정보 (공공데이터)</div>',
        `      <div class="lm121-info-txt">${escapeHtmlV121(data.bldgInfo)}</div>`,
        '    </div>'
      ].join('') : '',
      data.quote ? [
        '    <div class="lm121-info-card" style="background:#FAF5FF; border-color:#E9D5FF;">',
        '      <div class="lm121-info-lbl">💬 피해 주민 증언 요약</div>',
        `      <div class="lm121-info-txt" style="font-weight:500;">${escapeHtmlV121(data.quote)}</div>`,
        '    </div>'
      ].join('') : '',
      '    <div class="lm121-modal-actions">',
      data.viewSpotBtn ? '      <button type="button" class="lm121-btn-spot" id="lm121-act-spot">현장 보기</button>' : '',
      data.acceptBtn ? `      <button type="button" class="lm121-btn-accept" id="lm121-act-accept" ${acceptDisabled ? 'disabled style="opacity:0.55;"' : ''}>${escapeHtmlV121(acceptLabel)}</button>` : '',
      (!data.viewSpotBtn && !data.acceptBtn) ? '      <button type="button" class="lm121-btn-accept" id="lm121-act-close-only">확인</button>' : '',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector('#lm121-close-btn').onclick = close;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });

    const spotBtn = overlay.querySelector('#lm121-act-spot');
    if (spotBtn && data.viewSpotBtn) {
      spotBtn.onclick = () => {
        close();
        data.viewSpotBtn.click();
      };
    }

    const accBtn = overlay.querySelector('#lm121-act-accept');
    if (accBtn && data.acceptBtn) {
      accBtn.onclick = () => {
        close();
        data.acceptBtn.click();
      };
    }

    const closeOnly = overlay.querySelector('#lm121-act-close-only');
    if (closeOnly) closeOnly.onclick = close;
  }

  function patchLawyerTabTitle() {
    // 1) '소음 변호사' 타이틀 → '소음 해결 변호사'
    const headings = document.querySelectorAll('h1, h2, h3, div, span');
    headings.forEach((el) => {
      if (el.children.length > 0) return;
      if ((el.textContent || '').trim() === '소음 변호사') {
        el.textContent = '소음 해결 변호사';
      }
    });
  }

  function patchLawyerMapUX() {
    ensureLawyerMapV121Styles();
    patchLawyerTabTitle();

    // 현재 화면에 '변호사 전용 맵'이 열려 있는지 탐색
    const titleEl = Array.from(document.querySelectorAll('h1, h2, h3, div, span')).find((el) => {
      if (el.children.length > 0) return false;
      if ((el.textContent || '').trim() !== '변호사 전용 맵') return false;
      if (el.closest('button')) return false;
      return isVisibleEl(el);
    });
    if (!titleEl) return;

    // 변호사 전용 맵 최상위 스크린 컨테이너 찾기
    let screenRoot = titleEl.parentElement;
    for (let i = 0; i < 8 && screenRoot && screenRoot !== document.body; i++) {
      const t = screenRoot.textContent || '';
      if (t.includes('변호사 전용 맵') && (t.includes('청사 중심') || t.includes('구청 중심') || t.includes('전체 핀')) && (t.includes('임계치') || t.includes('화면 내'))) {
        if (screenRoot.parentElement === document.body || screenRoot.id || (typeof screenRoot.className === 'string' && screenRoot.className.includes('screen'))) {
          break;
        }
      }
      screenRoot = screenRoot.parentElement;
    }
    if (!screenRoot || screenRoot === document.body || !isVisibleEl(screenRoot)) return;

    // 1) 1화면 고정 (세로 스크롤 제거 - 숨김 상태 덮어쓰기 원천 차단)
    if (!screenRoot.classList.contains('lm121-screen-fixed')) {
      screenRoot.classList.add('lm121-screen-fixed');
      const curDisp = window.getComputedStyle(screenRoot).display;
      if (screenRoot.classList.contains('active')) {
        screenRoot.classList.add('lm121-flex-active');
      } else if (curDisp !== 'flex') {
        screenRoot.style.display = 'flex';
      }
      // 뒤로가기('<') 버튼 클릭 시 패치 클래스 즉시 정리
      const backBtn = screenRoot.querySelector('button');
      if (backBtn && !backBtn.dataset.lm122BackBound) {
        backBtn.dataset.lm122BackBound = '1';
        backBtn.addEventListener('click', () => {
          screenRoot.classList.remove('lm121-screen-fixed', 'lm121-flex-active', 'lm121-flex-attr');
          if (screenRoot.style.display === 'flex') screenRoot.style.display = '';
        }, true);
      }
    }

    // 2) 지도 영역을 남는 공간 전체(flex: 1)로 확장
    const mapCand = Array.from(screenRoot.querySelectorAll('div')).find((d) => {
      const id = (d.id || '').toLowerCase();
      const cls = typeof d.className === 'string' ? d.className.toLowerCase() : '';
      return (id.includes('map') || cls.includes('map')) && d.offsetHeight >= 150 && !d.textContent.includes('화면 내');
    });
    if (mapCand) {
      let mapWrap = mapCand;
      while (mapWrap.parentElement && mapWrap.parentElement !== screenRoot) {
        const pTxt = mapWrap.parentElement.textContent || '';
        if (pTxt.includes('변호사 전용 맵') || pTxt.includes('화면 내')) break;
        mapWrap = mapWrap.parentElement;
      }
      if (!mapWrap.classList.contains('lm121-map-flex')) {
        mapWrap.classList.add('lm121-map-flex');
        setTimeout(() => {
          try { window.dispatchEvent(new Event('resize')); } catch (e) {}
        }, 80);
      }
      if (mapCand !== mapWrap) {
        setImp(mapCand, 'height', '100%');
        setImp(mapCand, 'min-height', '220px');
      }
    }

    // 3) 하단 소음카드 목록 찾기: 내부 3칸 지표 그리드가 아닌 '실제 바깥 카드 컨테이너'까지 정확히 탐색
    const allDivs = Array.from(screenRoot.querySelectorAll('div'));
    const metricGrids = allDivs.filter((d) => {
      if (d.closest('.lm121-compact') || d.closest('#modal-lawyer-case-v121')) return false;
      const t = d.textContent || '';
      if (!t.includes('신뢰지수') || !t.includes('법적대응 찬성')) return false;
      if (t.includes('화면 내') || t.includes('변호사 전용 맵')) return false;
      const hasInner = Array.from(d.querySelectorAll('div')).some((child) => {
        if (child.closest('.lm121-compact')) return false;
        const ct = child.textContent || '';
        return ct.includes('신뢰지수') && ct.includes('법적대응 찬성');
      });
      return !hasInner;
    });

    const cardSet = new Set();
    metricGrids.forEach((grid) => {
      let cur = grid;
      let candidate = grid;
      for (let i = 0; i < 6 && cur && cur !== screenRoot && cur !== document.body; i++) {
        const ct = cur.textContent || '';
        if (ct.includes('화면 내') || ct.includes('변호사 전용 맵')) break;
        const hasBtn = cur.querySelector('button') !== null;
        const hasDetail = ct.includes('발생 패턴') || ct.includes('건물 정보') || ct.includes('호수 비공개') || /\d+\s*dB/i.test(ct);
        if (hasBtn || hasDetail) {
          candidate = cur;
          // 버튼과 상세정보를 모두 포함한 가장 작은 개별 카드에서 멈춤
          if (hasBtn && hasDetail) break;
        }
        cur = cur.parentElement;
      }
      if (candidate && candidate !== screenRoot && !candidate.textContent.includes('화면 내')) {
        cardSet.add(candidate);
      }
    });
    const rawCards = Array.from(cardSet);

    if (rawCards.length === 0) return;

    const track = rawCards[0].parentElement;
    if (!track) return;

    // 하단 패널(헤더 + 트랙) 고정
    let bottomPanel = track.parentElement;
    if (bottomPanel && bottomPanel !== screenRoot) {
      bottomPanel.classList.add('lm121-bottom-panel');
    }

    // 트랙 가로 스와이프 적용
    track.classList.add('lm121-track');
    track.classList.toggle('lm121-multi', rawCards.length > 1);

    // 4) 각 카드를 간략화 + 큰 글씨 + 클릭 시 상세 모달로 변환
    rawCards.forEach((cardEl) => {
      if (cardEl.dataset.lm121Upgraded === '1') return;
      cardEl.dataset.lm121Upgraded = '1';

      const data = parseLawyerCardData(cardEl);

      // 원본 내용 숨김 (원본 버튼 이벤트는 100% 유지)
      Array.from(cardEl.children).forEach((ch) => {
        if (!ch.classList.contains('lm121-compact')) {
          setImp(ch, 'display', 'none');
        }
      });

      cardEl.classList.add('lm121-card-shell');

      const compact = document.createElement('div');
      compact.className = 'lm121-compact';
      compact.innerHTML = [
        '<div class="lm121-row1">',
        '  <div class="lm121-badge-wrap">',
        `    <span class="lm121-badge ${data.badgeType}">${escapeHtmlV121(data.shortBadge)}</span>`,
        data.dong ? `    <span class="lm121-dong">${escapeHtmlV121(data.dong)}</span>` : '',
        '  </div>',
        '  <span class="lm121-more-hint">상세 분석 ›</span>',
        '</div>',
        '<div class="lm121-main">',
        `  <div class="lm121-title">${escapeHtmlV121(data.title)}</div>`,
        '</div>',
        `<div class="lm121-loc">${escapeHtmlV121(data.location || '위치 정보 확인')}</div>`,
        '<div class="lm121-metrics">',
        `  <div class="lm121-metric-box"><div class="lm121-metric-lbl">신뢰지수</div><div class="lm121-metric-val purple">${escapeHtmlV121(data.nriVal)}</div></div>`,
        `  <div class="lm121-metric-box"><div class="lm121-metric-lbl">참여/임계</div><div class="lm121-metric-val">${escapeHtmlV121(data.partVal)}</div></div>`,
        `  <div class="lm121-metric-box"><div class="lm121-metric-lbl">법적찬성</div><div class="lm121-metric-val navy">${escapeHtmlV121(data.legalShort)}</div></div>`,
        '</div>'
      ].join('');

      compact.addEventListener('click', (e) => {
        e.stopPropagation();
        openLawyerCaseModalV121(data);
      });

      cardEl.appendChild(compact);
    });

    // 5) 가로 스와이프 시 상단 '1/N' 카운터 자동 동기화
    if (!track.dataset.lm121ScrollBound && rawCards.length > 1) {
      track.dataset.lm121ScrollBound = '1';
      track.addEventListener('scroll', () => {
        const cardW = rawCards[0].offsetWidth + 10;
        if (cardW <= 0) return;
        const idx = Math.min(rawCards.length - 1, Math.max(0, Math.round(track.scrollLeft / cardW)));
        if (bottomPanel) {
          const cntBadge = Array.from(bottomPanel.querySelectorAll('span, div')).find((el) => {
            if (el.children.length > 0) return false;
            return /^\d+\s*\/\s*\d+$/.test((el.textContent || '').trim());
          });
          if (cntBadge) {
            cntBadge.textContent = `${idx + 1}/${rawCards.length}`;
          }
        }
      }, { passive: true });
    }
  }

  /* =========================================================================
     1. 112 문자 신고 고도화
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
    if (road && jibun && !road.includes(jibun) && !jibun.includes(road)) {
      addr += ` (지번: ${jibun})`;
    }
    if (bldg && !addr.includes(bldg)) {
      addr += ` ${bldg}`;
    }
    if (post.space === 'indoor' && post.floor) {
      addr += ` ${post.floor}층 인근`;
    } else if (post.space === 'outdoor') {
      addr += ' 인근 도로/외부';
    }

    const rawBody = String(post.content || '').replace(/\s+/g, ' ').trim();
    const cmtTexts = (post.comments || []).map((c) => String(c.text || '')).join(' ');
    const combined = `${rawBody} ${cmtTexts}`;

    const kwRules = [
      { re: /쇳덩이|아령|둔탁|떨어지/, label: '쇳덩이·중량물 낙하 유사 충격음' },
      { re: /발망치|뛰는|쿵쿵|발소리/, label: '반복적인 바닥 충격음(발망치)' },
      { re: /바이크|오토바이|굉음|배기음|차량/, label: '바이크·차량 굉음' },
      { re: /고성|욕설|소리치|싸움|난동/, label: '고성방가 및 소란' },
      { re: /음악|노래|스피커|우퍼/, label: '과도한 음악·음향 소음' },
      { re: /공사|드릴|망치|철거/, label: '공사·기계 소음' },
      { re: /개|강아지|반려견|짖/, label: '반려견 지속 짖음 소음' },
      { re: /배관|물소리|모터|기계음/, label: '설비·배관 진동 소음' }
    ];
    const detected = kwRules.filter((r) => r.re.test(combined)).map((r) => r.label);

    const cleanBody = rawBody.replace(/\d+\s*호/g, '인근 세대').slice(0, 75);
    let summary = '';
    if (detected.length > 0) {
      summary = `${hourStr ? hourStr + ' 시간대 ' : ''}${detected.slice(0, 2).join(', ')}이(가) 반복 발생하고 있습니다.`;
    } else if (cleanBody) {
      summary = `${cleanBody}${rawBody.length > 75 ? '...' : ''}`;
    } else {
      summary = `${post.category || '생활소음'} 피해가 지속적으로 발생하고 있습니다.`;
    }

    const partCnt = metrics ? Math.max(1, metrics.uniqueCnt || 1) : 1;
    const cis = metrics && typeof metrics.cis === 'number' ? metrics.cis : null;
    const dataNote = cis ? ` (인근 ${partCnt}세대 참여 · 신뢰지수 ${cis}점)` : '';
    const closing = post.space === 'outdoor'
      ? '야간·생활 소음 피해가 심각하여 현장 확인 및 조치 부탁드립니다.'
      : '수면 방해 등 피해가 심각하여 현장 확인 및 계도 부탁드립니다.';

    return [
      '[53데시벨 소음신고]',
      `일시: ${nowStr}${patternStr}`,
      `장소: ${addr}`,
      `유형/강도: ${post.category || '생활소음'} · ${who.full || '높음'}`,
      `내용: ${summary}${dataNote} ${closing}`
    ].join('\n');
  }

  function buildSmsHref(text) {
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    return `sms:112${isIOS ? '&' : '?'}body=${encodeURIComponent(text)}`;
  }

  function setup112Upgrade() {
    const modal = document.getElementById('modal-112');
    const previewBox = document.getElementById('sms-preview-text');
    const smsLink = document.getElementById('link-sms-112');
    const copyBtn = document.getElementById('btn-copy-112');
    if (!modal || !previewBox || !smsLink) return;

    let editor = document.getElementById('sms-edit-textarea');
    if (!editor) {
      previewBox.style.display = 'none';
      editor = document.createElement('textarea');
      editor.id = 'sms-edit-textarea';
      editor.rows = 8;
      editor.style.cssText = [
        'width:100%', 'box-sizing:border-box', 'padding:12px',
        'border-radius:12px', 'border:1.5px solid #CBD5E1',
        'background:#F8FAFC', 'color:#0F172A', 'font-size:13.5px',
        'line-height:1.55', 'font-family:inherit', 'resize:vertical',
        'outline:none', 'min-height:175px'
      ].join(';');

      const tip = document.createElement('div');
      tip.style.cssText = 'font-size:12px; color:#64748B; margin-top:-4px;';
      tip.textContent = '※ 발송 전 현장 상황이나 추가 위치 안내를 직접 수정할 수 있습니다.';

      previewBox.parentNode.insertBefore(editor, previewBox.nextSibling);
      editor.parentNode.insertBefore(tip, editor.nextSibling);

      editor.addEventListener('input', () => {
        const val = editor.value;
        previewBox.textContent = val;
        smsLink.href = buildSmsHref(val);
      });
    }

    if (copyBtn && !copyBtn.dataset.patched112) {
      copyBtn.dataset.patched112 = '1';
      copyBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        const text = editor.value || previewBox.textContent || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => safeToast('112 신고 문구가 복사되었습니다.'));
        } else {
          editor.select();
          document.execCommand('copy');
          safeToast('112 신고 문구가 복사되었습니다.');
        }
      }, true);
    }

    const refresh112 = () => {
      const smartText = buildSmart112Text();
      editor.value = smartText;
      previewBox.textContent = smartText;
      smsLink.href = buildSmsHref(smartText);
    };

    const obs = new MutationObserver(() => {
      if (!modal.hidden) {
        setTimeout(refresh112, 0);
      }
    });
    obs.observe(modal, { attributes: true, attributeFilter: ['hidden'] });
  }

  /* =========================================================================
     2. PC 위치 오차(장수서창동 튕김) 방어 및 수동 이동 위치 기억
     ========================================================================= */
  function saveManualLocation(lat, lng) {
    if (!lat || !lng) return;
    try {
      localStorage.setItem(MANUAL_LOC_KEY, JSON.stringify({ lat: Number(lat), lng: Number(lng), ts: Date.now() }));
    } catch (e) {}
  }

  function loadManualLocation() {
    try {
      const raw = localStorage.getItem(MANUAL_LOC_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      return (obj && obj.lat && obj.lng) ? obj : null;
    } catch (e) {
      return null;
    }
  }

  function setupLocationGuard() {
    window.requestDeviceLocation = function (onSuccess, onFail) {
      if (!navigator.geolocation) {
        if (onFail) onFail('위치 서비스를 지원하지 않는 브라우저입니다.');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const acc = typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : 0;

          if (acc > 500) {
            if (onFail) onFail('PC 환경은 위치 오차가 큽니다. 상단 동네 선택이나 검색창을 이용해 주세요.');
            return;
          }

          const st = getAppState();
          if (st) {
            st.myLat = lat;
            st.myLng = lng;
          }
          try {
            if (typeof STORAGE_KEYS !== 'undefined' && STORAGE_KEYS.LAST_GPS) {
              localStorage.setItem(STORAGE_KEYS.LAST_GPS, JSON.stringify({ lat, lng, ts: Date.now() }));
            }
          } catch (e) {}
          if (onSuccess) onSuccess(lat, lng);
        },
        () => {
          if (onFail) onFail('현재 위치를 확인할 수 없습니다. 상단 동네 선택이나 검색창을 이용해 주세요.');
        },
        { enableHighAccuracy: true, timeout: 7000, maximumAge: 0 }
      );
    };

    let mapHooked = false;
    const pollMap = setInterval(() => {
      const st = getAppState();
      if (!st || !st.map || typeof kakao === 'undefined' || !kakao.maps) return;
      if (mapHooked) {
        clearInterval(pollMap);
        return;
      }
      mapHooked = true;
      clearInterval(pollMap);

      kakao.maps.event.addListener(st.map, 'dragend', () => {
        const c = st.map.getCenter();
        saveManualLocation(c.getLat(), c.getLng());
      });

      if (IS_DESKTOP) {
        const applyDesktopCenter = () => {
          const curSt = getAppState();
          if (!curSt || !curSt.map) return false;
          const saved = loadManualLocation();
          const target = saved || (curSt.posts && curSt.posts.length > 0 && curSt.posts[0].lat && curSt.posts[0].lng
            ? { lat: curSt.posts[0].lat, lng: curSt.posts[0].lng }
            : null);
          if (!target) return false;
          curSt.centerLat = target.lat;
          curSt.centerLng = target.lng;
          curSt.map.setCenter(new kakao.maps.LatLng(target.lat, target.lng));
          if (typeof syncDongLabel === 'function') syncDongLabel(target.lat, target.lng);
          if (typeof renderHome === 'function') renderHome();
          return true;
        };
        if (!applyDesktopCenter()) {
          let tries = 0;
          const waitPosts = setInterval(() => {
            tries++;
            if (applyDesktopCenter() || tries >= 20) clearInterval(waitPosts);
          }, 500);
        }
      }
    }, 400);

    setTimeout(() => clearInterval(pollMap), 20000);
  }

  function initPatch() {
    setupLogoUnify();
    setup112Upgrade();
    setupLocationGuard();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPatch);
  } else {
    initPatch();
  }
})();