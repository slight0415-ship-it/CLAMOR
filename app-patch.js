/* 53데시벨 v1.0.4 경량 패치 (스플래시 1번 세로정렬/문구/WHO 완벽 수정 + 고화질 미리보기 자동 연결 + 112 고도화) */
(function () {
  'use strict';

  const MANUAL_LOC_KEY = '53db_manual_loc_v1';
  const NEW_LOGO_SRC = './icon-192.png?v=1.0.4';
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
     ========================================================================= */
  function replaceOldLogos(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const imgs = scope.querySelectorAll('img');
    imgs.forEach((img) => {
      if (img.dataset.logoUnified) return;
      const src = img.getAttribute('src') || '';
      const alt = img.getAttribute('alt') || '';
      const cls = typeof img.className === 'string' ? img.className : '';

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

    const logoObs = new MutationObserver(() => {
      replaceOldLogos(document);
      patchOnboardingUI();
    });
    if (document.body) {
      logoObs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }

  /* =========================================================================
     0-1. 스플래시(온보딩) UI·문구 완벽 수정 + 고화질 미리보기 자동 연결
     ========================================================================= */
  function trySwapHDImage(img, hdUrl) {
    if (!img || img.dataset.hdChecked) return;
    img.dataset.hdChecked = '1';
    const tester = new Image();
    tester.onload = () => {
      img.src = hdUrl;
      img.style.imageRendering = 'auto';
    };
    tester.src = hdUrl;
  }

  function patchOnboardingUI() {
    const allEls = document.querySelectorAll('div, section, p, h1, h2, h3, span');

    allEls.forEach((el) => {
      const txt = (el.textContent || '').trim();

      // 1) 1번 화면 상단 문구 강제 교체
      if (el.childElementCount === 0 && txt.includes('참지 말고 기록하고')) {
        el.textContent = '더이상 참지마세요.';
        el.style.cssText = 'font-size:16px; font-weight:600; color:#475569; text-align:center; margin-bottom:6px; letter-spacing:-0.02em;';

        const nextEl = el.nextElementSibling;
        if (nextEl && (nextEl.textContent || '').trim() === '53데시벨') {
          nextEl.innerHTML = '주민들과 소음피해를<br>공유하세요.';
          nextEl.style.cssText = 'font-size:22px; font-weight:800; color:#0F172A; text-align:center; line-height:1.35; letter-spacing:-0.03em; margin:0 auto;';
        }

        const splashRoot = el.closest('[id*="splash"], [class*="splash"], [id*="onboard"], [class*="onboard"]');
        if (splashRoot) {
          splashRoot.style.background = '#FFFFFF';
          splashRoot.style.backgroundColor = '#FFFFFF';
        }
      }

      // 2) 1번 화면 중앙 로고(세로 중앙 정렬) + WHO 경고 문구(박스 제거 & 중앙 배치)
      if (el.childElementCount === 0 && txt === 'WHO 환경소음 가이드라인') {
        if (el.dataset.patchedWhoV4) return;
        el.dataset.patchedWhoV4 = '1';

        // WHO 배지 중앙 정렬
        el.style.display = 'inline-block';
        el.style.margin = '0 auto 10px auto';

        const cardBox = el.closest('div[style], div[class]') || el.parentElement;
        if (cardBox) {
          cardBox.style.background = 'transparent';
          cardBox.style.backgroundColor = 'transparent';
          cardBox.style.boxShadow = 'none';
          cardBox.style.border = 'none';
          cardBox.style.borderRadius = '0';
          cardBox.style.padding = '0 24px';
          cardBox.style.marginTop = '44px';
          cardBox.style.textAlign = 'center';
          cardBox.style.display = 'flex';
          cardBox.style.flexDirection = 'column';
          cardBox.style.alignItems = 'center';

          const slideWrap = cardBox.parentElement;
          if (slideWrap) {
            slideWrap.style.background = '#FFFFFF';
            const centerImg = slideWrap.querySelector('img');
            if (centerImg && !centerImg.dataset.patchedSplashLogoV4) {
              centerImg.dataset.patchedSplashLogoV4 = '1';

              // 가로 정렬(flex row) 방지를 위해 전용 세로 중앙 래퍼로 감싸기
              const logoWrap = document.createElement('div');
              logoWrap.style.cssText = 'display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%; margin:24px auto 0 auto;';

              centerImg.parentNode.insertBefore(logoWrap, centerImg);
              logoWrap.appendChild(centerImg);

              centerImg.src = NEW_LOGO_SRC;
              centerImg.style.width = '76px';
              centerImg.style.height = '76px';
              centerImg.style.maxWidth = '76px';
              centerImg.style.maxHeight = '76px';
              centerImg.style.borderRadius = '18px';
              centerImg.style.boxShadow = '0 6px 18px rgba(11, 27, 68, 0.14)';
              centerImg.style.display = 'block';
              centerImg.style.margin = '0 auto 12px auto';

              const brandLabel = document.createElement('div');
              brandLabel.textContent = '53데시벨';
              brandLabel.style.cssText = 'font-size:18px; font-weight:800; color:#0F172A; text-align:center; letter-spacing:-0.02em;';
              logoWrap.appendChild(brandLabel);
            }
          }
        }
      }

      // 3) 4번 화면 상단 문구 교체
      if (el.childElementCount === 0 && txt === '피해주민 수임료 0원') {
        el.textContent = '기록이 모여 시작되는 무료 법률 대응';
      }
      if (el.childElementCount === 0 && txt === '변호사가 먼저 찾아와 해결해요') {
        el.innerHTML = '누적된 피해 사례,<br>변호사가 직접 찾아옵니다';
        el.style.lineHeight = '1.35';
      }

      // 4) 2·3·4번 고화질 미리보기 자동 교체 (GitHub에 splash-2/3/4.png 업로드 시 즉시 적용)
      if (el.childElementCount === 0 && txt === '우리 동네 소음지도') {
        const slide = el.closest('[class*="slide"], [class*="step"], section, div');
        const img = slide && slide.parentElement && slide.parentElement.querySelector('img');
        if (img) trySwapHDImage(img, './splash-2.png?v=1.0.4');
      }
      if (el.childElementCount === 0 && txt === '실시간 소음 패턴 분석') {
        const slide = el.closest('[class*="slide"], [class*="step"], section, div');
        const img = slide && slide.parentElement && slide.parentElement.querySelector('img');
        if (img) trySwapHDImage(img, './splash-3.png?v=1.0.4');
      }
      if (el.childElementCount === 0 && txt.includes('변호사가 직접 찾아옵니다')) {
        const slide = el.closest('[class*="slide"], [class*="step"], section, div');
        const img = slide && slide.parentElement && slide.parentElement.querySelector('img');
        if (img) trySwapHDImage(img, './splash-4.png?v=1.0.4');
      }
    });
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
      tip.style.cssText = 'font-size:12px;
