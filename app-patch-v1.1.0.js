/* ============================================================================
 * 53데시벨 v1.1.0 통합·경량화 패치 (app-patch-v1.1.0.js)
 * - 기존 app-patch-v1.0.0-b156.js (b156~b179, 9개 IIFE) 단일 모듈 통합
 * - 기능 100% 보존: 스플래시 5장, 로비 1회 완결 렌더링, 지도 핀 동네설정(b173),
 *   전국 소음 제보 3단계 행정구역, 소음 상세/분석 리포트(b176/b177), AI 소음패턴(b175),
 *   소음공감 3단계 행정구역(b179), 변호사 탭/전용맵/로톡형 소개/AI 만족도(b178),
 *   마이페이지/설정/구독, 112 문자신고, 유령 동의 내역 차단
 * - 제거: 구버전 소음패턴(b157/b169), 구버전 NRI 분석모달(b156), 중복 웹폰트 로드/삭제,
 *   3중 중복 행정구역 파서, 로비/피드 사후 DOM 덮어쓰기 경합
 * - 통합: 단일 DOMScheduler(body MutationObserver 1개 + 저빈도 동기화 틱 1개) 및
 *   단일 popstate 뒤로가기 우선순위 스택
 * ============================================================================ */
(function () {
  'use strict';

  if (window.__53dbPatchV110Loaded) return;
  window.__53dbPatchV110Loaded = true;

  const MANUAL_LOC_KEY = '53db_manual_loc_v1';
  const CONSENT_LOC_KEY = '53db_lawyer_consents_v1';
  const CLAIM_LOC_KEY = '53db_lawyer_claims_v1';
  const DISPLAY_APP_VERSION = 'v1.2.2';
  const PATCH_BUILD_ID = 'v1.2.2';
  const FULL_BUILD_TAG = DISPLAY_APP_VERSION;
  const NEW_LOGO_SRC = './icon-192.png?v=1.1.0';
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
      sources: ['./splash-2.png?v=1.1.0', './splash-2.jpg?v=1.1.0'],
      pos: 'top center'
    },
    {
      id: 'community',
      type: 'image',
      sub: '소음 피해를 주민들과 공유하세요',
      titleHtml: '소음 퇴치 커뮤니티',
      sources: ['./splash-community-3.jpg?v=1.1.0', './splash-community.jpg?v=1.1.0', './splash-community.png?v=1.1.0'],
      pos: 'top center'
    },
    {
      id: 'pattern',
      type: 'image',
      sub: '소음 정보를 AI 분석한 신뢰지수(NRI)',
      titleHtml: '24시간 소음 패턴 예측',
      sources: ['./splash-3.png?v=1.1.0', './splash-3.jpg?v=1.1.0'],
      pos: 'top center'
    },
    {
      id: 'lawyer',
      type: 'image',
      sub: '우리가 만든 소음 기록',
      titleHtml: '변호사 전용 맵, 직접 수임 연결',
      sources: ['./splash-4.png?v=1.1.0', './splash-4.jpg?v=1.1.0'],
      pos: 'top center'
    }
  ];

  // 스크립트 파싱 즉시 스플래시 이미지 선행 프리로드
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
    try {
      if (typeof state !== 'undefined' && state) return state;
    } catch (e) {}
    return window.state || window.appState || null;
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

  function isSplashActiveB155() {
    const sp = document.getElementById('screen-splash');
    return !!(sp && !sp.hidden && sp.style.display !== 'none');
  }

  function getSortedPostsV110() {
    try {
      const st = getAppState();
      if (st && Array.isArray(st.posts)) {
        const getLatestTs = (p) => {
          if (!p) return 0;
          if (typeof window.getAuthorFollowupStatsV114 === 'function') {
            return Number(window.getAuthorFollowupStatsV114(p).latestActivityAt || 0);
          }
          return Math.max(Number(p.timestamp || p.createdAt || 0), Number(p.lastActivityAt || 0));
        };
        return st.posts.slice().sort((a, b) => getLatestTs(b) - getLatestTs(a));
      }
    } catch (e) {}
    return [];
  }
  const getSortedPostsB169 = getSortedPostsV110;
  const getSortedPostsB175 = getSortedPostsV110;
  const getAllPostsB166 = getSortedPostsV110;
  const getAppStateB166 = getAppState;

  function getDbBadgeInfoV110(p) {
    const lv = Number(p && p.whoLevel) || 2;
    if (lv >= 3) return { lv: 3, db: '102dB', label: '심각', stroke: '#DC2626', fill: '#EF4444', bg: '#FEF2F2', fg: '#DC2626' };
    if (lv === 1) return { lv: 1, db: '58dB', label: '약함', stroke: '#2563EB', fill: '#3B82F6', bg: '#EFF6FF', fg: '#1D4ED8' };
    return { lv: 2, db: '82dB', label: '주의', stroke: '#D97706', fill: '#F59E0B', bg: '#FFFBEB', fg: '#D97706' };
  }
  const getDbBadgeInfoB175 = getDbBadgeInfoV110;
  function getPostDbLabelB169(p) {
    return getDbBadgeInfoV110(p).db;
  }

  function isRecordLocalPatchV113(rec, post) {
    if (typeof window.isRecordLocalV113 === 'function') {
      try { return window.isRecordLocalV113(rec, post); } catch (e) {}
    }
    if (!rec) return false;
    if (rec.isLocal === false || rec.isUnsetDong === true || String(rec.author || '').startsWith('동네 미설정')) return false;
    return true;
  }

  /* =========================================================================
     공용 3단계 행정구역 통합 파서 (b166 · b175 · b179 단일화 + 역지오코딩 캐시)
     ========================================================================= */
  const SIDO_RULES_V110 = [
    [/서울(?:특별시|시)?/, '서울'],
    [/부산(?:광역시|시)?/, '부산'],
    [/대구(?:광역시|시)?/, '대구'],
    [/인천(?:광역시|시)?/, '인천'],
    [/광주(?:광역시|시)?/, '광주'],
    [/대전(?:광역시|시)?/, '대전'],
    [/울산(?:광역시|시)?/, '울산'],
    [/세종(?:특별자치시|시)?/, '세종'],
    [/경기(?:도)?/, '경기'],
    [/강원(?:특별자치도|도)?/, '강원'],
    [/충청북도|충북/, '충북'],
    [/충청남도|충남/, '충남'],
    [/전북(?:특별자치도)?|전라북도/, '전북'],
    [/전라남도|전남/, '전남'],
    [/경상북도|경북/, '경북'],
    [/경상남도|경남/, '경남'],
    [/제주(?:특별자치도|도)?/, '제주']
  ];

  const REGION_CACHE_KEY_V110 = 'clamor_b166_region_cache_v1';
  let regionCacheV110 = {};
  try {
    regionCacheV110 = JSON.parse(localStorage.getItem(REGION_CACHE_KEY_V110) || '{}') || {};
  } catch (e) {
    regionCacheV110 = {};
  }
  const pendingGeoKeysV110 = new Set();

  function saveRegionCacheV110() {
    try {
      const keys = Object.keys(regionCacheV110);
      if (keys.length > 300) {
        keys.slice(0, keys.length - 300).forEach((k) => delete regionCacheV110[k]);
      }
      localStorage.setItem(REGION_CACHE_KEY_V110, JSON.stringify(regionCacheV110));
    } catch (e) {}
  }

  function shortenSidoV110(s) {
    const t = String(s || '').trim();
    for (let i = 0; i < SIDO_RULES_V110.length; i++) {
      if (SIDO_RULES_V110[i][0].test(t)) return SIDO_RULES_V110[i][1];
    }
    return t.replace(/(특별자치시|특별자치도|광역시|특별시)$/, '');
  }

  function parseRegionV110(post, onResolved) {
    if (!post) {
      return {
        sido: '', sigungu: '', dong: '', who: '이웃 주민',
        regionText: '', regionHtml: '',
        html: '<span class="b174-reg-who">이웃 주민</span>',
        commHtml: '<span class="b179-reg-wrap"><span class="b179-who">이웃 주민</span></span>',
        sig: '|||이웃 주민'
      };
    }

    const addrPool = [
      post.sido || '', post.region1 || '', post.region_1depth_name || '',
      post.roadAddr || '', post.jibunAddr || '', post.address || '',
      post.fullAddress || '', post.jibunAddress || '', post.roadAddress || ''
    ].join(' ').trim();

    let sido = '';
    for (let i = 0; i < SIDO_RULES_V110.length; i++) {
      if (SIDO_RULES_V110[i][0].test(addrPool)) {
        sido = SIDO_RULES_V110[i][1];
        break;
      }
    }

    let sigungu = String(post.sigungu || post.gu || post.region2 || post.region_2depth_name || '').trim();
    if (!sigungu) {
      const mGu = addrPool.match(/(?:^|\s)([가-힣]{2,6}(?:시|군|구))(?=\s|$)/g);
      if (mGu) {
        for (let i = 0; i < mGu.length; i++) {
          const tok = mGu[i].trim();
          if (/특별시|광역시|특별자치시|특별자치도/.test(tok)) continue;
          sigungu = tok;
          break;
        }
      }
    }

    let dong = String(post.adminDong || post.dong || post.regionDong || post.admDong || post.bname || '').trim();
    if (!dong || dong === '현위치' || dong === '내 동네' || dong === '우리동네') {
      const authStr = String(post.author || post.authorName || post.nickname || '');
      const mAuthDong = authStr.match(/([가-힣0-9]+(?:동|읍|면|가))\b/);
      if (mAuthDong) dong = mAuthDong[1];
    }
    if (!dong) {
      const mAddrDong = addrPool.match(/(?:^|\s)([가-힣0-9]+(?:동|읍|면|가))(?=\s|$)/);
      if (mAddrDong) dong = mAddrDong[1];
    }

    // 시·도 또는 시·군·구가 비어 있으면 좌표 역지오코딩 캐시 보강
    if ((!sido || !sigungu) && post.lat && post.lng) {
      const lat = Number(post.lat);
      const lng = Number(post.lng);
      if (lat && lng && !isNaN(lat) && !isNaN(lng)) {
        const cKey = lat.toFixed(4) + ',' + lng.toFixed(4);
        if (regionCacheV110[cKey]) {
          const c = regionCacheV110[cKey];
          if (!sido && c.sido) sido = c.sido;
          if (!sigungu && c.sigungu) sigungu = c.sigungu;
          if (!dong && c.dong) dong = c.dong;
        } else if (!pendingGeoKeysV110.has(cKey) && window.kakao && kakao.maps && kakao.maps.services && kakao.maps.services.Geocoder) {
          pendingGeoKeysV110.add(cKey);
          try {
            new kakao.maps.services.Geocoder().coord2RegionCode(lng, lat, (res, status) => {
              pendingGeoKeysV110.delete(cKey);
              if (status === kakao.maps.services.Status.OK && Array.isArray(res) && res.length > 0) {
                const h = res.find((r) => r.region_type === 'H') || res[0];
                regionCacheV110[cKey] = {
                  sido: shortenSidoV110(h.region_1depth_name || ''),
                  sigungu: String(h.region_2depth_name || '').trim(),
                  dong: String(h.region_3depth_name || '').trim()
                };
                saveRegionCacheV110();
                if (typeof onResolved === 'function') onResolved();
                else schedulePatches(60);
              }
            });
          } catch (e) {
            pendingGeoKeysV110.delete(cKey);
          }
        }
      }
    }

    const rawAuthor = String(post.author || post.authorName || post.nickname || '').trim();
    const mWho = rawAuthor.match(/주민\s*\d+/);
    const who = mWho ? mWho[0].replace(/\s+/g, '') : (rawAuthor.includes('관리자') ? '관리자' : '이웃 주민');

    const p174 = [];
    const p179 = [];
    if (sido) {
      p174.push('<span class="b174-reg-sido">' + escapeHtmlV121(sido) + '</span>');
      p179.push('<span class="b179-sido">' + escapeHtmlV121(sido) + '</span>');
    }
    if (sigungu && sigungu !== sido) {
      p174.push('<span class="b174-reg-gu">' + escapeHtmlV121(sigungu) + '</span>');
      p179.push('<span class="b179-gu">' + escapeHtmlV121(sigungu) + '</span>');
    }
    if (dong && dong !== sigungu) {
      p174.push('<span class="b174-reg-dong">' + escapeHtmlV121(dong) + '</span>');
      p179.push('<span class="b179-dong">' + escapeHtmlV121(dong) + '</span>');
    }

    const regionHtml = p174.join('<span class="b174-reg-dot">·</span>');
    const html = (regionHtml ? regionHtml + ' ' : '') + '<span class="b174-reg-who">' + escapeHtmlV121(who) + '</span>';
    const commRegionHtml = p179.join('<span class="b179-dot">·</span>');
    const commHtml = '<span class="b179-reg-wrap">' + (commRegionHtml ? commRegionHtml + ' ' : '') + '<span class="b179-who">' + escapeHtmlV121(who) + '</span></span>';

    return {
      sido,
      sigungu,
      dong,
      who,
      regionText: [sido, sigungu, dong].filter(Boolean).join('·'),
      regionHtml,
      html,
      commHtml,
      sig: [sido, sigungu, dong, who].join('|')
    };
  }
  const parseRegionAndAuthorB175 = parseRegionV110;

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

  /* =========================================================================
     0-1. 스플래시(온보딩) 5장 + 권한 동의 모달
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
    if (document.getElementById('app-main-style') && document.querySelector('#splash-v115-root[data-sp15-ssr="1"]')) return;
    if (document.getElementById('splash-v115-styles')) return;
    const style = document.createElement('style');
    style.id = 'splash-v115-styles';
    style.textContent = [
      '#screen-splash { background: #F8FAFC !important; overflow: hidden !important; position: fixed !important; inset: 0 !important; padding: 0 !important; }',
      '#screen-splash[hidden] { display: none !important; }',
      '#screen-splash:not([hidden]) ~ .sheet-backdrop, #screen-splash:not([hidden]) ~ [id*="loc"] { display: none !important; }',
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
      '  border: none; background: transparent; color: #475569; font-size: 15px;',
      '  font-weight: 800; cursor: pointer; padding: 10px 12px; min-height: 40px;',
      '  margin: -6px -8px; letter-spacing: -0.02em; touch-action: manipulation;',
      '  -webkit-tap-highlight-color: transparent; user-select: none;',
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
      '  position: relative; flex: 1 1 auto; min-height: 0; width: 100%; overflow: hidden;',
      '  display: flex; align-items: center; justify-content: center;',
      '  padding: 2px 18px 6px 18px; box-sizing: border-box;',
      '}',
      '.sp15-slide {',
      '  display: none; width: 100%; height: 100%; min-height: 0; flex-direction: column;',
      '  align-items: center; justify-content: center; box-sizing: border-box;',
      '}',
      '.sp15-slide.active { display: flex; }',
      '.sp15-slide[data-sp15-slide="0"] {',
      '  justify-content: center; padding-bottom: 16px;',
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
      '  max-width: 100%; max-height: 100%;',
      '  margin: 0 auto;',
      '  border-radius: 22px;',
      '  background: #FFFFFF;',
      '  border: 1px solid #E2E8F0;',
      '  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.10);',
      '  overflow: hidden; position: relative; box-sizing: border-box;',
      '  display: flex; align-items: center; justify-content: center;',
      '}',
      '.sp15-frame img {',
      '  max-width: 100%; max-height: calc(100dvh - 238px);',
      '  width: auto; height: auto; object-fit: contain; object-position: top center;',
      '  display: block; border-radius: 0; margin: 0; filter: none;',
      '  opacity: 0; transition: opacity 0.22s ease-out; color: transparent; font-size: 0;',
      '}',
      '.sp15-frame img.loaded { opacity: 1; }',
      '.sp15-cta-bar {',
      '  position: relative; flex-shrink: 0; width: 100%; z-index: 30;',
      '  padding: 12px 20px max(20px, env(safe-area-inset-bottom)) 20px; pointer-events: auto;',
      '  background: #F8FAFC;',
      '  display: flex; align-items: center; gap: 8px; box-sizing: border-box;',
      '}',
      '.sp15-btn-prev {',
      '  flex: 0 0 76px; height: 52px; border-radius: 14px; border: 1px solid #CBD5E1;',
      '  background: rgba(255, 255, 255, 0.92); color: #334155; font-size: 15px;',
      '  font-weight: 700; cursor: pointer; touch-action: manipulation; pointer-events: auto;',
      '  -webkit-tap-highlight-color: transparent; user-select: none;',
      '}',
      '.sp15-btn-next {',
      '  flex: 1; height: 52px; border-radius: 14px; border: none;',
      '  background: #0F172A; color: #FFFFFF; font-size: 16px; font-weight: 800;',
      '  cursor: pointer; letter-spacing: -0.02em; box-shadow: 0 6px 16px rgba(15, 23, 42, 0.18);',
      '  touch-action: manipulation; pointer-events: auto; -webkit-tap-highlight-color: transparent; user-select: none;',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

function hideOriginalLocationPromptB158() {
    try {
      document.querySelectorAll('h1, h2, h3, h4, p, span, div, strong').forEach((el) => {
        if (el.children.length > 0) return;
        const t = (el.textContent || '').trim();
        if (!t.includes('우리 동네를 확인해 주세요') && !t.includes('실거주 동네를 한 번 지정해 두면')) return;

        // 1) 안쪽 카드가 아니라 가장 바깥쪽 배경막(backdrop/overlay)까지 끝까지 탐색
        let cur = el.parentElement;
        let outerBackdrop = null;
        for (let i = 0; i < 10 && cur && cur !== document.body; i++) {
          const closeBtn = Array.from(cur.querySelectorAll('button')).find((b) => (b.textContent || '').trim() === '나중에');
          if (closeBtn && !closeBtn.dataset.b162Closed) {
            closeBtn.dataset.b162Closed = '1';
            try { closeBtn.click(); } catch (e) {}
          }
          const st = window.getComputedStyle(cur);
          const cls = typeof cur.className === 'string' ? cur.className : '';
          if (cls.includes('backdrop') || cls.includes('overlay') || st.position === 'fixed') {
            outerBackdrop = cur;
          }
          cur = cur.parentElement;
        }
        // 2) 가장 바깥쪽 배경막 자체를 완전히 숨기고 터치 차단 해제
        if (outerBackdrop) {
          outerBackdrop.hidden = true;
          outerBackdrop.style.setProperty('display', 'none', 'important');
          outerBackdrop.style.setProperty('pointer-events', 'none', 'important');
        }
      });
    } catch (e) {}
  }

  function showSplashPermissionModal() {
    try { localStorage.setItem(PERM_PROMPT_KEY, 'done'); } catch (e) {}
    // 0ms 즉시 차단 (클릭 없이 숨김 처리하여 화면 흔들림 제거)
    hideOriginalLocationPromptB158();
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
// 사용자 터치(건너뛰기/시작하기) 시점에 OS 기본 위치 권한 팝업 즉시 요청
    try {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(() => {}, () => {}, { enableHighAccuracy: true, timeout: 6000 });
      }
    } catch (e) {}
    if (!splashRoot || splashRoot.dataset.sp15Finishing === '1') return;
    splashRoot.dataset.sp15Finishing = '1';

    // 1) 스플래시 즉시(0ms) 숨김 처리 → 건너뛰기/시작하기 딜레이 원천 제거
    splashRoot.hidden = true;
    setImp(splashRoot, 'display', 'none');

    // 2) 원앱의 스플래시 완료 상태·로컬스토리지·화면 전환 동기 실행
    const origBtns = Array.from(splashRoot.querySelectorAll('button')).filter((b) => !b.closest('#splash-v115-root'));
    const skipBtn = origBtns.find((b) => {
      const t = (b.textContent || '').trim();
      return t.includes('건너뛰기') || t.includes('둘러보기') || t.includes('시작하기');
    });
    if (skipBtn) {
      try { skipBtn.click(); } catch (e) {}
    }

    // 3) 원앱 버튼 클릭으로 다음 화면이 안 열렸다면 즉시(0ms) goScreen 동기 호출
    try {
      const mainScr = document.getElementById('screen-main');
      const authScr = document.getElementById('screen-auth');
      const anyNextVisible = (mainScr && !mainScr.hidden) || (authScr && !authScr.hidden);
      if (!anyNextVisible && typeof window.goScreen === 'function') {
        const st = getAppState();
        window.goScreen(st && st.user ? 'screen-main' : 'screen-auth');
      }
    } catch (e) {}

    // 4) 전환된 메인/로그인 화면 패치 즉시 예약
    schedulePatches(20);
  }

  function buildFiveSlideSplash(splashRoot) {
    let wrap = document.getElementById('splash-v115-root');
    if (wrap && wrap.dataset.sp15Hydrated === '1') return;

    const isPreRendered = !!(wrap && wrap.dataset.sp15Ssr === '1');
    if (isPreRendered) {
      // ★ index.html에 이미 그려진 1번 슬라이드 DOM/로고 <img>를 전혀 건드리지 않고
      //   2~5번 슬라이드(display:none)만 추가하고 이벤트만 바인딩 → 흔들림·잔상 0%
      wrap.dataset.sp15Hydrated = '1';
      const stageEl = wrap.querySelector('#sp15-stage');
      if (stageEl) {
        SPLASH_SLIDES.forEach((s, idx) => {
          if (idx === 0 || stageEl.querySelector(`[data-sp15-slide="${idx}"]`)) return;
          const slideDiv = document.createElement('div');
          slideDiv.className = 'sp15-slide';
          slideDiv.setAttribute('data-sp15-slide', String(idx));
          slideDiv.innerHTML = `<div class="sp15-frame"><img data-sp15-img="${idx}" alt="" decoding="async" fetchpriority="high" style="object-position:${s.pos || 'top center'};" /></div>`;
          stageEl.appendChild(slideDiv);
        });
      }
    } else {
      Array.from(splashRoot.children).forEach((child) => {
        if (child.id !== 'splash-v115-root') {
          setImp(child, 'display', 'none');
        }
      });
      wrap = document.createElement('div');
      wrap.id = 'splash-v115-root';
      wrap.dataset.sp15Hydrated = '1';

    const dotsHtml = SPLASH_SLIDES.map((_, idx) =>
      `<button type="button" class="sp15-dot ${idx === 0 ? 'active' : ''}" data-sp15-dot="${idx}" aria-label="${idx + 1}번 화면"></button>`
    ).join('');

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
      `  <span class="sp15-ver">${DISPLAY_APP_VERSION}</span>`,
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
    }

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

    let touchStartX = null;
    let touchStartY = null;
    let lastNavTs = 0;

    const bindFastTap = (btn, fn) => {
      let tapStartX = null;
      let tapStartY = null;
      const fire = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        // 버튼 터치 시 스테이지 스와이프 잔여 좌표 강제 초기화
        touchStartX = null;
        touchStartY = null;
        const now = Date.now();
        if (now - lastNavTs < 240) return;
        lastNavTs = now;
        fn();
      };
      btn.addEventListener('touchstart', (e) => {
        e.stopPropagation();
        touchStartX = null;
        touchStartY = null;
        if (e.touches && e.touches[0]) {
          tapStartX = e.touches[0].clientX;
          tapStartY = e.touches[0].clientY;
        }
      }, { passive: true });
      btn.addEventListener('touchend', (e) => {
        if (tapStartX !== null && e.changedTouches && e.changedTouches[0]) {
          const mx = Math.abs(e.changedTouches[0].clientX - tapStartX);
          const my = Math.abs(e.changedTouches[0].clientY - tapStartY);
          tapStartX = null;
          tapStartY = null;
          if (mx > 32 || my > 32) return;
        }
        fire(e);
      }, { passive: false });
      btn.addEventListener('click', fire);
    };

    bindFastTap(prevBtn, () => {
      if (cur > 0) renderSlide(cur - 1);
    });
    bindFastTap(nextBtn, () => {
      if (cur < total - 1) renderSlide(cur + 1);
      else finishOriginalSplash(splashRoot);
    });
    bindFastTap(skipBtn, () => finishOriginalSplash(splashRoot));
    dotEls.forEach((d, idx) => {
      bindFastTap(d, () => renderSlide(idx));
    });

    const stage = wrap.querySelector('#sp15-stage');
    stage.addEventListener('touchstart', (e) => {
      if (e.target && e.target.closest && e.target.closest('button')) {
        touchStartX = null;
        touchStartY = null;
        return;
      }
      if (e.touches && e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      } else {
        touchStartX = null;
        touchStartY = null;
      }
    }, { passive: true });
    stage.addEventListener('touchcancel', () => {
      touchStartX = null;
      touchStartY = null;
    }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (touchStartX === null || !e.changedTouches || !e.changedTouches[0]) {
        touchStartX = null;
        touchStartY = null;
        return;
      }
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - (touchStartY !== null ? touchStartY : e.changedTouches[0].clientY);
      touchStartX = null;
      touchStartY = null;
      // 명확한 가로 스와이프일 때만 슬라이드 이동 (세로 터치/버튼 미끄러짐 오작동 원천 차단)
      if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      const now = Date.now();
      if (now - lastNavTs < 240) return;
      lastNavTs = now;
      if (dx < -55 && cur < total - 1) renderSlide(cur + 1);
      else if (dx > 55 && cur > 0) renderSlide(cur - 1);
    }, { passive: true });

    if (!isPreRendered) {
      renderSlide(0);
    }
  }

  function patchOnboardingUI() {
    ensureSplashV15Styles();

    const splashRoot = document.getElementById('screen-splash');
    if (!splashRoot || splashRoot.hidden || !isVisibleEl(splashRoot)) return;

    showSplashPermissionModal();
    buildFiveSlideSplash(splashRoot);
  }

  /* =========================================================================
     0-2. 변호사 매칭 시 연락처 제3자 제공 사전 동의 (Firestore 연동 · v1.2.9 개편)
          - '법적 대응 찬성' 버튼을 누른 경우에만 노출 (미찬성 시 완전 숨김)
          - 위치: '법적 대응 찬성' 버튼 바로 아래(우측 열)에 직결 배치
          - 디자인: 평면 배너가 아닌 확실한 버튼 스타일(입체감·눌림효과·1줄 정렬)
          - 흐름: 법적대응찬성 클릭 → 동의 모달 팝업(등록/나중에 선택) → 완료 후 하단 버튼 표시
     ========================================================================= */
  const LEGAL_VOTE_LOC_KEY = '53db_legal_votes_v1';

  function loadLocalConsents() {
    try {
      return JSON.parse(localStorage.getItem(CONSENT_LOC_KEY) || '{}');
    } catch (e) {
      return {};
    }
  }

  function getConsentStorageKey(postId) {
    const user = getCurrentUserInfo();
    return `${postId}__${user.uid}`;
  }

  function getMyConsentForPost(postId) {
    const map = loadLocalConsents();
    const user = getCurrentUserInfo();
    const scoped = map[getConsentStorageKey(postId)];
    if (scoped) return scoped;
    const legacy = map[postId];
    if (legacy && (!legacy.uid || legacy.uid === user.uid)) return legacy;
    return null;
  }

  function saveLocalConsent(postId, data) {
    try {
      const map = loadLocalConsents();
      const sKey = getConsentStorageKey(postId);
      if (data) {
        map[sKey] = data;
      } else {
        delete map[sKey];
        if (map[postId] && (!map[postId].uid || map[postId].uid === getCurrentUserInfo().uid)) {
          delete map[postId];
        }
      }
      localStorage.setItem(CONSENT_LOC_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function loadLocalLegalVotes() {
    try {
      return JSON.parse(localStorage.getItem(LEGAL_VOTE_LOC_KEY) || '{}');
    } catch (e) {
      return {};
    }
  }

  function setLocalLegalVote(postId, voted) {
    try {
      const map = loadLocalLegalVotes();
      const k = getConsentStorageKey(postId);
      if (voted) map[k] = true;
      else delete map[k];
      localStorage.setItem(LEGAL_VOTE_LOC_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function parseRgb(str) {
    const m = String(str || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    return m ? { r: parseInt(m[1], 10), g: parseInt(m[2], 10), b: parseInt(m[3], 10) } : null;
  }

  function detectLegalBtnActiveState(post, legalBtn) {
    if (!legalBtn) return false;
    const cls = typeof legalBtn.className === 'string' ? legalBtn.className.toLowerCase() : '';
    if (/\b(active|voted|selected|checked|on|is-active)\b/.test(cls) || legalBtn.getAttribute('aria-pressed') === 'true') {
      return true;
    }

    // 시각 상태 판별: 활성화된 '법적 대응 찬성' 버튼은 진한 배경 + 흰색 텍스트
    try {
      const st = window.getComputedStyle(legalBtn);
      const fg = parseRgb(st.color);
      const bg = parseRgb(st.backgroundColor);
      if (fg && fg.r >= 235 && fg.g >= 235 && fg.b >= 235) {
        return true;
      }
      if (bg && bg.r >= 235 && bg.g >= 215 && bg.b >= 215 && fg && (fg.g < 140 || fg.b < 140)) {
        // 연한 분홍 배경 + 진한 빨강 글씨 = 명확한 미선택 상태
        return false;
      }
    } catch (e) {}

// 데이터 배열 기준 판별
    const user = getCurrentUserInfo();
    if (post && user.uid) {
      const lists = [post.lawyerVoteUids, post.legalUsers, post.legalAgreeUsers, post.agreeUsers, post.legalVoters, post.legalBy];
      for (let i = 0; i < lists.length; i++) {
        const arr = lists[i];
        if (Array.isArray(arr)) {
          const hit = arr.some((item) => {
            if (typeof item === 'string') return item === user.uid;
            return item && (item.uid === user.uid || item.id === user.uid);
          });
          if (hit) return true;
        }
      }
    }

    return !!loadLocalLegalVotes()[getConsentStorageKey(post.id)];
  }

  function ensureConsentBtnV129Styles() {
    if (document.getElementById('consent-btn-v129-styles')) return;
    const style = document.createElement('style');
    style.id = 'consent-btn-v129-styles';
    style.textContent = [
      '.consent-subrow-v129 {',
      '  flex: 0 0 100% !important;',
      '  width: 100% !important;',
      '  display: grid !important;',
      '  grid-template-columns: 1fr 1fr !important;',
      '  gap: 10px !important;',
      '  margin-top: 8px !important;',
      '  box-sizing: border-box !important;',
      '}',
      '.consent-btn-v129 {',
      '  width: 100% !important;',
      '  min-height: 40px !important;',
      '  padding: 9px 10px !important;',
      '  border-radius: 12px !important;',
      '  font-size: 12.5px !important;',
      '  font-weight: 800 !important;',
      '  letter-spacing: -0.03em !important;',
      '  line-height: 1.2 !important;',
      '  display: flex !important;',
      '  align-items: center !important;',
      '  justify-content: center !important;',
      '  gap: 4px !important;',
      '  white-space: nowrap !important;',
      '  cursor: pointer !important;',
      '  box-sizing: border-box !important;',
      '  transition: transform 0.12s ease, box-shadow 0.12s ease !important;',
      '  -webkit-tap-highlight-color: transparent !important;',
      '}',
      '.consent-btn-v129:active { transform: scale(0.97) !important; }',
      '.consent-btn-v129.registered {',
      '  border: none !important;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  color: #FFFFFF !important;',
      '  box-shadow: 0 3px 10px rgba(30, 58, 138, 0.26) !important;',
      '}',
      '.consent-btn-v129.pending {',
      '  border: 1.5px solid #E11D48 !important;',
      '  background: #FFFFFF !important;',
      '  color: #BE123C !important;',
      '  box-shadow: 0 3px 8px rgba(225, 29, 72, 0.14) !important;',
      '}'
    ].join('\n');
    document.head.appendChild(style);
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
      const st = getAppState();
      if (st && st.user && st.user.uid) {
        uid = String(st.user.uid);
        name = st.user.nickname || st.user.displayName || st.user.email || '참여 주민';
      }
    } catch (e) {}
    try {
      if (!uid && typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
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

  function calcDistMetersV113(lat1, lng1, lat2, lng2) {
    const a1 = Number(lat1), o1 = Number(lng1), a2 = Number(lat2), o2 = Number(lng2);
    if (!Number.isFinite(a1) || !Number.isFinite(o1) || !Number.isFinite(a2) || !Number.isFinite(o2)) return null;
    const dLat = (a1 - a2) * 111320;
    const dLng = (o1 - o2) * 88800;
    return Math.round(Math.sqrt(dLat * dLat + dLng * dLng));
  }

  function evaluatePropagationZoneV113(post, resLat, resLng, resFloor) {
    const distM = calcDistMetersV113(post && post.lat, post && post.lng, resLat, resLng);
    let maxRadM = 100;
    let maxVertF = 19;
    try {
      if (typeof computePostMetrics === 'function' && post) {
        const m = computePostMetrics(post);
        if (m && Number(m.propagationRadiusM) > 0) maxRadM = Number(m.propagationRadiusM);
        if (m && Number(m.propagationVertFloors) > 0) maxVertF = Number(m.propagationVertFloors);
      }
    } catch (e) {}
    let inZone = null;
    if (distM !== null) {
      const horizOk = distM <= Math.max(maxRadM, 40);
      const srcFloor = Number(post && post.floor) || 0;
      const myFloor = Number(resFloor) || 0;
      const vertOk = (!srcFloor || !myFloor) ? true : (Math.abs(myFloor - srcFloor) <= maxVertF);
      inZone = horizOk && vertOk;
    }
    return { distM, inZone, maxRadM, maxVertF };
  }

  function ensureConsentModal() {
    let modal = document.getElementById('modal-lawyer-consent');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'modal-lawyer-consent';
    modal.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:99999', 'display:none',
      'align-items:flex-end', 'justify-content:center',
      'background:rgba(15, 23, 42, 0.58)', 'padding:12px', 'box-sizing:border-box'
    ].join(';');

    modal.innerHTML = [
      '<div style="width:100%; max-width:440px; max-height:92dvh; overflow-y:auto; background:#FFFFFF; border-radius:20px; padding:20px 18px 18px; box-shadow:0 12px 36px rgba(15,23,42,0.24); font-family:inherit; box-sizing:border-box;">',
      '  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">',
      '    <div style="font-size:16.5px; font-weight:800; color:#0F172A;">법적 대응 본인확인 · 실거주지 등록</div>',
      '    <button type="button" id="btn-consent-close" style="border:none; background:transparent; font-size:20px; color:#64748B; cursor:pointer; padding:2px 6px;">✕</button>',
      '  </div>',
      '  <div style="font-size:12.5px; line-height:1.5; color:#475569; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:11px; padding:10px 11px; margin-bottom:12px;">',
      '    피해 세대 입체 범위 판정과 변호사 수임 연결을 위해 <b>비공개로만 보관</b>됩니다. 지도·게시글에는 절대 노출되지 않습니다.<br>',
      '    <span style="color:#1E3A8A; font-weight:700;">※ 53데시벨 변호사 매칭 외 용도 사용 금지</span>',
      '  </div>',

      '  <div style="background:#EFF6FF; border:1px solid #BFDBFE; border-radius:12px; padding:11px; margin-bottom:11px;">',
      '    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">',
      '      <label style="font-size:12.5px; font-weight:800; color:#1E3A8A;">1. 이메일 본인인증 (무료 6자리)</label>',
      '      <span id="consent-otp-badge" style="font-size:11px; font-weight:800; color:#64748B;">미인증</span>',
      '    </div>',
      '    <div style="display:flex; gap:6px; margin-bottom:7px;">',
      '      <input id="input-consent-email" type="email" placeholder="인증받을 이메일 주소" style="flex:1; min-width:0; box-sizing:border-box; padding:9px 10px; border:1.5px solid #CBD5E1; border-radius:9px; font-size:13.5px; background:#FFFFFF; color:#0F172A; outline:none;" />',
      '      <button type="button" id="btn-consent-send-otp" style="padding:0 11px; border:none; border-radius:9px; background:#1E3A8A; color:#FFFFFF; font-size:12.5px; font-weight:800; white-space:nowrap; cursor:pointer;">인증번호 발송</button>',
      '    </div>',
      '    <div id="consent-otp-row" style="display:none; gap:6px;">',
      '      <input id="input-consent-otp" type="text" inputmode="numeric" maxlength="6" placeholder="메일로 받은 6자리 숫자" style="flex:1; min-width:0; box-sizing:border-box; padding:9px 10px; border:1.5px solid #CBD5E1; border-radius:9px; font-size:14px; font-weight:800; letter-spacing:3px; background:#FFFFFF; color:#0F172A; outline:none;" />',
      '      <button type="button" id="btn-consent-verify-otp" style="padding:0 14px; border:none; border-radius:9px; background:#0F766E; color:#FFFFFF; font-size:12.5px; font-weight:800; white-space:nowrap; cursor:pointer;">확인</button>',
      '    </div>',
      '    <div id="consent-otp-msg" style="display:none; margin-top:7px; padding:7px 9px; border-radius:8px; font-size:12px; font-weight:700; line-height:1.42; word-break:keep-all;"></div>',
      '  </div>',

      '  <div style="display:grid; grid-template-columns:1fr 1.35fr; gap:8px; margin-bottom:10px;">',
      '    <div>',
      '      <label style="display:block; font-size:12.5px; font-weight:700; color:#334155; margin-bottom:4px;">2. 실명 (성함)</label>',
      '      <input id="input-consent-name" type="text" placeholder="홍길동" style="width:100%; box-sizing:border-box; padding:9px 10px; border:1.5px solid #CBD5E1; border-radius:9px; font-size:13.5px; color:#0F172A; outline:none;" />',
      '    </div>',
      '    <div>',
      '      <label style="display:block; font-size:12.5px; font-weight:700; color:#334155; margin-bottom:4px;">연락처 (휴대폰)</label>',
      '      <input id="input-consent-contact" type="tel" placeholder="010-1234-5678" style="width:100%; box-sizing:border-box; padding:9px 10px; border:1.5px solid #CBD5E1; border-radius:9px; font-size:13.5px; color:#0F172A; outline:none;" />',
      '    </div>',
      '  </div>',

      '  <div style="margin-bottom:10px;">',
      '    <label style="display:block; font-size:12.5px; font-weight:700; color:#334155; margin-bottom:4px;">3. 실제 거주 주소 (비공개 · 피해 범위 판정용)</label>',
      '    <div style="display:flex; gap:6px; margin-bottom:6px;">',
      '      <input id="input-consent-addr" type="text" placeholder="도로명/지번 또는 아파트명 입력 후 검색" style="flex:1; min-width:0; box-sizing:border-box; padding:9px 10px; border:1.5px solid #CBD5E1; border-radius:9px; font-size:13.5px; color:#0F172A; outline:none;" />',
      '      <button type="button" id="btn-consent-addr-search" style="padding:0 11px; border:1px solid #1E3A8A; border-radius:9px; background:#FFFFFF; color:#1E3A8A; font-size:12.5px; font-weight:800; white-space:nowrap; cursor:pointer;">주소 확인</button>',
      '    </div>',
      '    <div id="consent-addr-status" style="font-size:11.5px; color:#64748B; margin-bottom:6px;"></div>',
      '    <div style="display:grid; grid-template-columns:1fr 0.8fr 1fr; gap:6px;">',
      '      <input id="input-consent-dong-unit" type="text" placeholder="동 (예: 101동)" style="width:100%; box-sizing:border-box; padding:8px 9px; border:1.5px solid #CBD5E1; border-radius:9px; font-size:13px; color:#0F172A; outline:none;" />',
      '      <input id="input-consent-floor" type="number" inputmode="numeric" placeholder="층 (예: 6)" style="width:100%; box-sizing:border-box; padding:8px 9px; border:1.5px solid #CBD5E1; border-radius:9px; font-size:13px; color:#0F172A; outline:none;" />',
      '      <input id="input-consent-ho" type="text" placeholder="호수 (예: 602호)" style="width:100%; box-sizing:border-box; padding:8px 9px; border:1.5px solid #CBD5E1; border-radius:9px; font-size:13px; color:#0F172A; outline:none;" />',
      '    </div>',
      '  </div>',

      '  <label style="display:flex; align-items:flex-start; gap:8px; font-size:12.5px; line-height:1.45; color:#334155; cursor:pointer; margin-bottom:14px;">',
      '    <input id="chk-consent-agree" type="checkbox" style="margin-top:2px; width:16px; height:16px; accent-color:#1E3A8A;" />',
      '    <span><b>[필수]</b> 임계치 도달 및 변호사 수임 시, 담당 변호사에게 본인확인 정보·연락처·실거주지를 제공하는 데 동의합니다.</span>',
      '  </label>',
      '  <div style="display:flex; gap:8px;">',
      '    <button type="button" id="btn-consent-cancel" style="flex:1; padding:11px; border-radius:11px; border:1px solid #CBD5E1; background:#FFFFFF; color:#475569; font-size:14px; font-weight:700; cursor:pointer;">나중에</button>',
      '    <button type="button" id="btn-consent-submit" style="flex:2; padding:11px; border-radius:11px; border:none; background:#1E3A8A; color:#FFFFFF; font-size:14px; font-weight:800; cursor:pointer;">동의하고 등록</button>',
      '  </div>',
      '  <button type="button" id="btn-consent-revoke" style="display:none; width:100%; margin-top:8px; padding:8px; border:none; background:transparent; color:#DC2626; font-size:13px; font-weight:600; cursor:pointer;">연락처·거주지 제공 동의 철회하기</button>',
      '</div>'
    ].join('');

    document.body.appendChild(modal);

    modal._otpState = { token: '', email: '', verified: false, verifiedAt: 0, verifiedProof: '' };
    modal._geoState = { lat: null, lng: null, roadAddr: '', adminDong: '' };

    const setOtpInlineMsg = (text, kind) => {
      const msgEl = modal.querySelector('#consent-otp-msg');
      if (!msgEl) return;
      if (!text) {
        msgEl.style.display = 'none';
        msgEl.textContent = '';
        return;
      }
      msgEl.style.display = 'block';
      msgEl.textContent = text;
      if (kind === 'err') {
        msgEl.style.background = '#FEF2F2';
        msgEl.style.color = '#DC2626';
        msgEl.style.border = '1px solid #FECACA';
      } else if (kind === 'ok') {
        msgEl.style.background = '#ECFDF5';
        msgEl.style.color = '#059669';
        msgEl.style.border = '1px solid #A7F3D0';
      } else {
        msgEl.style.background = '#FFFFFF';
        msgEl.style.color = '#1D4ED8';
        msgEl.style.border = '1px solid #BFDBFE';
      }
    };
    modal._setOtpInlineMsg = setOtpInlineMsg;

    const updateOtpUI = () => {
      const badge = modal.querySelector('#consent-otp-badge');
      const otpRow = modal.querySelector('#consent-otp-row');
      const sendBtn = modal.querySelector('#btn-consent-send-otp');
      if (modal._otpState.verified) {
        badge.textContent = '✓ 이메일 인증 완료';
        badge.style.color = '#059669';
        otpRow.style.display = 'none';
        if (sendBtn) sendBtn.textContent = '인증완료';
      } else if (modal._otpState.token) {
        badge.textContent = '인증번호 발송됨 (5분 유효)';
        badge.style.color = '#1D4ED8';
        otpRow.style.display = 'flex';
        if (sendBtn) sendBtn.textContent = '재발송';
      } else {
        badge.textContent = '미인증';
        badge.style.color = '#64748B';
        otpRow.style.display = 'none';
        if (sendBtn) sendBtn.textContent = '인증번호 발송';
      }
    };
    modal._updateOtpUI = updateOtpUI;

    modal.querySelector('#input-consent-email').addEventListener('input', () => {
      const curEm = (modal.querySelector('#input-consent-email').value || '').trim().toLowerCase();
      if ((modal._otpState.verified || modal._otpState.token) && curEm !== modal._otpState.email) {
        modal._otpState = { token: '', email: '', verified: false, verifiedAt: 0, verifiedProof: '' };
        setOtpInlineMsg('', '');
        updateOtpUI();
      }
    });

    modal.querySelector('#btn-consent-send-otp').onclick = async () => {
      const em = (modal.querySelector('#input-consent-email').value || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
        const msg = '올바른 이메일 주소를 입력해 주세요.';
        setOtpInlineMsg(msg, 'err');
        safeToast(msg);
        return;
      }
      if (typeof window.sendEmailOtpV113 !== 'function') {
        const msg = '이메일 인증 모듈을 불러오는 중입니다. 새로고침 후 다시 시도해 주세요.';
        setOtpInlineMsg(msg, 'err');
        safeToast(msg);
        return;
      }
      const btn = modal.querySelector('#btn-consent-send-otp');
      const user = getCurrentUserInfo();
      let sentOk = false;
      btn.disabled = true;
      btn.textContent = '발송 중...';
      setOtpInlineMsg('인증번호 메일을 발송하고 있습니다...', 'info');
      try {
        const res = await window.sendEmailOtpV113(em, user.uid);
        modal._otpState = { token: res.otpToken, email: em, verified: false, verifiedAt: 0, verifiedProof: '' };
        sentOk = true;
        updateOtpUI();
        modal.querySelector('#input-consent-otp').value = '';
        modal.querySelector('#input-consent-otp').focus();
        const okMsg = `${res.maskedEmail || em}로 6자리 인증번호를 보냈습니다. (스팸함도 확인해 주세요)`;
        setOtpInlineMsg(okMsg, 'info');
        safeToast(okMsg);
      } catch (err) {
        const errMsg = (err && err.message) ? err.message : '인증번호 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.';
        setOtpInlineMsg(errMsg, 'err');
        safeToast(errMsg);
      } finally {
        btn.disabled = false;
        btn.textContent = (sentOk || Boolean(modal._otpState && modal._otpState.token)) ? '재발송' : '인증번호 발송';
      }
    };

    modal.querySelector('#btn-consent-verify-otp').onclick = async () => {
      const em = (modal.querySelector('#input-consent-email').value || '').trim().toLowerCase();
      const code = (modal.querySelector('#input-consent-otp').value || '').trim();
      if (!/^\d{6}$/.test(code)) {
        const msg = '6자리 숫자 인증번호를 정확히 입력해 주세요.';
        setOtpInlineMsg(msg, 'err');
        safeToast(msg);
        return;
      }
      if (typeof window.verifyEmailOtpV113 !== 'function') return;
      const btn = modal.querySelector('#btn-consent-verify-otp');
      const user = getCurrentUserInfo();
      btn.disabled = true;
      btn.textContent = '확인 중';
      try {
        const res = await window.verifyEmailOtpV113(em, user.uid, code, modal._otpState.token);
        modal._otpState = {
          token: modal._otpState.token,
          email: em,
          verified: true,
          verifiedAt: res.verifiedAt || Date.now(),
          verifiedProof: res.verifiedProof || ''
        };
        updateOtpUI();
        setOtpInlineMsg('✓ 이메일 본인인증이 완료되었습니다.', 'ok');
        safeToast('✓ 이메일 본인인증이 완료되었습니다.');
      } catch (err) {
        const errMsg = (err && err.message) ? err.message : '인증번호가 일치하지 않습니다.';
        setOtpInlineMsg(errMsg, 'err');
        safeToast(errMsg);
      } finally {
        btn.disabled = false;
        btn.textContent = '확인';
      }
    };

    modal.querySelector('#btn-consent-addr-search').onclick = () => {
      const q = (modal.querySelector('#input-consent-addr').value || '').trim();
      const stEl = modal.querySelector('#consent-addr-status');
      if (!q) {
        safeToast('거주 중인 도로명 주소나 아파트명을 입력해 주세요.');
        return;
      }
      if (typeof kakao === 'undefined' || !kakao.maps || !kakao.maps.services) {
        safeToast('지도 검색 서비스를 불러오는 중입니다.');
        return;
      }
      const gc = new kakao.maps.services.Geocoder();
      const ps = new kakao.maps.services.Places();
      const onFound = (lat, lng, addrText, dongName) => {
        modal._geoState = { lat: Number(lat), lng: Number(lng), roadAddr: addrText, adminDong: dongName || '' };
        modal.querySelector('#input-consent-addr').value = addrText;
        const post = getSelectedPost();
        const fl = parseInt(modal.querySelector('#input-consent-floor').value, 10) || 0;
        const zone = evaluatePropagationZoneV113(post, lat, lng, fl);
        if (zone.distM !== null) {
          stEl.innerHTML = zone.inZone
            ? `<span style="color:#059669; font-weight:700;">✓ 위치 확인됨 · 소음 발생지로부터 약 ${zone.distM}m (3차원 피해 권역 내)</span>`
            : `<span style="color:#D97706; font-weight:700;">✓ 위치 확인됨 · 소음 발생지로부터 약 ${zone.distM}m (참고 기록)</span>`;
        } else {
          stEl.innerHTML = '<span style="color:#059669; font-weight:700;">✓ 실거주 주소 좌표가 확인되었습니다.</span>';
        }
      };
      gc.addressSearch(q, (res, st) => {
        if (st === kakao.maps.services.Status.OK && res && res[0]) {
          const item = res[0];
          const addrText = (item.road_address && item.road_address.address_name) || item.address_name || q;
          const dongName = (item.address && (item.address.region_3depth_h_name || item.address.region_3depth_name)) || '';
          onFound(item.y, item.x, addrText, dongName);
        } else {
          ps.keywordSearch(q, (data, pst) => {
            if (pst === kakao.maps.services.Status.OK && data && data[0]) {
              const d0 = data[0];
              const addrText = (d0.road_address_name || d0.address_name || q) + (d0.place_name ? ' ' + d0.place_name : '');
              onFound(d0.y, d0.x, addrText, '');
            } else {
              stEl.innerHTML = '<span style="color:#DC2626;">주소를 찾지 못했습니다. 도로명 또는 아파트명을 정확히 입력해 주세요.</span>';
            }
          });
        }
      });
    };

    const close = () => {
      modal.style.display = 'none';
      injectConsentStatusBtn(true);
    };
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
      const email = (modal.querySelector('#input-consent-email').value || '').trim().toLowerCase();
      const realName = (modal.querySelector('#input-consent-name').value || '').trim();
      const contact = (modal.querySelector('#input-consent-contact').value || '').trim();
      const residenceAddr = (modal.querySelector('#input-consent-addr').value || '').trim();
      const residenceDongUnit = (modal.querySelector('#input-consent-dong-unit').value || '').trim();
      const residenceFloor = (modal.querySelector('#input-consent-floor').value || '').trim();
      const residenceHo = (modal.querySelector('#input-consent-ho').value || '').trim();
      const agreed = modal.querySelector('#chk-consent-agree').checked;

      if (!modal._otpState.verified || modal._otpState.email !== email) {
        safeToast('먼저 이메일 6자리 본인인증을 완료해 주세요.');
        return;
      }
      if (!realName || realName.length < 2) {
        safeToast('본인 실명(성함)을 입력해 주세요.');
        return;
      }
      if (!contact || contact.length < 8) {
        safeToast('연락받으실 휴대폰 번호를 정확히 입력해 주세요.');
        return;
      }
      if (!residenceAddr || residenceAddr.length < 4) {
        safeToast('실제 거주 주소를 입력하고 [주소 확인]을 눌러주세요.');
        return;
      }
      if (!agreed) {
        safeToast('변호사 매칭 정보 제공 동의에 체크해 주세요.');
        return;
      }

      const user = getCurrentUserInfo();
      const acc = getActiveAuthAccountV131();
      const zone = evaluatePropagationZoneV113(post, modal._geoState.lat, modal._geoState.lng, residenceFloor);
      const payload = {
        postId: String(post.id),
        postTitle: post.title || post.category || '소음 제보',
        adminDong: post.adminDong || '',
        bldgName: post.bldgName || '',
        roadAddr: post.roadAddr || '',
        uid: user.uid,
        authProvider: acc.providerType || 'email',
        nickname: user.name,
        realName,
        email,
        emailVerified: true,
        emailVerifiedAt: modal._otpState.verifiedAt || Date.now(),
        emailVerifiedProof: modal._otpState.verifiedProof || '',
        contact,
        residenceAddr,
        residenceDongUnit,
        residenceFloor: residenceFloor ? Number(residenceFloor) : null,
        residenceHo,
        residenceLat: modal._geoState.lat,
        residenceLng: modal._geoState.lng,
        residenceAdminDong: modal._geoState.adminDong || '',
        propagationDistM: zone.distM,
        inPropagationZone: zone.inZone,
        agreed: true,
        agreedAt: new Date().toISOString(),
        policyVersion: DISPLAY_APP_VERSION
      };

      saveLocalConsent(post.id, payload);
      setLocalLegalVote(post.id, true);

      try {
        if (typeof firebase !== 'undefined' && firebase.firestore) {
          const docId = `${post.id}_${user.uid}`.replace(/[^a-zA-Z0-9_-]/g, '_');
          await firebase.firestore().collection('lawyer_match_consents').doc(docId).set(payload, { merge: true });
        }
      } catch (err) {
        console.warn('[53dB] Firestore consent sync warning:', err);
      }

      close();
      safeToast('✓ 본인인증 및 실거주지·연락처 제공 동의가 안전하게 등록되었습니다.');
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
      safeToast('연락처·거주지 제공 동의가 철회되었습니다.');
    };

    return modal;
  }

  function openConsentModal() {
    const post = getSelectedPost();
    if (!post) return;
    const modal = ensureConsentModal();
    const existing = getMyConsentForPost(post.id);
    const acc = getActiveAuthAccountV131();

    const initEmail = (existing && existing.email) || (acc && acc.email) || '';
    modal.querySelector('#input-consent-email').value = initEmail;
    modal.querySelector('#input-consent-name').value = (existing && existing.realName) || '';
    modal.querySelector('#input-consent-contact').value = (existing && existing.contact) || '';
    modal.querySelector('#input-consent-addr').value = (existing && existing.residenceAddr) || '';
    modal.querySelector('#input-consent-dong-unit').value = (existing && existing.residenceDongUnit) || '';
    modal.querySelector('#input-consent-floor').value = (existing && existing.residenceFloor) ? String(existing.residenceFloor) : '';
    modal.querySelector('#input-consent-ho').value = (existing && existing.residenceHo) || '';
    modal.querySelector('#chk-consent-agree').checked = !!existing;
    modal.querySelector('#btn-consent-revoke').style.display = existing ? 'block' : 'none';
    modal.querySelector('#consent-addr-status').textContent = (existing && existing.residenceLat)
      ? '✓ 기존 등록된 실거주지 좌표가 저장되어 있습니다.'
      : '';

    modal._otpState = (existing && existing.emailVerified && existing.email)
      ? { token: '', email: existing.email.toLowerCase(), verified: true, verifiedAt: existing.emailVerifiedAt || Date.now(), verifiedProof: existing.emailVerifiedProof || '' }
      : { token: '', email: '', verified: false, verifiedAt: 0, verifiedProof: '' };
    modal._geoState = (existing && existing.residenceLat && existing.residenceLng)
      ? { lat: existing.residenceLat, lng: existing.residenceLng, roadAddr: existing.residenceAddr || '', adminDong: existing.residenceAdminDong || '' }
      : { lat: null, lng: null, roadAddr: '', adminDong: '' };

    if (typeof modal._setOtpInlineMsg === 'function') modal._setOtpInlineMsg('', '');
    if (typeof modal._updateOtpUI === 'function') modal._updateOtpUI();
    modal.style.display = 'flex';
  }

  function findLegalActionBtn() {
    const btns = document.querySelectorAll('button');
    let legalBtn = null;
    btns.forEach((b) => {
      if (b.id === 'btn-lawyer-consent-status' || b.id === 'btn-case-lawyer-status-v126') return;
      const t = (b.textContent || '').replace(/\s+/g, '');
      if (t.includes('법적대응') && (t.includes('찬성') || t.includes('참여') || t.includes('동의'))) {
        legalBtn = b;
      }
    });
    return legalBtn;
  }

  function removeConsentStatusUI() {
    const subrow = document.getElementById('consent-subrow-v129');
    if (subrow) subrow.remove();
    const btn = document.getElementById('btn-lawyer-consent-status');
    if (btn) btn.remove();
  }

  function injectConsentStatusBtn(forceRefresh) {
    ensureConsentBtnV129Styles();
    const post = getSelectedPost();
    if (!post) return;

    const legalBtn = findLegalActionBtn();
    if (!legalBtn || !legalBtn.parentElement) return;

    const actionRow = legalBtn.parentElement;

    // 1) '법적 대응 찬성' 버튼 클릭 시: 찬성으로 전환된 경우에만 동의 팝업 오픈
    if (!legalBtn.dataset.consentHooked) {
      legalBtn.dataset.consentHooked = '1';
      legalBtn.addEventListener('click', () => {
        setTimeout(() => {
          const cur = getSelectedPost();
          const curBtn = findLegalActionBtn();
          if (!cur || !curBtn) return;
          const nowVoted = detectLegalBtnActiveState(cur, curBtn);
          setLocalLegalVote(cur.id, nowVoted);
          if (nowVoted) {
            openConsentModal();
          } else {
            removeConsentStatusUI();
          }
        }, 220);
      });
    }

    // 2) 현재 사용자가 '법적 대응 찬성'을 누른 상태인지 정확히 판별
    const isVoted = detectLegalBtnActiveState(post, legalBtn);
    if (!isVoted) {
      removeConsentStatusUI();
      return;
    }

    // 모달이 열려 있는 동안에는 선택 완료 후 표시되도록 잠시 대기
    const modal = document.getElementById('modal-lawyer-consent');
    if (modal && modal.style.display === 'flex' && !document.getElementById('btn-lawyer-consent-status')) {
      return;
    }

    const saved = getMyConsentForPost(post.id);
    const stateSig = `${post.id}_${getCurrentUserInfo().uid}_${saved ? 'reg' : 'pend'}`;
    let statusBtn = document.getElementById('btn-lawyer-consent-status');

    if (statusBtn && !forceRefresh && statusBtn.dataset.stateSig === stateSig && actionRow.contains(statusBtn)) {
      return;
    }

    // 이전 버전 위치(actionRow 바깥)에 있던 잔여 요소 정리
    if (statusBtn && !actionRow.contains(statusBtn)) {
      removeConsentStatusUI();
      statusBtn = null;
    }

    // 3) '법적 대응 찬성' 버튼 바로 아래(우측 열)에 배치
    const rowDisp = window.getComputedStyle(actionRow).display || '';
    if (!statusBtn) {
      statusBtn = document.createElement('button');
      statusBtn.id = 'btn-lawyer-consent-status';
      statusBtn.type = 'button';
      statusBtn.onclick = openConsentModal;

      if (rowDisp.includes('grid')) {
        statusBtn.style.gridColumn = '2 / 3';
        statusBtn.style.marginTop = '4px';
        actionRow.appendChild(statusBtn);
      } else {
        setImp(actionRow, 'flex-wrap', 'wrap');
        Array.from(actionRow.children).forEach((ch) => {
          if (ch.tagName === 'BUTTON' && ch.id !== 'btn-lawyer-consent-status') {
            setImp(ch, 'flex', '1 1 42%');
          }
        });
        let subrow = document.getElementById('consent-subrow-v129');
        if (!subrow || !actionRow.contains(subrow)) {
          subrow = document.createElement('div');
          subrow.id = 'consent-subrow-v129';
          subrow.className = 'consent-subrow-v129';
          const spacer = document.createElement('div');
          subrow.appendChild(spacer);
          actionRow.appendChild(subrow);
        }
        subrow.appendChild(statusBtn);
      }
    }

    statusBtn.dataset.postId = String(post.id);
    statusBtn.dataset.stateSig = stateSig;

    if (saved) {
      statusBtn.className = 'consent-btn-v129 registered';
      statusBtn.textContent = '✓ 연락처 등록됨 · 변경 ›';
    } else {
      statusBtn.className = 'consent-btn-v129 pending';
      statusBtn.textContent = '📞 연락처 등록하기 ›';
    }
  }

  /* =========================================================================
     0-3. 소음 정보 및 패턴 분석 팝업 (NRI 신뢰지수 + 24시간 패턴)
     ========================================================================= */
  function ensureNRIStyles() {
    const oldNri112 = document.getElementById('nri-v112-styles'); if (oldNri112) oldNri112.remove(); if (document.getElementById('nri-b136-styles')) return;
    const style = document.createElement('style');
    style.id = 'nri-b136-styles';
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
      '.pattern-v112-peak-val { font-size:12.5px !important; font-weight:800 !important; color:#DC2626 !important; white-space:nowrap !important; overflow:hidden !important; text-overflow:ellipsis !important; }',
      /* 공용 24시간 소음 패턴 누적 스택 차트 (일반 패턴 팝업 · 변호사 전용 맵 공용) */
      '.lm124-chart-bars { display:grid; grid-template-columns:repeat(24, 1fr); align-items:end; gap:2px; height:76px; padding:8px 4px 4px 4px; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:10px; box-sizing:border-box; }',
      '.lm124-bar-col { height:100%; display:flex; flex-direction:column-reverse; align-items:stretch; justify-content:flex-start; gap:2px; }',
      '.lm124-bar-empty { width:100%; height:3px; border-radius:2px; background:#E2E8F0; flex-shrink:0; }',
      '.lm135-cell { width:100%; border-radius:2px; flex-shrink:0; transition:height 0.2s; }',
      '.lm135-cell.sev-high { background:#DC2626; }',
      '.lm135-cell.sev-mid { background:#D97706; }',
      '.lm135-cell.sev-low { background:#1E3A8A; }',
      '.lm124-chart-axis { display:flex; justify-content:space-between; font-size:11px; font-weight:600; color:#64748B; margin-top:4px; padding:0 2px; }',
      '.lm134-chart-legend { display:flex; align-items:center; justify-content:flex-end; gap:10px; margin-top:6px; font-size:11px; font-weight:700; color:#475569; }',
      '.lm134-leg-item { display:inline-flex; align-items:center; gap:4px; }',
      '.lm134-leg-dot { width:8px; height:8px; border-radius:50%; display:inline-block; }',
      '.lm136-chart-note { font-size:11px; color:#64748B; margin-top:5px; text-align:right; font-weight:500; }',
      /* 상세 화면 상단 영향권·참여 바 정돈 */
      '.dt136-impact-head { display:flex; flex-direction:column; gap:5px; margin-bottom:7px; width:100%; box-sizing:border-box; }',
      '.dt136-impact-top { display:flex; justify-content:space-between; align-items:center; gap:8px; width:100%; }',
      '.dt136-part { font-size:14px; font-weight:800; color:#0F172A; letter-spacing:-0.02em; white-space:nowrap; }',
      '.dt136-legal-pill { font-size:12.5px; font-weight:800; color:#BE123C; background:#FFF1F2; border:1px solid #FECDD3; padding:2px 9px; border-radius:999px; white-space:nowrap; letter-spacing:-0.02em; }',
      '.dt136-scope { font-size:12px; font-weight:600; color:#64748B; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; letter-spacing:-0.02em; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function getNRIStageInfo(score) {
    if (score >= 90) {
      return { label: '임계치 도달', color: '#3B82F6', bg: 'rgba(37, 99, 235, 0.22)', border: 'rgba(96, 165, 250, 0.45)' };
    }
    if (score >= 70) {
      return { label: '높음 · 검증중', color: '#60A5FA', bg: 'rgba(59, 130, 246, 0.22)', border: 'rgba(96, 165, 250, 0.45)' };
    }
    if (score >= 40) {
      return { label: '주의 단계', color: '#FBBF24', bg: 'rgba(245, 158, 11, 0.22)', border: 'rgba(251, 191, 36, 0.45)' };
    }
    return { label: '초기 기록', color: '#CBD5E1', bg: 'rgba(148, 163, 184, 0.20)', border: 'rgba(203, 213, 225, 0.35)' };
  }

  /* =========================================================================
     0-3A. 출시용 QA 배지 제거 & 마스터 무제한 카운팅 완전 차단 (b137)
           - 상단 헤더 'QA' 배지 텍스트 숨김 (출시 화면 깔끔화)
           - 앱(index.html) 내부 마스터/QA 무제한 카운팅 특례 비활성화
           - 53decibel.official@gmail.com 포함 모든 계정에 '1인 1회' 엄격 투표 가드 적용
           - 읽기 전용 잠금 없이 일반 사용자/2호 변호사로 정상 활동 가능
     ========================================================================= */
  const MASTER_EMAILS_B137 = ['53decibel.official@gmail.com'];
  const STRICT_VOTE_KEY_B137 = '53db_strict_vote_b137';
  const voteDebounceMapB137 = {};

  function isMasterEmailAccountB137() {
    let email = '';
    try {
      const st = getAppState();
      if (st && st.user && st.user.email) email = String(st.user.email).toLowerCase().trim();
    } catch (e) {}
    try {
      if (!email && typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
        email = String(firebase.auth().currentUser.email || '').toLowerCase().trim();
      }
    } catch (e) {}
    return !!(email && MASTER_EMAILS_B137.includes(email));
  }

  function loadStrictVotesB137() {
    try {
      return JSON.parse(localStorage.getItem(STRICT_VOTE_KEY_B137) || '{}');
    } catch (e) {
      return {};
    }
  }

  function saveStrictVoteB137(postId, uid, kind, val) {
    if (!postId || !uid) return;
    try {
      const map = loadStrictVotesB137();
      const key = `${postId}__${uid}__${kind}`;
      if (val) map[key] = Date.now();
      else delete map[key];
      localStorage.setItem(STRICT_VOTE_KEY_B137, JSON.stringify(map));
    } catch (e) {}
  }

  function hasStrictVoteB137(postId, uid, kind) {
    if (!postId || !uid) return false;
    const map = loadStrictVotesB137();
    return !!map[`${postId}__${uid}__${kind}`];
  }

  function neutralizeQAMasterFlagsB137() {
    try {
      const st = getAppState();
      if (st) {
        if ('qaMode' in st) st.qaMode = false;
        if ('isQA' in st) st.isQA = false;
        if ('isMaster' in st) st.isMaster = false;
        if ('masterMode' in st) st.masterMode = false;
        if ('unlimitedVote' in st) st.unlimitedVote = false;
        if (st.user && typeof st.user === 'object') {
          if ('isMaster' in st.user) st.user.isMaster = false;
          if ('qaMode' in st.user) st.user.qaMode = false;
        }
      }
    } catch (e) {}

    ['isMasterAccount', 'isMasterUser', 'isMaster', 'isQaMode', 'isQAUser', 'isAdminMaster'].forEach((fnName) => {
      try {
        if (typeof window[fnName] === 'function' && !window[fnName]._b137Neutralized) {
          const disabledFn = function () { return false; };
          disabledFn._b137Neutralized = true;
          window[fnName] = disabledFn;
        }
      } catch (e) {}
    });
  }

  function detectBtnVisuallyActiveB137(btn) {
    if (!btn) return false;
    const cls = typeof btn.className === 'string' ? btn.className.toLowerCase() : '';
    if (/\b(active|voted|selected|checked|on|is-active)\b/.test(cls) || btn.getAttribute('aria-pressed') === 'true') {
      return true;
    }
    try {
      const st = window.getComputedStyle(btn);
      const fg = parseRgb(st.color);
      if (fg && fg.r >= 235 && fg.g >= 235 && fg.b >= 235) return true;
    } catch (e) {}
    return false;
  }

function checkUserAlreadyInPostArrayB137(post, uid, kind) {
    if (!post || !uid) return false;
    const lists = kind === 'legal'
      ? [post.lawyerVoteUids, post.legalUsers, post.legalAgreeUsers, post.agreeUsers, post.legalVoters, post.legalBy]
      : [post.empathyRecords, post.empathyUsers, post.heardUsers, post.likes, post.heardBy, post.empathyBy];
    for (let i = 0; i < lists.length; i++) {
      const arr = lists[i];
      if (!Array.isArray(arr)) continue;
      const hit = arr.some((item) => {
        if (typeof item === 'string') return item === uid;
        return item && (item.actorId === uid || item.uid === uid || item.id === uid);
      });
      if (hit) return true;
    }
    return false;
  }

  function isCurrentUserPostAuthorB138(post) {
    if (!post) return false;
    const acc = getActiveAuthAccountV131();
    const user = getCurrentUserInfo();
    const myUids = [acc.uid, user.uid].filter((v) => v && !String(v).startsWith('anon_')).map((v) => String(v).trim());
    const postUids = [post.authorAccountId, post.uid, post.authorUid, post.userId, post.writerUid].filter(Boolean).map((v) => String(v).trim());

    for (let i = 0; i < myUids.length; i++) {
      if (postUids.includes(myUids[i])) return true;
    }

    // [v1.1.4] 레거시 글(UID 미기록)에 한해 동일 행정동 + 순차번호 동시 일치 시에만 본인 판별
    if (postUids.length === 0) {
      const st = getAppState();
      const mySeq = (myInfoCache.profile && myInfoCache.profile.residentSeq) || (st && st.user && (st.user.residentSeq || st.user.seq)) || '';
      const myDong = String((myInfoCache.profile && myInfoCache.profile.dong) || (st && st.user && st.user.homeDong) || '').replace(/\s+/g, '');
      const postDong = String(post.adminDong || post.dong || '').replace(/\s+/g, '');
      const cleanMySeq = String(mySeq || '').replace(/[^0-9]/g, '');
      if (cleanMySeq && myDong && postDong && myDong === postDong) {
        const postAuthorStr = String(post.author || post.authorName || post.nickname || '');
        const m = postAuthorStr.match(/주민\s*(\d+)/);
        if (m && m[1] === cleanMySeq) return true;
      }
    }

    return false;
  }

  function attachStrictVoteGuardB137(btn, kind) {
    if (!btn) return;

    // 본인 제보 글의 '공감' 버튼 시각적 잠금 표시 동기화
    if (kind === 'empathy') {
      const curPost = getSelectedPost();
      const isOwn = isCurrentUserPostAuthorB138(curPost);
      if (isOwn) {
        btn.setAttribute('data-own-post-locked', '1');
        btn.style.opacity = '0.52';
      } else if (btn.getAttribute('data-own-post-locked') === '1') {
        btn.removeAttribute('data-own-post-locked');
        btn.style.opacity = '';
      }
    }

    if (btn.dataset.strictGuardB137 === '1') return;
    btn.dataset.strictGuardB137 = '1';

    btn.addEventListener('click', (e) => {
      overrideOriginalKeywordExtractorB140();
    neutralizeQAMasterFlagsB137();

      const now = Date.now();
      const post = getSelectedPost();
      const user = getCurrentUserInfo();
      const debKey = `${post ? post.id : 'none'}_${kind}`;

      // 0) 최초 제보자 본인의 '공감' 버튼 클릭 원천 차단
      if (kind === 'empathy' && isCurrentUserPostAuthorB138(post)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        safeToast('본인이 제보한 소음에는 공감할 수 없습니다.');
        return;
      }

      // 1) 연속 더블탭 중복 집계 방지 (모든 계정 공통 450ms 디바운스)
      if (voteDebounceMapB137[debKey] && (now - voteDebounceMapB137[debKey]) < 450) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      voteDebounceMapB137[debKey] = now;

      if (!post || !user.uid) return;

      // 2) 마스터 계정(53decibel.official@gmail.com) 원앱 무제한 클릭 우회 원천 차단
      if (isMasterEmailAccountB137()) {
        const alreadyVoted =
          hasStrictVoteB137(post.id, user.uid, kind) ||
          checkUserAlreadyInPostArrayB137(post, user.uid, kind) ||
          detectBtnVisuallyActiveB137(btn);

        if (alreadyVoted) {
          e.preventDefault();
          e.stopImmediatePropagation();
          safeToast(kind === 'legal'
            ? '이미 법적 대응에 찬성하셨습니다. (1인 1회 제한)'
            : '이미 공감하신 소음입니다. (1인 1회 제한)');
          return;
        }
        saveStrictVoteB137(post.id, user.uid, kind, true);
      }
    }, true);
  }

  function patchDisableQAMasterB137() {
    overrideOriginalKeywordExtractorB140();
    neutralizeQAMasterFlagsB137();

    // 1) 상단 헤더 'QA' 배지 문구 완전 제거 (프로필 아이콘 버튼 자체는 유지)
    document.querySelectorAll('button, span, div').forEach((el) => {
      if (el.closest('#screen-splash') || el.closest('.mp132-subpage-overlay')) return;
      if (el.tagName === 'SPAN' || el.tagName === 'DIV') {
        if (el.children.length === 0 && (el.textContent || '').trim() === 'QA') {
          setImp(el, 'display', 'none');
        }
        return;
      }
      if (el.tagName === 'BUTTON') {
        const t = (el.textContent || '').trim();
        if (t === 'QA' || /^QA\s*모드$/i.test(t)) {
          // 버튼 안에 SVG/아이콘이 함께 있으면 'QA' 텍스트 노드만 제거, 텍스트 전용 QA 버튼이면 숨김
          if (el.querySelector('svg, img')) {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
            let node;
            while ((node = walker.nextNode())) {
              if (/^\s*QA\s*$/i.test(node.nodeValue || '')) node.nodeValue = '';
            }
          } else {
            setImp(el, 'display', 'none');
          }
        }
      }
    });

    // 2) 상세 화면 '공감' 및 '법적 대응 찬성' 버튼에 1인 1회 엄격 가드 부착
    const legalBtn = findLegalActionBtn();
    if (legalBtn) {
      attachStrictVoteGuardB137(legalBtn, 'legal');
      if (legalBtn.parentElement) {
        const siblings = Array.from(legalBtn.parentElement.querySelectorAll('button'));
        const empathyBtn = siblings.find((b) => {
          if (b === legalBtn || b.id === 'btn-lawyer-consent-status') return false;
          const t = (b.textContent || '').replace(/\s+/g, '');
          return t.includes('공감') || t.includes('저도들었어요') || t.includes('함께합니다');
        });
        if (empathyBtn) attachStrictVoteGuardB137(empathyBtn, 'empathy');
      }
    }
  }


  /* =========================================================================
     0-3C. 회원 탈퇴 완전 삭제 보강 (네이버/카카오/이메일/변호사 공통 · b138)
           - Firestore users/{uid} + 연결된 lawyers + lawyer_match_consents 완전 삭제
           - Firebase Auth 계정 삭제(가능 시) + 모든 로컬 로그인/소셜 캐시 정리
           - 탈퇴 후 동일 소셜 계정으로 반복 탈퇴되는 유령 데이터 버그 원천 차단
     ========================================================================= */
  async function executeCompleteAccountWithdrawB138() {
    const acc = getActiveAuthAccountV131();
    const uid = acc.uid || '';
    const email = (acc.email || '').toLowerCase().trim();

    if (!acc.isLoggedIn && !uid) {
      safeToast('현재 로그인된 계정이 없습니다.');
      return;
    }

    const isLawyer = lawyerAuthCache.isApprovedLawyer;
    const msg = isLawyer
      ? '정말 회원 탈퇴하시겠습니까?\n\n탈퇴 시 회원 정보(users), 입점 변호사 프로필(lawyers), 매칭 동의 내역이 모두 영구 삭제되며 복구할 수 없습니다.'
      : '정말 회원 탈퇴하시겠습니까?\n\n탈퇴 시 회원 정보와 변호사 매칭 동의 내역이 모두 영구 삭제되며 복구할 수 없습니다.';

    if (!confirm(msg)) return;

    try {
      // 1) Firestore 문서를 지우기 전에 먼저 Auth 삭제 가능 여부 검증 (유령 계정 방지)
      const hasAuthUser = !!(typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser);
      const curAuthUser = hasAuthUser ? firebase.auth().currentUser : null;

      // 최근 로그인 시간 사전 확인 (Firebase 기본 5분 제한 초과 시 Firestore만 지워지는 불일치 방지)
      if (curAuthUser && curAuthUser.metadata && curAuthUser.metadata.lastSignInTime) {
        const lastSignInMs = Date.parse(curAuthUser.metadata.lastSignInTime);
        if (!Number.isNaN(lastSignInMs) && (Date.now() - lastSignInMs) > 4.5 * 60 * 1000) {
          alert('보안을 위해 로그인 후 시간이 지나면 계정 삭제가 제한됩니다.\n\n지금 로그아웃한 뒤, 해당 계정으로 다시 로그인해서 바로 [회원 탈퇴]를 눌러 주세요.');
          try { await firebase.auth().signOut(); } catch (e) {}
          try {
            const keepKeys = new Set([PERM_PROMPT_KEY]);
            Object.keys(localStorage).forEach((k) => { if (!keepKeys.has(k)) localStorage.removeItem(k); });
          } catch (e) {}
          window.location.replace(window.location.pathname);
          return;
        }
      }

      // 2) Firestore users · lawyers · consents 삭제 (Auth 토큰이 살아있는 상태에서 수행)
      if (typeof firebase !== 'undefined' && firebase.firestore) {
        const db = firebase.firestore();

        if (uid) {
          try { await db.collection('users').doc(uid).delete(); } catch (e) {}
          try {
            const uSnap = await db.collection('users').where('uid', '==', uid).get();
            if (uSnap && uSnap.docs) {
              for (let i = 0; i < uSnap.docs.length; i++) {
                await uSnap.docs[i].ref.delete();
              }
            }
          } catch (e) {}
        }
        if (email && email.includes('@')) {
          try {
            const eSnap = await db.collection('users').where('email', '==', email).get();
            if (eSnap && eSnap.docs) {
              for (let i = 0; i < eSnap.docs.length; i++) {
                await eSnap.docs[i].ref.delete();
              }
            }
          } catch (e) {}
        }

        try {
          const lSnap = await db.collection('lawyers').get();
          if (lSnap && lSnap.docs) {
            for (let i = 0; i < lSnap.docs.length; i++) {
              const d = lSnap.docs[i];
              const data = d.data() || {};
              const vals = Object.values(data).filter((v) => typeof v === 'string').map((v) => v.trim());
              const lowerVals = vals.map((v) => v.toLowerCase());
              const hitUid = uid && uid.length >= 6 && (vals.includes(uid) || d.id === uid);
              const hitEmail = email && email.includes('@') && lowerVals.includes(email);
              if (hitUid || hitEmail) {
                await d.ref.delete();
              }
            }
          }
        } catch (e) {}

        if (uid) {
          try {
            const cSnap = await db.collection('lawyer_match_consents').where('uid', '==', uid).get();
            if (cSnap && cSnap.docs) {
              for (let i = 0; i < cSnap.docs.length; i++) {
                await cSnap.docs[i].ref.delete();
              }
            }
          } catch (e) {}
        }
      }

      // 3) Firebase Authentication 계정 삭제 (실패 시 원인 명확히 안내 — 조용한 유령 계정 방치 금지)
      if (curAuthUser) {
        try {
          await curAuthUser.delete();
        } catch (delErr) {
          const code = String((delErr && delErr.code) || '');
          if (code === 'auth/requires-recent-login') {
            alert('회원 정보는 삭제되었으나, 보안 인증 만료로 로그인 계정 삭제를 위해 재로그인이 필요합니다.\n\n다시 로그인 후 바로 [회원 탈퇴]를 한 번 더 눌러 주세요.');
          } else {
            console.warn('[53dB v1.0.0+b156] auth delete error:', code, delErr);
          }
          try { await firebase.auth().signOut(); } catch (e) {}
        }
      }

      // 5) 앱 내부 state 및 모든 로컬 스토리지·세션 스토리지 완전 초기화
      const st = getAppState();
      if (st) {
        st.user = null;
      }
      myInfoCache = { uid: '', loaded: false, loading: false, profile: null };
      lawyerAuthCache = { loaded: false, uid: '', email: '', isApprovedLawyer: false, myLawyerDoc: null, lawyers: [] };

      try {
        const keepKeys = new Set([PERM_PROMPT_KEY]);
        Object.keys(localStorage).forEach((k) => {
          if (!keepKeys.has(k)) localStorage.removeItem(k);
        });
      } catch (e) {}
      try { sessionStorage.clear(); } catch (e) {}

      safeToast('회원 탈퇴 및 계정 데이터 삭제가 완료되었습니다.');
      setTimeout(() => {
        window.location.replace(window.location.pathname);
      }, 650);
    } catch (err) {
      console.warn('[53dB v1.0.0+b156] withdraw error:', err);
      safeToast('탈퇴 처리 중 오류가 발생했습니다. 다시 시도해 주세요.');
    }
  }

  function patchWithdrawAndLoginUXB138() {
    // 1) 로그인 화면 약관 동의 문구 줄바꿈("동의합니\n다") 보정
    document.querySelectorAll('label, span, div').forEach((el) => {
      if (el.children.length > 0) return;
      const t = (el.textContent || '').trim();
      if (t.includes('개인정보처리방침 및 위치기반서비스 약관에 동의합니다')) {
        setImp(el, 'word-break', 'keep-all');
        setImp(el, 'font-size', '12.5px');
        setImp(el, 'line-height', '1.4');
      }
    });

    // 2) 마이페이지 하단 '회원 탈퇴' 버튼 완전 삭제 핸들러 연결
    document.querySelectorAll('button, a, span').forEach((el) => {
      if (el.dataset.withdrawHookedB138 === '1') return;
      if (el.children.length > 0) return;
      const t = (el.textContent || '').trim();
      if (t !== '회원 탈퇴') return;
      if (!isVisibleEl(el)) return;

      el.dataset.withdrawHookedB138 = '1';
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        executeCompleteAccountWithdrawB138();
      }, true);
    });
  }


  /* =========================================================================
     0-3D. 지도 핀·카드 소음 키워드 AI 추출 엔진 고도화 (b140)
           - 1글자 '개' 부분 일치 오탐('개대책이') 원천 제거
           - 어절 강제 결합 + 5자 절단('쇳덩이떨어', '조용한무거') 제거 → 완성형 2~5자 소음 라벨 반환
     ========================================================================= */
  function extractCleanNoiseLabelB140(post) {
    if (!post) return '생활소음';
    const parts = [post.content || '', post.title || ''];
    if (Array.isArray(post.comments)) {
      post.comments.forEach((c) => {
        if (c && !c.isOppose && !c.isOpposite && isRecordLocalPatchV113(c, post) && (c.text || c.content)) parts.push(c.text || c.content);
      });
    }
    const rawText = parts.join(' ').replace(/\s+/g, ' ').trim();
    const catRaw = String(post.category || '생활소음').trim();
    const catFallback = catRaw.split(/[·\/\s]/)[0].slice(0, 5) || '생활소음';

    if (!rawText || /소음이 심해 고통스럽습니다\.?$/.test(rawText)) {
      return catFallback;
    }

    // 1) 구체적 소음 원인·행위 우선 매칭 (완성형 2~5자 한국어 라벨)
    const rules = [
      [/쇳덩이|쇠구슬/, '쇳덩이낙하'],
      [/아령|덤벨|볼링공/, '중량물충격'],
      [/무거운\s*(?:물건|물체)|육중한\s*(?:물건|물체)|물건\s*떨어|물체\s*떨어/, '물건충격음'],
      [/발망치|뒤꿈치|발소리|뛰는\s*소리|뛰어다|쿵쿵/, '발망치소음'],
      [/오토바이|바이크|배기음|마후라/, '바이크굉음'],
      [/클락션|경적|차량\s*굉음|자동차\s*굉음|배기\s*소음/, '차량굉음'],
      [/욕설|고성|고함|소리치|소리지|부부싸움|싸움|난동/, '고성·욕설'],
      [/시끄럽게\s*떠|떠듭|떠들|수다|술주정|소란|시끄러워/, '고성·소란'],
      [/강아지|반려견|애완견|개짖|개가\s*짖|개\s*짖|멍멍|짖는\s*소리|짖어/, '반려견짖음'],
      [/고양이|야옹/, '반려동물음'],
      [/드릴|그라인더|해머|철거|인테리어|리모델링|공사/, '공사소음'],
      [/런닝머신|트레드밀/, '런닝머신'],
      [/안마의자/, '안마의자'],
      [/세탁기|탈수/, '세탁기소음'],
      [/건조기/, '건조기소음'],
      [/청소기/, '청소기소음'],
      [/의자|책상|식탁|가구|끄는\s*소리/, '가구끄는음'],
      [/피아노/, '피아노소음'],
      [/드럼|기타|악기/, '악기소음'],
      [/우퍼|스피커|노래방|노래\s*소리|음악\s*소리|음악/, '음악·스피커'],
      [/변기|배관|하수구|물소리/, '배관물소리'],
      [/실외기|에어컨/, '실외기소음'],
      [/모터|기계음|윙윙|웅웅/, '기계·진동'],
      [/쿠웅|진동|충격/, '충격·진동']
    ];

    for (let i = 0; i < rules.length; i++) {
      if (rules[i][0].test(rawText)) {
        return rules[i][1];
      }
    }

    // 2) 사전에 없는 새 소음 표현: 카테고리 핵심어로 안전하게 폴백 (어절 강제 절단 방지)
    return catFallback;
  }

  let keywordFnPatchedB140 = false;
  function overrideOriginalKeywordExtractorB140() {
    if (keywordFnPatchedB140) return;
    try {
      const names = Object.getOwnPropertyNames(window);
      for (let i = 0; i < names.length; i++) {
        const k = names[i];
        if (k === 'extractCleanNoiseLabelB140' || k === 'overrideOriginalKeywordExtractorB140') continue;
        let val;
        try { val = window[k]; } catch (e) { continue; }
        if (typeof val !== 'function') continue;
        let fnStr = '';
        try { fnStr = Function.prototype.toString.call(val); } catch (e) { continue; }
        if (fnStr.includes('causeRe') && fnStr.includes('소음이 심해 고통스럽습니다')) {
          window[k] = function (post) {
            return extractCleanNoiseLabelB140(post);
          };
          keywordFnPatchedB140 = true;
          try {
            if (typeof renderHome === 'function') renderHome();
          } catch (e) {}
          break;
        }
      }
    } catch (e) {
      console.warn('[53dB v1.0.0+b156] keyword override warning:', e);
    }
  }

  /* =========================================================================
     0-3B. 상세 화면 용어 통일 ('저도 들었어요' → '공감') + 상단 영향권 바 깨짐 해결 (b136)
     ========================================================================= */
  function replaceBtnTextPreservingChildrenB136(btn, fromRe, toStr) {
    let changed = false;
    const walker = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (fromRe.test(node.nodeValue || '')) {
        node.nodeValue = node.nodeValue.replace(fromRe, toStr);
        changed = true;
      }
    }
    if (!changed && fromRe.test(btn.textContent || '')) {
      btn.textContent = (btn.textContent || '').replace(fromRe, toStr);
    }
  }

  function patchDetailScreenUXB136() {
    ensureNRIStyles();

    // 1) [v1.1.4] A안 지역별 자동 분기('저도 들었어요' / '함께합니다') 보존 — 구버전 강제 덮어쓰기 해제

    // 2) 상세 화면 상단 영향권·참여 바 깨짐 수정 (텍스트 우측 잘림 및 중복 표기 정리)
    const legalBtn = findLegalActionBtn();
    if (!legalBtn || !isVisibleEl(legalBtn)) return;

    // 상세 화면 루트 범위 추정
    let detailRoot = legalBtn.parentElement;
    for (let i = 0; i < 8 && detailRoot && detailRoot !== document.body; i++) {
      const t = detailRoot.textContent || '';
      if (t.includes('최초 제보') && (t.includes('영향권') || t.includes('법적대응 찬성'))) {
        if (detailRoot.id || (typeof detailRoot.className === 'string' && detailRoot.className.includes('screen')) || detailRoot.parentElement === document.body) {
          break;
        }
      }
      detailRoot = detailRoot.parentElement;
    }
    if (!detailRoot) detailRoot = document.body;

    // 영향권·참여 요약 박스 탐색 (영향권/추정 + 법적대응 찬성 + 참여 포함, 최초 제보 미포함)
    const boxes = Array.from(detailRoot.querySelectorAll('div, section'));
    let impactBox = null;
    for (let i = 0; i < boxes.length; i++) {
      const el = boxes[i];
      if (!isVisibleEl(el)) continue;
      if (el.closest('[id*="modal"], [class*="modal"], .dt136-impact-head')) continue;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (t.length < 20 || t.length > 220) continue;
      if (t.includes('최초 제보') || t.includes('이웃 댓글') || t.includes('신뢰지수')) continue;
      if ((t.includes('영향권') || t.includes('추정')) && t.includes('참여') && t.includes('법적대응')) {
        // 가장 안쪽(구체적인) 컨테이너 선택
        const hasMoreSpecificChild = Array.from(el.children).some((ch) => {
          if (ch.classList && ch.classList.contains('dt136-impact-head')) return false;
          const ct = (ch.textContent || '').replace(/\s+/g, ' ').trim();
          return (ct.includes('영향권') || ct.includes('추정')) && ct.includes('참여') && ct.includes('법적대응');
        });
        if (!hasMoreSpecificChild) {
          impactBox = el;
          break;
        }
      }
    }
    if (!impactBox) return;

    // 원본 숨겨진 요소들에서 최신 텍스트 추출
    const origChildren = Array.from(impactBox.children).filter((ch) => !ch.classList.contains('dt136-impact-head'));
    const rawText = origChildren.map((ch) => (ch.textContent || '')).join(' ').replace(/\s+/g, ' ').trim();
    if (!rawText) return;

    const sig = rawText;
    let cleanHead = impactBox.querySelector('.dt136-impact-head');
    if (cleanHead && cleanHead.dataset.dt136Sig === sig) return;

    // 핵심 수치 파싱
    const partMatch = rawText.match(/참여\s*(\d+\s*\/\s*\d+\s*세대)/);
    const pctMatch = rawText.match(/법적대응\s*찬성\s*(\d+%)/);
    const ratioMatch = rawText.match(/법적대응\s*찬성\s*(\d+\s*\/\s*\d+\s*명)/);

    const partStr = partMatch ? `참여 ${partMatch[1].replace(/\s+/g, ' ')}` : '';
    const pctStr = pctMatch ? pctMatch[1] : '';
    const ratioStr = ratioMatch ? ratioMatch[1].replace(/\s+/g, '') : '';

    // 영향권 문구 간결화 ('수직 N층 영향권' 과밀 문구 정리)
    let scopeStr = '';
    const radiusMatch = rawText.match(/((?:실외|실내)[^법적참여(]*?)(?:\s*\((추정\s*\d+세대)\))?/);
    if (radiusMatch) {
      let s1 = (radiusMatch[1] || '')
        .replace(/[·•]\s*수직\s*\d+층\s*영향권/g, '')
        .replace(/영향권/g, '')
        .replace(/\s*[·•]\s*$/, '')
        .trim();
      const s2 = radiusMatch[2] ? radiusMatch[2].trim() : '';
      scopeStr = [s1, s2].filter(Boolean).join(' · ');
    }
    if (!scopeStr) {
      const estMatch = rawText.match(/추정\s*\d+세대/);
      scopeStr = estMatch ? estMatch[0] : '인근 영향권 집계';
    }

    if (!partStr && !pctStr) return;

    // 원본 텍스트 행(프로그레스 바 제외) 숨김
    let progressEl = null;
    origChildren.forEach((ch) => {
      const ct = (ch.textContent || '').trim();
      if (ct === '') {
        progressEl = ch;
      } else {
        setImp(ch, 'display', 'none');
      }
    });

    if (!cleanHead) {
      cleanHead = document.createElement('div');
      cleanHead.className = 'dt136-impact-head';
      if (progressEl && progressEl.parentElement === impactBox) {
        impactBox.insertBefore(cleanHead, progressEl);
      } else {
        impactBox.insertBefore(cleanHead, impactBox.firstChild);
      }
    }
    cleanHead.dataset.dt136Sig = sig;

    const legalDisplay = pctStr
      ? `법적대응 찬성 ${pctStr}${ratioStr ? ` (${ratioStr})` : ''}`
      : (ratioStr ? `법적대응 찬성 ${ratioStr}` : '');

    cleanHead.innerHTML = [
      '<div class="dt136-impact-top">',
      `  <span class="dt136-part">${escapeHtmlV121(partStr || '참여 집계 중')}</span>`,
      legalDisplay ? `  <span class="dt136-legal-pill">${escapeHtmlV121(legalDisplay)}</span>` : '',
      '</div>',
      `<div class="dt136-scope">📍 ${escapeHtmlV121(scopeStr)}</div>`
    ].join('');
  }

  /* =========================================================================
     0-4. 댓글·답글 입력창 전면 개편 (2단 멀티라인) + 상세 화면 하단 스크롤 가림 완전 해결 (v1.3.0)
          - 멀티라인 입력창 높이에 맞춰 상세 화면 스크롤 영역 하단 여백(스페이서) 자동 확보
          - 고정(fixed/sticky) 댓글창 뒤로 텍스트·마지막 댓글이 가려져 스크롤이 멈추는 현상 원천 차단
          - 화면 최상위 스크롤 컨테이너의 height를 잘못 건드리지 않도록 부모 탐색 가드 추가
     ========================================================================= */
  function ensureCommentUXStyles() {
    const old = document.getElementById('comment-ux-v113-styles');
    if (old) old.remove();
    if (document.getElementById('comment-ux-v130-styles')) return;
    const style = document.createElement('style');
    style.id = 'comment-ux-v130-styles';
    style.textContent = [
      '.comment-textarea-v13 {',
      '  width: 100% !important;',
      '  box-sizing: border-box !important;',
      '  min-height: 60px !important;',
      '  max-height: 136px !important;',
      '  padding: 9px 12px !important;',
      '  border-radius: 12px !important;',
      '  border: 1.5px solid #CBD5E1 !important;',
      '  background: #FFFFFF !important;',
      '  color: #0F172A !important;',
      '  font-size: 15px !important;',
      '  line-height: 1.48 !important;',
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
      '}',
      '#detail-scroll-spacer-v130 {',
      '  display: block !important;',
      '  width: 100% !important;',
      '  flex-shrink: 0 !important;',
      '  pointer-events: none !important;',
      '  background: transparent !important;',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function isSmallComposerWrapperV130(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    const id = (el.id || '').toLowerCase();
    const cls = typeof el.className === 'string' ? el.className.toLowerCase() : '';
    if (id.includes('screen') || cls.includes('screen')) return false;
    const t = el.textContent || '';
    if (t.includes('이웃 댓글') || t.includes('저도 들었어요') || t.includes('법적 대응') || (t.includes('공감') && t.includes('최초 제보'))) return false;
    return true;
  }

  function findComposerBarElementV130(ta) {
    if (!ta) return null;
    let bar = ta.parentElement;
    if (!bar) return null;
    for (let i = 0; i < 3 && bar.parentElement && isSmallComposerWrapperV130(bar.parentElement); i++) {
      const pSt = window.getComputedStyle(bar.parentElement);
      bar = bar.parentElement;
      if (pSt.position === 'fixed' || pSt.position === 'sticky' || pSt.position === 'absolute') break;
    }
    return bar;
  }

  function syncDetailScrollPaddingV130() {
    const visibleTa = Array.from(document.querySelectorAll('textarea.comment-textarea-v13')).find((el) => isVisibleEl(el));
    if (!visibleTa) return;

    const composerBar = findComposerBarElementV130(visibleTa);
    if (!composerBar || !isVisibleEl(composerBar)) return;

    const commentsHead = Array.from(document.querySelectorAll('h1, h2, h3, h4, div, span')).find((el) => {
      if (el.children.length > 1) return false;
      const t = (el.textContent || '').trim();
      return /^이웃\s*댓글/.test(t) && isVisibleEl(el);
    });
    if (!commentsHead) return;

    // 1) 댓글 영역을 감싸는 실제 스크롤 컨테이너 탐색
    let scrollBox = null;
    let screenBox = null;
    let cur = commentsHead.parentElement;
    for (let i = 0; i < 10 && cur && cur !== document.body && cur !== document.documentElement; i++) {
      const st = window.getComputedStyle(cur);
      const oy = st.overflowY || '';
      const id = (cur.id || '').toLowerCase();
      const cls = typeof cur.className === 'string' ? cur.className.toLowerCase() : '';

      if (!scrollBox && (oy === 'auto' || oy === 'scroll')) {
        scrollBox = cur;
      }
      if (!screenBox && (id.includes('screen') || id.includes('detail') || cls.includes('screen') || cur.parentElement === document.body)) {
        screenBox = cur;
      }
      cur = cur.parentElement;
    }

    const targetScroll = scrollBox || screenBox;
    if (!targetScroll) return;

    // 2) flex-column 내부 스크롤 컨테이너가 min-height:0 누락으로 스크롤이 잠기는 현상 방지
    if (targetScroll.parentElement && targetScroll.parentElement !== document.body) {
      const pSt = window.getComputedStyle(targetScroll.parentElement);
      if (pSt.display && pSt.display.includes('flex') && pSt.flexDirection === 'column') {
        setImp(targetScroll, 'min-height', '0');
      }
    }
    setImp(targetScroll, '-webkit-overflow-scrolling', 'touch');

    // 3) 댓글 입력창 높이 측정 및 겹침 여부 판별
    const barRect = composerBar.getBoundingClientRect();
    const scrollRect = targetScroll.getBoundingClientRect();
    const barPos = window.getComputedStyle(composerBar).position || '';
    const barH = Math.ceil(barRect.height || 138);

    const isOverlapping =
      barPos === 'fixed' ||
      barPos === 'sticky' ||
      barPos === 'absolute' ||
      targetScroll.contains(composerBar) ||
      (barRect.top < scrollRect.bottom - 4);

    // 겹치는 경우 입력창 전체 높이 + 여유 56px 확보, 비겹침 시에도 하단 36px 여유 확보
    const neededH = isOverlapping ? Math.max(176, barH + 56) : 36;

    // 4) 실제 콘텐츠 맨 아래(댓글 목록 하단)에 물리 스페이서 배치 → 모든 브라우저에서 확실히 끝까지 스크롤
    let spacer = document.getElementById('detail-scroll-spacer-v130');
    if (!spacer) {
      spacer = document.createElement('div');
      spacer.id = 'detail-scroll-spacer-v130';
    }

    if (targetScroll.contains(composerBar)) {
      // composerBar가 scrollBox 내부에 있는 경우, composerBar 바로 앞에 스페이서 배치
      let directBarChild = composerBar;
      while (directBarChild.parentElement && directBarChild.parentElement !== targetScroll) {
        directBarChild = directBarChild.parentElement;
      }
      if (spacer.parentElement !== targetScroll || spacer.nextSibling !== directBarChild) {
        targetScroll.insertBefore(spacer, directBarChild);
      }
    } else {
      if (spacer.parentElement !== targetScroll || targetScroll.lastElementChild !== spacer) {
        targetScroll.appendChild(spacer);
      }
    }

    const hPx = neededH + 'px';
    setImp(spacer, 'height', hPx);
    setImp(spacer, 'min-height', hPx);

    // 보조: targetScroll 자체 padding-bottom도 최소 여유 확보
    if (isOverlapping) {
      const curPb = parseFloat(window.getComputedStyle(targetScroll).paddingBottom) || 0;
      if (curPb < 24) {
        setImp(targetScroll, 'padding-bottom', '24px');
      }
    }
  }

  function patchCommentInputUX() {
    ensureCommentUXStyles();

    const inputs = document.querySelectorAll('input');
    inputs.forEach((inp) => {
      if (inp.type === 'hidden' || inp.type === 'checkbox' || inp.type === 'radio' || inp.type === 'file') return;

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

      const ta = document.createElement('textarea');
      ta.className = 'comment-textarea-v13';
      ta.rows = 2;
      ta.placeholder = ph || '이 소음에 대한 내 의견 남기기';
      ta.value = inp.value || '';
      inp._linkedTextareaV13 = ta;

      const autoResize = () => {
        ta.style.height = 'auto';
        const nextH = Math.min(136, Math.max(60, ta.scrollHeight));
        ta.style.height = nextH + 'px';
        syncDetailScrollPaddingV130();
      };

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

      setImp(inp, 'display', 'none');

      setImp(row, 'display', 'flex');
      setImp(row, 'flex-direction', 'column');
      setImp(row, 'align-items', 'stretch');
      setImp(row, 'gap', '8px');
      setImp(row, 'height', 'auto');
      setImp(row, 'max-height', 'none');
      setImp(row, 'padding', '9px 12px');
      setImp(row, 'box-sizing', 'border-box');

      // ★ 화면 전체 컨테이너의 height를 망가뜨리지 않도록 소형 입력창 래퍼에만 적용
      if (row.parentElement && isSmallComposerWrapperV130(row.parentElement)) {
        setImp(row.parentElement, 'height', 'auto');
        setImp(row.parentElement, 'max-height', 'none');
      }

      const actionRow = document.createElement('div');
      actionRow.className = 'comment-action-row-v13';

      const leftGroup = document.createElement('div');
      leftGroup.style.cssText = 'display:flex; align-items:center; gap:8px;';

      if (opposeBtn) {
        setImp(opposeBtn, 'padding', '7px 12px');
        setImp(opposeBtn, 'font-size', '13.5px');
        setImp(opposeBtn, 'min-height', '34px');
        setImp(opposeBtn, 'white-space', 'nowrap');
        leftGroup.appendChild(opposeBtn);
      }

      actionRow.appendChild(leftGroup);

      if (submitBtn) {
        setImp(submitBtn, 'padding', '7px 20px');
        setImp(submitBtn, 'font-size', '14px');
        setImp(submitBtn, 'font-weight', '700');
        setImp(submitBtn, 'min-height', '34px');
        setImp(submitBtn, 'white-space', 'nowrap');
        actionRow.appendChild(submitBtn);
      }

      row.insertBefore(ta, row.firstChild);
      row.appendChild(actionRow);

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

    syncDetailScrollPaddingV130();
  }

  /* =========================================================================
     0-5. 변호사 탭 타이틀('소음 해결 변호사') + 변호사 전용 맵 v1.2.4 전면 개편
          - 상단 드롭다운에서 수임 전 변호사명 노출 제거 (관할 구역만 표시)
          - 지도 이동 시 구버전 소음카드 깜빡임 버그 원천 차단 (CSS 즉시 숨김 + 0ms 트랙 옵저버)
          - '호수 비공개' 문구 완전 제거 (층수만 깔끔하게 표시)
          - 하단 소음카드 공간 꽉 채우기: 신뢰지수 계산 내역 + 임계치 참여 사용자 목록 배치
          - 수임 상태 동기화: 수임 가능 / 본건 수임 중 / 수임 중 (버튼 줄바꿈 깨짐 수정)
          - 사건 상세 분석 모달: 증언 요약 제거 → 24시간 소음 패턴 막대 그래프 삽입
     ========================================================================= */
  function loadLocalClaims() {
    try {
      return JSON.parse(localStorage.getItem(CLAIM_LOC_KEY) || '{}');
    } catch (e) {
      return {};
    }
  }

  const REVIEW_LOC_KEY = '53db_lawyer_reviews_v1';

  function saveLocalClaim(key, lawyerId, extra) {
    if (!key) return;
    try {
      const map = loadLocalClaims();
      const prev = map[key] || {};
      map[key] = Object.assign({}, prev, {
        lawyerId: lawyerId || prev.lawyerId || 'me',
        ts: prev.ts || Date.now()
      }, extra || {});
      localStorage.setItem(CLAIM_LOC_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function loadLocalReviews() {
    try {
      return JSON.parse(localStorage.getItem(REVIEW_LOC_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }

  function saveLocalReview(reviewObj) {
    try {
      const arr = loadLocalReviews();
      const idx = arr.findIndex((r) => r.id === reviewObj.id);
      if (idx >= 0) arr[idx] = reviewObj;
      else arr.unshift(reviewObj);
      localStorage.setItem(REVIEW_LOC_KEY, JSON.stringify(arr));
    } catch (e) {}
  }

  function getCurrentLawyerIdentity(screenRoot) {
    const st = getAppState();
    let id = '';
    if (st) {
      id = st.selectedLawyerId || st.currentLawyerId || st.lawyerId || '';
    }
    if (!id && screenRoot) {
      const sel = screenRoot.querySelector('select');
      if (sel && sel.value) id = String(sel.value);
    }
    if (!id) {
      try {
        if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
          id = firebase.auth().currentUser.uid;
        }
      } catch (e) {}
    }
    return String(id || 'local_lawyer');
  }

  function stripHoPrivate(str) {
    return String(str || '')
      .replace(/\s*[·•,\/]\s*호수\s*비공개/g, '')
      .replace(/\(\s*호수\s*비공개\s*\)/g, '')
      .replace(/호수\s*비공개/g, '')
      .replace(/\(\s*\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function ensureLawyerMapV124Styles() {
    const old1 = document.getElementById('lawyer-map-v121-styles');
    if (old1) old1.remove();
    const old2 = document.getElementById('lawyer-map-v124-styles');
    if (old2) old2.remove();
    if (document.getElementById('lawyer-map-b134-styles')) return;

    const style = document.createElement('style');
    style.id = 'lawyer-map-b134-styles';
    style.textContent = [
      '#screen-lawyer-map:not([hidden]), .lm121-screen-fixed:not([hidden]):not(.hidden) {',
      '  display: flex !important;',
      '  flex-direction: column !important;',
      '  height: 100dvh !important;',
      '  max-height: 100dvh !important;',
      '  overflow: hidden !important;',
      '  box-sizing: border-box !important;',
      '}',
      '#screen-lawyer-map[hidden], .lm121-screen-fixed[hidden], .lm121-screen-fixed.hidden {',
      '  display: none !important;',
      '}',
      /* A안: 지도를 화면의 65~70%까지 크게 확보하고 하단 공백 완전 제거 */
      '#screen-lawyer-map .lmap-area, .lm121-map-flex {',
      '  flex: 1 1 auto !important;',
      '  min-height: 300px !important;',
      '  height: auto !important;',
      '  max-height: none !important;',
      '  position: relative !important;',
      '}',
      '#screen-lawyer-map #lawyer-kakao-map {',
      '  width: 100% !important;',
      '  height: 100% !important;',
      '  min-height: 300px !important;',
      '  touch-action: none !important;',
      '}',
      '#screen-lawyer-map .lmap-bottom-sheet, .lm121-bottom-panel {',
      '  flex: 0 0 auto !important;',
      '  height: auto !important;',
      '  min-height: 0 !important;',
      '  max-height: none !important;',
      '  overflow: visible !important;',
      '  padding-top: 8px !important;',
      '  padding-bottom: max(12px, env(safe-area-inset-bottom)) !important;',
      '  background: #FFFFFF !important;',
      '  box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.08) !important;',
      '  z-index: 15 !important;',
      '}',
      '#screen-lawyer-map #lmap-case-panel, .lm121-track {',
      '  display: flex !important;',
      '  flex-direction: row !important;',
      '  flex-wrap: nowrap !important;',
      '  width: 100% !important;',
      '  overflow-x: hidden !important;',
      '  overflow-y: hidden !important;',
      '  gap: 10px !important;',
      '  padding: 4px 12px 6px 12px !important;',
      '  margin: 0 !important;',
      '  box-sizing: border-box !important;',
      '  scrollbar-width: none !important;',
      '}',
      '#screen-lawyer-map #lmap-case-panel.lm121-multi, .lm121-track.lm121-multi {',
      '  overflow-x: auto !important;',
      '  scroll-snap-type: x mandatory !important;',
      '  -webkit-overflow-scrolling: touch !important;',
      '  touch-action: pan-x !important;',
      '}',
      '#screen-lawyer-map #lmap-case-panel::-webkit-scrollbar, .lm121-track::-webkit-scrollbar { display: none !important; }',
      '.lm121-track > :not(.lm121-card-shell):not(.lm141-empty) {',
      '  display: none !important;',
      '}',
      '.lm141-empty {',
      '  width: 100%; padding: 20px 14px; text-align: center; background: #F8FAFC;',
      '  border: 1px dashed #CBD5E1; border-radius: 14px; color: #64748B;',
      '  font-size: 13.5px; font-weight: 700; line-height: 1.5; box-sizing: border-box;',
      '}',
      '.lm121-card-shell > :not(.lm121-compact) {',
      '  display: none !important;',
      '}',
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
      '  flex: 0 0 92% !important;',
      '  width: 92% !important;',
      '  min-width: 92% !important;',
      '  max-width: 92% !important;',
      '}',
      /* 슬림 카드 1장 (딥 네이비·뉴트럴 슬레이트 톤) */
      '.lm121-compact {',
      '  width: 100%;',
      '  background: #FFFFFF;',
      '  border: 1.5px solid #E2E8F0;',
      '  border-radius: 16px;',
      '  padding: 12px 14px 11px 14px;',
      '  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.07);',
      '  cursor: pointer;',
      '  box-sizing: border-box;',
      '  transition: transform 0.14s ease;',
      '  user-select: none;',
      '  -webkit-tap-highlight-color: transparent;',
      '}',
      '.lm121-compact:active { transform: scale(0.99); }',
      '.lm121-row1 {',
      '  display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 5px;',
      '}',
      '.lm121-badge-wrap { display: flex; align-items: center; gap: 6px; min-width: 0; }',
      '@keyframes lm151BeaconPulse {',
      '  0% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.72), 0 0 8px rgba(220, 38, 38, 0.85); opacity: 1; }',
      '  65% { box-shadow: 0 0 0 7px rgba(220, 38, 38, 0), 0 0 10px rgba(220, 38, 38, 0.5); opacity: 0.92; }',
      '  100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0), 0 0 8px rgba(220, 38, 38, 0.85); opacity: 1; }',
      '}',
      '.lm151-beacon-dot {',
      '  display: inline-block; width: 9px; height: 9px; border-radius: 50%;',
      '  background: #DC2626; flex-shrink: 0; margin-right: 5px;',
      '  animation: lm151BeaconPulse 1.55s ease-out infinite;',
      '}',
      '.lm151-status-dot {',
      '  display: inline-block; width: 7px; height: 7px; border-radius: 50%;',
      '  flex-shrink: 0; margin-right: 5px;',
      '}',
      '.lm121-badge {',
      '  display: inline-flex; align-items: center; font-size: 13px; font-weight: 800;',
      '  padding: 0; border-radius: 0; background: transparent; border: none;',
      '  white-space: nowrap; letter-spacing: -0.02em; pointer-events: none;',
      '}',
      '.lm121-badge.avail { color: #DC2626; }',
      '.lm121-badge.prog { color: #D97706; }',
      '.lm121-badge.mine { color: #1E3A8A; }',
      '.lm121-badge.other { color: #1E3A8A; }',
      '.lm121-badge.closed { color: #1E3A8A; }',
      '.lm121-dong {',
      '  font-size: 13px; font-weight: 700; color: #475569; white-space: nowrap;',
      '  overflow: hidden; text-overflow: ellipsis;',
      '}',
      '.lm121-more-hint {',
      '  font-size: 12.5px; font-weight: 800; color: #1E3A8A; white-space: nowrap; flex-shrink: 0;',
      '}',
      '.lm121-main {',
      '  display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 2px;',
      '}',
      '.lm121-title {',
      '  font-size: 19px; font-weight: 900; color: #0F172A; letter-spacing: -0.03em;',
      '  line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;',
      '}',
      '.lm121-loc {',
      '  font-size: 13.5px; font-weight: 600; color: #64748B; margin-bottom: 9px;',
      '  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; letter-spacing: -0.02em;',
      '}',
      '.lm121-metrics {',
      '  display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;',
      '}',
      '.lm121-metric-box {',
      '  background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 11px;',
      '  padding: 7px 5px; text-align: center; box-sizing: border-box;',
      '}',
      '.lm121-metric-lbl {',
      '  font-size: 11.5px; font-weight: 600; color: #64748B; margin-bottom: 2px; white-space: nowrap;',
      '}',
      '.lm121-metric-val {',
      '  font-size: 15.5px; font-weight: 900; color: #0F172A; font-variant-numeric: tabular-nums;',
      '  white-space: nowrap; letter-spacing: -0.02em;',
      '}',
      '.lm121-metric-val.purple { color: #1E3A8A; }',
      '.lm121-metric-val.navy { color: #0F172A; }',
      /* 사건 상세 분석 모달 (딥 네이비 브랜드 톤) */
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
      '  background: linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%);',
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
      '  font-size: 12.5px; font-weight: 800; color: #1E3A8A; margin-bottom: 5px;',
      '  display: flex; justify-content: space-between; align-items: center;',
      '}',
      '.lm121-info-txt {',
      '  font-size: 14px; font-weight: 600; color: #1E293B; line-height: 1.5; word-break: keep-all;',
      '}',
      /* 24시간 소음 패턴 막대 그래프 — 심각도 기반 컬러 규칙 (보라색 제거) */
      '.lm124-chart-bars {',
      '  display: grid; grid-template-columns: repeat(24, 1fr); align-items: end; gap: 2px;',
      '  height: 76px; padding: 8px 4px 4px 4px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px;',
      '}',
      '.lm124-bar-col {',
      '  height: 100%; display: flex; flex-direction: column-reverse; align-items: stretch; justify-content: flex-start; gap: 2px;',
      '}',
      '.lm124-bar-empty {',
      '  width: 100%; height: 3px; border-radius: 2px; background: #E2E8F0; flex-shrink: 0;',
      '}',
      '.lm135-cell {',
      '  width: 100%; border-radius: 2px; flex-shrink: 0; transition: height 0.2s;',
      '}',
      '.lm135-cell.sev-high { background: #DC2626; }',
      '.lm135-cell.sev-mid { background: #D97706; }',
      '.lm135-cell.sev-low { background: #1E3A8A; }',
      '.lm124-chart-axis {',
      '  display: flex; justify-content: space-between; font-size: 11px; font-weight: 600; color: #64748B; margin-top: 4px; padding: 0 2px;',
      '}',
      '.lm134-chart-legend {',
      '  display: flex; align-items: center; justify-content: flex-end; gap: 10px; margin-top: 7px;',
      '  font-size: 11px; font-weight: 700; color: #475569;',
      '}',
      '.lm134-leg-item { display: inline-flex; align-items: center; gap: 4px; }',
      '.lm134-leg-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }',
      '.lm121-modal-actions {',
      '  display: flex; gap: 8px; margin-top: 14px;',
      '}',
      '.lm121-btn-spot {',
      '  flex: 1; height: 48px; border-radius: 13px; border: 1.5px solid #CBD5E1;',
      '  background: #FFFFFF; color: #1E293B; font-size: 15px; font-weight: 800; cursor: pointer;',
      '  white-space: nowrap;',
      '}',
      '.lm121-btn-accept {',
      '  flex: 1.5; height: 48px; border-radius: 13px; border: none;',
      '  background: #1E3A8A; color: #FFFFFF; font-size: 15px; font-weight: 800; cursor: pointer;',
      '  box-shadow: 0 6px 16px rgba(30, 58, 138, 0.24); white-space: nowrap;',
      '}',
      '.lm121-btn-accept.mine {',
      '  background: #0F766E; box-shadow: none; cursor: pointer;',
      '}',
      '.lm121-btn-accept.other {',
      '  background: #94A3B8; box-shadow: none; cursor: not-allowed;',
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

  function findMatchingPostForLawyerCard(data) {
    const st = getAppState();
    if (!st || !Array.isArray(st.posts) || st.posts.length === 0) return null;

    const cleanLoc = (data.location || '').replace(/\([^)]*\)/g, '').trim();
    const titleWord = (data.title || '').split(/[·•]/)[0].trim();

    let best = null;
    let bestScore = -1;
    st.posts.forEach((p) => {
      let sc = 0;
      if (cleanLoc && p.bldgName && cleanLoc.includes(p.bldgName)) sc += 5;
      if (data.dong && p.adminDong && p.adminDong.includes(data.dong)) sc += 3;
      if (titleWord && ((p.category && p.category.includes(titleWord)) || (p.title && p.title.includes(titleWord)))) sc += 3;
      if (sc > bestScore) {
        bestScore = sc;
        best = p;
      }
    });
    return bestScore > 0 ? best : (st.posts.length === 1 ? st.posts[0] : null);
  }

  function classifyEventSeverityB135(text, hour, whoLevel, isMainReport) {
    const t = String(text || '');
    const isNight = (typeof hour === 'number') && (hour >= 22 || hour <= 5);
    const hasExtremeKw = /쇳덩이|아령|철렁|수면|잠들|잠을|미치|폭발|굉음|극심|고통|괴로|노이로제|처벌|던지|심각|불안/.test(t);
    const hasModerateKw = /심하|시끄|울림|쿵|반복|스트레스|계속|발망치|진동|불편|신경|경고|신고|거슬/.test(t);
    const hasMildKw = /조금|약간|가끔|살짝|반응이|정도|그냥|괜찮|들려요|들립/.test(t);

    if (hasExtremeKw) return 3; // 극심한 피해·고통 호소 → 레드
    if (isMainReport && Number(whoLevel || 0) >= 4 && isNight) return 3;
    if (hasMildKw && !hasExtremeKw) {
      return isNight ? 2 : 1; // 반응이 좀 심하다/가벼운 언급 → 앰버(심야) 또는 딥 네이비(주간)
    }
    if (hasModerateKw) return 2; // 중간 강도 불편·주의 → 앰버
    if (isMainReport && Number(whoLevel || 0) >= 3) return 2;
    return 1; // 일반·경미 감지 → 딥 네이비
  }

  function formatHourLabelB136(h) {
    if (typeof formatKoreanHour === 'function') {
      try { return formatKoreanHour(h); } catch (e) {}
    }
    const hh = Number(h);
    if (Number.isNaN(hh) || hh < 0 || hh > 23) return '시간 미정';
    const p2 = String(hh).padStart(2, '0');
    if (hh <= 5) return `새벽 ${p2}시`;
    if (hh <= 11) return `오전 ${p2}시`;
    if (hh <= 17) return `오후 ${p2}시`;
    if (hh <= 21) return `저녁 ${p2}시`;
    return `심야 ${p2}시`;
  }

  function buildHourlyCounts(post, patternStr) {
    // ★ b136 확정 규칙: 24시간 패턴은 '공감' 완전 제외 — 텍스트 기록(최초 제보 + 이웃 댓글)만 1건 = 1칸 누적
    const hourStacks = Array.from({ length: 24 }, () => []);
    const counts = new Array(24).fill(0);
    let total = 0;

    const mainText = post ? String(post.content || post.title || '') : '';
    const mainWho = post ? Number(post.whoLevel || 0) : 0;
    let peakHourFromMetrics = -1;

    if (post) {
      try {
        if (typeof computePostMetrics === 'function') {
          const m = computePostMetrics(post);
          if (m && typeof m.peakHour === 'number') peakHourFromMetrics = m.peakHour;
        }
      } catch (e) {}

      let mainHour = (typeof post.hour === 'number' && post.hour >= 0 && post.hour < 24)
        ? post.hour
        : (peakHourFromMetrics >= 0 ? peakHourFromMetrics : -1);

      if (mainHour < 0 && patternStr) {
        const hm = patternStr.match(/(새벽|오전|오후|밤|저녁|심야)?\s*(\d{1,2})\s*시/);
        if (hm) {
          let h = parseInt(hm[2], 10);
          if ((hm[1] === '오후' || hm[1] === '밤' || hm[1] === '저녁') && h < 12) h += 12;
          if (hm[1] === '새벽' && h === 12) h = 0;
          if (h >= 0 && h < 24) mainHour = h;
        }
      }

      // 1) 최초 소음 제보 1건 개별 심각도 분석
      if (mainHour >= 0) {
        hourStacks[mainHour].push(classifyEventSeverityB135(mainText, mainHour, mainWho, true));
      }

      // 2) 이웃 댓글·답글 각 1건씩 개별 심각도 분석 (반대의견 제외, 공감 버튼 완전 제외)
      if (Array.isArray(post.comments)) {
        post.comments.forEach((c) => {
          if (!c || c.isOppose || c.isOpposite || !isRecordLocalPatchV113(c, post)) return;
          const txt = String(c.text || c.content || '');
          const m = txt.match(/(새벽|오전|오후|밤|저녁|심야)?\s*(\d{1,2})\s*시/);
          let detectedHour = -1;
          if (m) {
            let h = parseInt(m[2], 10);
            if (m[1] === '오후' || m[1] === '밤' || m[1] === '저녁') {
              if (h < 12) h += 12;
            } else if (m[1] === '새벽' && h === 12) {
              h = 0;
            }
            if (h >= 0 && h < 24) detectedHour = h;
          } else if (/낮에|점심|오후/.test(txt)) {
            detectedHour = 14;
          } else if (/새벽/.test(txt)) {
            detectedHour = mainHour >= 0 ? mainHour : 2;
          } else if (/밤에|야간/.test(txt)) {
            detectedHour = 23;
          } else if (mainHour >= 0) {
            detectedHour = mainHour;
          }

          if (detectedHour >= 0) {
            const sev = classifyEventSeverityB135(txt, detectedHour, 0, false);
            hourStacks[detectedHour].push(sev);
          }
        });
      }
    }

    // 3) post 객체가 없는 경우에만 패턴 문자열에서 최소 1건 폴백 복원
    const preSum = hourStacks.reduce((acc, arr) => acc + arr.length, 0);
    if (preSum === 0 && patternStr) {
      const hMatch = patternStr.match(/(새벽|오전|오후|밤|저녁|심야)?\s*(\d{1,2})\s*시/);
      if (hMatch) {
        let h = parseInt(hMatch[2], 10);
        if ((hMatch[1] === '오후' || hMatch[1] === '밤' || hMatch[1] === '저녁') && h < 12) h += 12;
        if (hMatch[1] === '새벽' && h === 12) h = 0;
        if (h >= 0 && h < 24) {
          hourStacks[h].push((h >= 22 || h <= 5) ? 3 : 1);
        }
      }
    }

    // 4) 바닥부터 심각(레드) → 주의(앰버) → 일반(딥네이비) 순 정렬 + 최다 집중 시간대 산출
    let peakHour = -1;
    let peakCount = 0;
    for (let h = 0; h < 24; h++) {
      hourStacks[h].sort((a, b) => b - a);
      counts[h] = hourStacks[h].length;
      total += counts[h];
      if (counts[h] > peakCount) {
        peakCount = counts[h];
        peakHour = h;
      }
    }

    const dayPrefix = (post && post.day) ? `${post.day} · ` : '';
    const peakLabel = peakHour >= 0
      ? `${dayPrefix}${formatHourLabelB136(peakHour)} (${peakCount}건)`
      : '기록 집계 중';

    return { counts, hourStacks, total, peakHour, peakCount, peakLabel };
  }

function buildNriBreakdown(post, nriVal) {
    const score = parseInt(String(nriVal || '0').replace(/[^0-9]/g, ''), 10) || 0;
    if (post && typeof computePostMetrics === 'function') {
      try {
        const m = computePostMetrics(post);
        if (m) {
          const shock = m.sPhys ?? m.shockScore ?? m.kShock ?? Math.round(score * 0.30);
          const night = m.sNight ?? m.nightScore ?? m.kNight ?? Math.round(score * 0.25);
          const repeat = m.sRep ?? m.repeatScore ?? m.kRepeat ?? Math.round(score * 0.25);
          const neighbor = m.sPeer ?? m.neighborScore ?? m.kNeighbor ?? Math.max(0, score - shock - night - repeat);
          return { shock, night, repeat, neighbor };
        }
      } catch (e) {}
    }
    const shock = Math.round(score * 0.30);
    const night = Math.round(score * 0.25);
    const repeat = Math.round(score * 0.25);
    const neighbor = Math.max(0, score - shock - night - repeat);
    return { shock, night, repeat, neighbor };
  }

  function buildParticipantList(post, partVal, legalFull) {
    const users = [];
    const seen = new Set();

    const addUser = (name, agree) => {
      const clean = String(name || '').trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      users.push({ name: clean, agree: !!agree });
    };

    if (post) {
      if (post.authorName || post.nickname) {
        addUser(post.authorName || post.nickname, true);
      } else {
        addUser('최초 제보자', true);
      }
      if (Array.isArray(post.comments)) {
        post.comments.forEach((c, idx) => {
          if (!isRecordLocalPatchV113(c, post)) return;
          if (post.authorAccountId && c.actorId && String(c.actorId) === String(post.authorAccountId)) return;
          const nm = c.author || c.authorName || c.nickname || c.user || `참여 이웃 ${idx + 1}`;
          addUser(nm, !c.isOppose && !c.isOpposite);
        });
      }
      if (Array.isArray(post.empathyUsers)) {
        post.empathyUsers.forEach((u, idx) => {
          const nm = typeof u === 'string' ? `공감 이웃 ${idx + 1}` : (u.nickname || u.name || `공감 이웃 ${idx + 1}`);
          addUser(nm, false);
        });
      }
    }

    const partNumMatch = String(partVal || '').match(/^(\d+)/);
    const targetCnt = partNumMatch ? parseInt(partNumMatch[1], 10) : 0;
    const agreeMatch = String(legalFull || '').match(/\((\d+)명\)/);
    const agreeCnt = agreeMatch ? parseInt(agreeMatch[1], 10) : 0;

    while (users.length < targetCnt) {
      const idx = users.length + 1;
      addUser(`참여 세대 ${idx}`, idx <= agreeCnt);
    }

    return users.slice(0, 8);
  }

  function parseLawyerCardData(cardEl, screenRoot) {
    const rawLines = (cardEl.innerText || cardEl.textContent || '')
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const fullText = rawLines.join(' ');

    // 동네명 추출
    let dong = '';
    const dongMatch = fullText.match(/([가-힣0-9]+(?:동|읍|면|가))\b/);
    if (dongMatch) dong = dongMatch[1];

    // 소음 제목 · dB 추출
    let title = '';
    const titleLine = rawLines.find((l) => /\d+\s*dB/i.test(l) && !l.includes('신뢰지수') && l.length <= 40);
    if (titleLine) {
      title = titleLine;
    } else {
      title = rawLines.find((l) => l.includes('·') && !l.includes('임계치') && !l.includes('발생 패턴') && !l.includes('건물 정보') && l.length <= 36) || '소음 피해 사건';
    }

    // 위치/건물명 추출 ('호수 비공개' 완전 제거, 층수만 유지)
    let location = '';
    const locLine = rawLines.find((l) => l.includes('호수 비공개') || (l.includes('층') && !l.includes('건물 정보') && !l.includes('준공')));
    if (locLine) {
      location = stripHoPrivate(locLine);
    }

    // 핵심 지표 3종 추출
    const nriMatch = fullText.match(/신뢰지수\s*([0-9]+\s*(?:점|%))/);
    const partMatch = fullText.match(/참여\s*\/?\s*임계치?\s*([0-9]+\s*\/\s*[0-9]+\s*세대?)/);
    const legalMatch = fullText.match(/법적\s*대응\s*찬성\s*([0-9]+%(?:\s*\([0-9]+명\))?)/);

    const nriVal = nriMatch ? nriMatch[1].replace(/\s+/g, '') : '-';
    const partVal = partMatch ? partMatch[1].replace(/\s+/g, '') : '-';
    const legalFull = legalMatch ? legalMatch[1].trim() : '-';
    const legalShort = legalFull.replace(/\s*\([^)]*\)/, '').trim();

    // 상세 정보 (발생 패턴, 건물 정보)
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

    // 원본 버튼 참조 보관
    const origBtns = Array.from(cardEl.querySelectorAll('button')).filter((b) => !b.closest('.lm121-compact'));
    const viewSpotBtn = origBtns.find((b) => (b.textContent || '').includes('현장'));
    const acceptBtn = origBtns.find((b) => {
      const t = (b.textContent || '').trim();
      return b !== viewSpotBtn && (t.includes('수임') || t.includes('검토') || t.includes('선점') || t.includes('대응') || t.length >= 3);
    });

    const matchedPost = findMatchingPostForLawyerCard({ title, location, dong });
    const caseKey = matchedPost ? String(matchedPost.id) : `${dong}_${title}_${location}`;
    const myLawyerId = getCurrentLawyerIdentity(screenRoot);

    // 수임 상태 판별 (본건 수임 중 / 타 변호사 수임 중 / 수임 가능 / 충족 진행 중)
    const badgeLine = rawLines.find((l) => l.includes('임계치') || l.includes('수임') || l.includes('충족 진행')) || '';
    const cleanBadgeLine = badgeLine.replace(/현장\s*보기/g, '').trim();

    const localClaims = loadLocalClaims();
    const localClaim = localClaims[caseKey] || null;

let claimedBy = null;
    const curUid = (getActiveAuthAccountV131().uid || '');
    const retainedOwner = matchedPost && matchedPost.retainedBy
      ? String(matchedPost.retainedBy.id || matchedPost.retainedBy.ownerUid || '')
      : '';
    if (matchedPost && (retainedOwner || matchedPost.claimedBy || matchedPost.lawyerId || matchedPost.claimedLawyerId || matchedPost.status === 'claimed')) {
      const rawClaimer = String(retainedOwner || matchedPost.claimedBy || matchedPost.lawyerId || matchedPost.claimedLawyerId || 'other_lawyer');
      const isMeByRetained = !!(matchedPost.retainedBy && curUid && String(matchedPost.retainedBy.ownerUid || '') === curUid);
      claimedBy = isMeByRetained ? myLawyerId : rawClaimer;
    } else if (localClaim) {
      claimedBy = String(localClaim.lawyerId);
    } else if (cleanBadgeLine.includes('수임 완료') || cleanBadgeLine.includes('수임 중') || (acceptBtn && acceptBtn.disabled && (acceptBtn.textContent || '').includes('수임'))) {
      claimedBy = 'other_lawyer';
    }

    let claimState = 'avail'; // 'avail' | 'mine' | 'other' | 'prog'
    let shortBadge = '★ 수임 가능';
    let fullBadge = '★ 임계치 달성 (수임 가능)';

    const isCaseClosed = !!(
      (matchedPost && (matchedPost.caseClosed === true || matchedPost.status === 'closed')) ||
      (localClaim && localClaim.closed === true)
    );

    if (isCaseClosed) {
      claimState = 'closed';
      shortBadge = '✓ 수임 종료';
      fullBadge = '✓ 수임 종료 (사건 완료)';
    } else if (claimedBy) {
      if (claimedBy === myLawyerId || claimedBy === 'me') {
        claimState = 'mine';
        shortBadge = '● 본건 수임 중';
        fullBadge = '● 본건 수임 중';
      } else {
        claimState = 'other';
        shortBadge = '● 수임 중';
        fullBadge = '● 타 변호사 수임 중';
      }
    } else {
      const nriNum = parseInt(String(nriVal || '0').replace(/[^0-9]/g, ''), 10) || 0;
      if (nriNum >= 90) {
        claimState = 'avail';
        shortBadge = '★ 수임 가능';
        fullBadge = '★ 임계치 도달 (수임 가능)';
      } else {
        claimState = 'prog';
        shortBadge = '● 임계치 근접';
        fullBadge = '● 임계치 근접 (90점 도달 시 수임 가능)';
      }
    }

    const hourly = buildHourlyCounts(matchedPost, pattern);
    const nriBreakdown = buildNriBreakdown(matchedPost, nriVal);
    const participants = buildParticipantList(matchedPost, partVal, legalFull);

    // 실시간 이웃 집계 4종 산출 (참여 / 공감 / 댓글 / 법적찬성)
    let cntPart = 0;
    let cntEmpathy = 0;
    let cntComment = 0;
    const partNumM = String(partVal || '').match(/^(\d+)/);
    if (partNumM) cntPart = parseInt(partNumM[1], 10);
    if (matchedPost) {
try {
        if (typeof computePostMetrics === 'function') {
          const m = computePostMetrics(matchedPost);
          if (m) {
            if (typeof m.uniqueCnt === 'number') cntPart = Math.max(cntPart, m.uniqueCnt);
            if (typeof m.empCount === 'number') cntEmpathy = m.empCount;
            else if (typeof m.empathyCnt === 'number') cntEmpathy = m.empathyCnt;
            else if (typeof m.heardCnt === 'number') cntEmpathy = m.heardCnt;
          }
        }
      } catch (e) {}
      if (!cntEmpathy) {
        if (typeof matchedPost.empathyCount === 'number') cntEmpathy = matchedPost.empathyCount;
        else if (Array.isArray(matchedPost.empathyRecords)) cntEmpathy = matchedPost.empathyRecords.length;
        else if (Array.isArray(matchedPost.empathyUsers)) cntEmpathy = matchedPost.empathyUsers.length;
        else if (Array.isArray(matchedPost.heardUsers)) cntEmpathy = matchedPost.heardUsers.length;
        else if (typeof matchedPost.likes === 'number') cntEmpathy = matchedPost.likes;
        else if (typeof matchedPost.empathy === 'number') cntEmpathy = matchedPost.empathy;
      }
      if (Array.isArray(matchedPost.comments)) {
        cntComment = matchedPost.comments.filter((c) => c && !c.isOppose && !c.isOpposite && isRecordLocalPatchV113(c, matchedPost)).length;
      }
    }
    const liveStats = {
      cntPart: cntPart || 0,
      cntEmpathy: cntEmpathy || 0,
      cntComment: cntComment || 0,
      pctLegal: legalShort || '0%'
    };

    return {
      caseKey, myLawyerId, claimState,
      fullBadge, shortBadge, dong, title, location,
      nriVal, partVal, legalFull, legalShort,
      pattern, bldgInfo,
      hourly, nriBreakdown, participants, liveStats,
      viewSpotBtn, acceptBtn
    };
  }

  function render24HourChartHtml(hourly) {
    const hourStacks = (hourly && Array.isArray(hourly.hourStacks))
      ? hourly.hourStacks
      : Array.from({ length: 24 }, () => []);

    const maxStack = Math.max(4, ...hourStacks.map((arr) => arr.length));
    const cellH = Math.min(13, Math.max(4, Math.floor((64 - (maxStack - 1) * 2) / maxStack)));
    const sevCls = { 3: 'sev-high', 2: 'sev-mid', 1: 'sev-low' };

    const cols = hourStacks.map((stack, h) => {
      if (!stack || stack.length === 0) {
        return `<div class="lm124-bar-col" title="${h}시: 0건"><div class="lm124-bar-empty"></div></div>`;
      }
      let cHigh = 0, cMid = 0, cLow = 0;
      const cellsHtml = stack.map((sev) => {
        if (sev === 3) cHigh++;
        else if (sev === 2) cMid++;
        else cLow++;
        const cls = sevCls[sev] || 'sev-low';
        return `<div class="lm135-cell ${cls}" style="height:${cellH}px;"></div>`;
      }).join('');

      const tipParts = [];
      if (cHigh) tipParts.push(`심각 ${cHigh}`);
      if (cMid) tipParts.push(`주의 ${cMid}`);
      if (cLow) tipParts.push(`일반 ${cLow}`);
      const tip = `${h}시: 총 ${stack.length}건 (${tipParts.join(' · ')})`;

      return `<div class="lm124-bar-col" title="${tip}">${cellsHtml}</div>`;
    }).join('');

    return [
      `<div class="lm124-chart-bars">${cols}</div>`,
      '<div class="lm124-chart-axis"><span>0시</span><span>6시</span><span>12시</span><span>18시</span><span>23시</span></div>',
      '<div class="lm134-chart-legend">',
      '  <span class="lm134-leg-item"><span class="lm134-leg-dot" style="background:#DC2626;"></span>심각·고통</span>',
      '  <span class="lm134-leg-item"><span class="lm134-leg-dot" style="background:#D97706;"></span>주의·불편</span>',
      '  <span class="lm134-leg-item"><span class="lm134-leg-dot" style="background:#1E3A8A;"></span>일반 감지</span>',
      '</div>',
      '<div class="lm136-chart-note">※ 단순 공감 제외 · 제보·댓글 텍스트 분석 기준 (1건=1칸)</div>'
    ].join('');
  }

  function openLawyerCaseModalV124(data, onClaimUpdated) {
    const existing = document.getElementById('modal-lawyer-case-v121');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'modal-lawyer-case-v121';
    overlay.className = 'lm121-modal-overlay';

    let acceptLabel = '이 사건 수임하기';
    let acceptCls = 'lm121-btn-accept';
    let acceptDisabled = false;

    if (data.claimState === 'closed') {
      acceptLabel = '수임 종료 완료';
      acceptCls = 'lm121-btn-accept other';
      acceptDisabled = true;
    } else if (data.claimState === 'mine') {
      acceptLabel = '수임 종료 처리';
      acceptCls = 'lm121-btn-accept mine';
      acceptDisabled = false;
    } else if (data.claimState === 'other') {
      acceptLabel = '수임 중';
      acceptCls = 'lm121-btn-accept other';
      acceptDisabled = true;
    } else if (data.claimState === 'prog') {
      acceptLabel = '90점 도달 시 수임 가능';
      acceptCls = 'lm121-btn-accept other';
      acceptDisabled = true;
    }

    const totalReports = data.hourly ? data.hourly.total : 0;

    overlay.innerHTML = [
      '<div class="lm121-modal-sheet">',
      '  <div class="lm121-modal-hero">',
      '    <button type="button" class="lm121-modal-close" id="lm121-close-btn" aria-label="닫기">✕</button>',
      `    <div style="display:inline-block; font-size:12px; font-weight:800; background:rgba(255,255,255,0.16); color:#FFFFFF; padding:4px 10px; border-radius:999px; margin-bottom:10px;">${escapeHtmlV121(data.fullBadge)}</div>`,
      `    <div style="font-size:22px; font-weight:900; letter-spacing:-0.03em; line-height:1.25; margin-bottom:4px;">${escapeHtmlV121(data.title)}</div>`,
      `    <div style="font-size:14px; font-weight:600; color:#CBD5E1;">${data.dong ? escapeHtmlV121(data.dong) + ' · ' : ''}${escapeHtmlV121(data.location || '위치 상세 확인')}</div>`,
      '  </div>',
      '  <div class="lm121-modal-body" style="padding:13px 14px 16px 14px;">',
      (() => {
        const scoreNum = Math.min(100, Math.max(0, parseInt(String(data.nriVal || '0').replace(/[^0-9]/g, ''), 10) || 0));
        const stage = getNRIStageInfo(scoreNum);
        const markerLeft = Math.max(4, Math.min(96, scoreNum));
        const nb = data.nriBreakdown || { shock: 0, night: 0, repeat: 0, neighbor: 0 };
        const ls = data.liveStats || { cntPart: 0, cntEmpathy: 0, cntComment: 0, pctLegal: data.legalShort || '0%' };
        return [
          '    <div style="background:linear-gradient(180deg, #0F172A 0%, #172554 100%); border-radius:15px; padding:12px; color:#F8FAFC; margin-bottom:10px; box-sizing:border-box;">',
          '      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px;">',
          '        <span style="font-size:13.5px; font-weight:800; color:#FFFFFF; letter-spacing:-0.02em;">신뢰지수 (NRI)</span>',
          `        <span style="font-size:11.5px; font-weight:800; color:#0F172A; background:#FFFFFF; padding:2px 9px; border-radius:999px;">참여/임계 ${escapeHtmlV121(data.partVal)}</span>`,
          '      </div>',
          '      <div style="background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12); border-radius:11px; padding:9px 11px; margin-bottom:8px;">',
          '        <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:7px;">',
          '          <div style="display:flex; align-items:center; gap:7px;">',
          `            <span style="font-size:26px; font-weight:900; line-height:1; color:${stage.color}; font-variant-numeric:tabular-nums;">${scoreNum}<span style="font-size:14px; font-weight:700; margin-left:1px;">점</span></span>`,
          `            <span style="font-size:12px; font-weight:700; color:${stage.color}; background:${stage.bg}; border:1px solid ${stage.border}; padding:2px 8px; border-radius:999px;">${stage.label}</span>`,
          '          </div>',
          '          <span style="font-size:11.5px; color:#94A3B8; font-weight:600;">100점 만점</span>',
          '        </div>',
          '        <div style="position:relative; height:7px; border-radius:999px; background:linear-gradient(90deg, #64748B 0%, #64748B 39%, #F59E0B 40%, #F59E0B 69%, #2563EB 70%, #2563EB 89%, #3B82F6 90%, #3B82F6 100%); margin-bottom:5px;">',
          `          <div style="position:absolute; top:50%; left:${markerLeft}%; transform:translate(-50%, -50%); width:13px; height:13px; border-radius:50%; background:#FFFFFF; border:3px solid ${stage.color}; box-shadow:0 0 8px rgba(255,255,255,0.85);"></div>`,
          '        </div>',
          '        <div style="display:flex; justify-content:space-between; font-size:11px; color:#94A3B8; font-weight:600; letter-spacing:-0.02em;">',
          '          <span>0 초기</span><span>40 주의</span><span style="color:#93C5FD;">70 높음</span><span style="color:#93C5FD;">90+ 임계</span>',
          '        </div>',
          '      </div>',
          '      <div style="display:grid; grid-template-columns:1fr 1fr; gap:5px; margin-bottom:8px;">',
          `        <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.06); border-radius:8px; padding:6px 9px; font-size:13.5px;"><span style="color:#CBD5E1; font-weight:500;">충격·진동</span><span style="color:#FFFFFF; font-weight:800; font-variant-numeric:tabular-nums;">${nb.shock}</span></div>`,
          `        <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.06); border-radius:8px; padding:6px 9px; font-size:13.5px;"><span style="color:#CBD5E1; font-weight:500;">심야교란</span><span style="color:#FFFFFF; font-weight:800; font-variant-numeric:tabular-nums;">${nb.night}</span></div>`,
          `        <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.06); border-radius:8px; padding:6px 9px; font-size:13.5px;"><span style="color:#CBD5E1; font-weight:500;">반복성</span><span style="color:#FFFFFF; font-weight:800; font-variant-numeric:tabular-nums;">${nb.repeat}</span></div>`,
          `        <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.06); border-radius:8px; padding:6px 9px; font-size:13.5px;"><span style="color:#CBD5E1; font-weight:500;">이웃검증</span><span style="color:#FFFFFF; font-weight:800; font-variant-numeric:tabular-nums;">${nb.neighbor}</span></div>`,
          '      </div>',
          '      <div style="background:rgba(15,23,42,0.55); border:1px solid rgba(148,163,184,0.22); border-radius:10px; padding:8px 9px;">',
          '        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">',
          '          <div style="display:flex; align-items:center; gap:6px; font-size:12px; font-weight:700; color:#6EE7B7;">',
          '            <span class="nri-live-dot-v11"></span><span>실시간 이웃 집계</span>',
          '          </div>',
          '          <span style="font-size:11px; color:#94A3B8; font-weight:600;">참여 시 즉시 반영</span>',
          '        </div>',
          '        <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:5px; text-align:center;">',
          `          <div style="background:rgba(255,255,255,0.07); border-radius:7px; padding:5px 2px;"><div style="font-size:11px; color:#CBD5E1; margin-bottom:1px;">참여</div><div style="font-size:14px; font-weight:900; color:#FFFFFF; font-variant-numeric:tabular-nums;">${ls.cntPart}<span style="font-size:10.5px; font-weight:600; color:#94A3B8;">명</span></div></div>`,
          `          <div style="background:rgba(255,255,255,0.07); border-radius:7px; padding:5px 2px;"><div style="font-size:11px; color:#CBD5E1; margin-bottom:1px;">공감</div><div style="font-size:14px; font-weight:900; color:#FFFFFF; font-variant-numeric:tabular-nums;">${ls.cntEmpathy}<span style="font-size:10.5px; font-weight:600; color:#94A3B8;">명</span></div></div>`,
          `          <div style="background:rgba(255,255,255,0.07); border-radius:7px; padding:5px 2px;"><div style="font-size:11px; color:#CBD5E1; margin-bottom:1px;">댓글</div><div style="font-size:14px; font-weight:900; color:#FFFFFF; font-variant-numeric:tabular-nums;">${ls.cntComment}<span style="font-size:10.5px; font-weight:600; color:#94A3B8;">건</span></div></div>`,
          `          <div style="background:rgba(255,255,255,0.07); border-radius:7px; padding:5px 2px;"><div style="font-size:11px; color:#CBD5E1; margin-bottom:1px;">법적찬성</div><div style="font-size:14px; font-weight:900; color:#93C5FD; font-variant-numeric:tabular-nums;">${escapeHtmlV121(ls.pctLegal)}</div></div>`,
          '        </div>',
          '      </div>',
          '    </div>'
        ].join('');
      })(),
      '    <div class="lm121-info-card" style="background:#FFFFFF; border:1px solid #E2E8F0; margin-bottom:10px;">',
      '      <div class="pattern-v112-head">',
      '        <span class="pattern-v112-title">24시간 소음 발생 패턴</span>',
      `        <span class="pattern-v112-total-badge">누적 총 <b>${totalReports}</b>건</span>`,
      '      </div>',
      '      <div class="pattern-v112-peak-row">',
      '        <span class="pattern-v112-peak-lbl">최다 집중 시간대</span>',
      `        <span class="pattern-v112-peak-val">${escapeHtmlV121((data.hourly && data.hourly.peakHour >= 0) ? data.hourly.peakLabel : (data.pattern || '기록 집계 중'))}</span>`,
      '      </div>',
      render24HourChartHtml(data.hourly),
      '    </div>',
      data.bldgInfo ? [
        '    <div class="lm121-info-card" style="margin-bottom:10px; padding:10px 12px;">',
        '      <div class="lm121-info-lbl" style="margin-bottom:3px;"><span>🏢 건물 정보 (공공데이터)</span></div>',
        `      <div class="lm121-info-txt" style="font-size:13px;">${escapeHtmlV121(data.bldgInfo)}</div>`,
        '    </div>'
      ].join('') : '',
      '    <div class="lm121-modal-actions">',
      data.viewSpotBtn ? '      <button type="button" class="lm121-btn-spot" id="lm121-act-spot">현장 보기</button>' : '',
      `      <button type="button" class="${acceptCls}" id="lm121-act-accept" ${acceptDisabled ? 'disabled' : ''}>${escapeHtmlV121(acceptLabel)}</button>`,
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
    if (accBtn && !acceptDisabled) {
      accBtn.onclick = async () => {
        const myDoc = lawyerAuthCache.myLawyerDoc || {};
        const myDocId = String(myDoc._id || myDoc.id || '');
        const myLawyerName = myDoc.name || myDoc.lawyerName || '담당 변호사';

        if (data.claimState === 'mine') {
          if (!confirm('본 사건의 법률 대응을 종료 처리하시겠습니까?\n종료 시 피해 주민이 소음 해결 만족도 후기를 남길 수 있습니다.')) return;
          saveLocalClaim(data.caseKey, data.myLawyerId, {
            closed: true,
            closedAt: Date.now(),
            lawyerName: myLawyerName,
            lawyerDocId: myDocId
          });
          const st = getAppState();
          const pObj = st && Array.isArray(st.posts) ? st.posts.find((p) => String(p.id) === String(data.caseKey)) : null;
          if (pObj) {
            pObj.caseClosed = true;
            pObj.status = 'closed';
            pObj.claimedLawyerName = myLawyerName;
            pObj.claimedLawyerDocId = myDocId;
          }
          try {
            if (typeof firebase !== 'undefined' && firebase.firestore && data.caseKey) {
              await firebase.firestore().collection('posts').doc(String(data.caseKey)).set({
                caseClosed: true,
                status: 'closed',
                closedAt: new Date().toISOString(),
                claimedBy: data.myLawyerId,
                claimedLawyerName: myLawyerName,
                claimedLawyerDocId: myDocId
              }, { merge: true });
            }
          } catch (e) {}
          close();
          safeToast('수임 종료 처리되었습니다. 주민들이 만족도 평가를 남길 수 있습니다.');
          if (typeof onClaimUpdated === 'function') onClaimUpdated();
          return;
        }

        saveLocalClaim(data.caseKey, data.myLawyerId, {
          closed: false,
          lawyerName: myLawyerName,
          lawyerDocId: myDocId
        });
        const stClaim = getAppState();
        const pClaim = stClaim && Array.isArray(stClaim.posts) ? stClaim.posts.find((p) => String(p.id) === String(data.caseKey)) : null;
        if (pClaim) {
          pClaim.claimedBy = data.myLawyerId;
          pClaim.claimedLawyerName = myLawyerName;
          pClaim.claimedLawyerDocId = myDocId;
          pClaim.status = 'claimed';
        }
        try {
          if (typeof firebase !== 'undefined' && firebase.firestore && data.caseKey) {
            await firebase.firestore().collection('posts').doc(String(data.caseKey)).set({
              claimedBy: data.myLawyerId,
              claimedLawyerName: myLawyerName,
              claimedLawyerDocId: myDocId,
              status: 'claimed'
            }, { merge: true });
          }
        } catch (e) {}
        close();
        if (data.acceptBtn) data.acceptBtn.click();
        if (typeof onClaimUpdated === 'function') onClaimUpdated();
      };
    }
  }

  function patchLawyerTabTitle() {
    const headings = document.querySelectorAll('h1, h2, h3, div, span');
    headings.forEach((el) => {
      if (el.children.length > 0) return;
      const t = (el.textContent || '').trim();
      if (t === '소음 변호사') {
        el.textContent = '소음 해결 변호사';
      } else if (t === '활동 변호사') {
        el.textContent = '53dB 활동 변호사';
      } else if (t === '실시간 공유 소음') {
        el.textContent = '53dB 공유 소음';
      }
    });
  }

  function sanitizeLawyerHeaderSelect(screenRoot) {
    // 수임 전 상단 드롭다운에서 특정 변호사 이름 노출 제거 (관할 구역만 표시)
    const selects = screenRoot.querySelectorAll('select');
    selects.forEach((sel) => {
      Array.from(sel.options).forEach((opt) => {
        const txt = (opt.textContent || '').trim();
        if (txt.includes('변호사')) {
          const regionMatch = txt.match(/\(([^)]+)\)/);
          opt.textContent = regionMatch ? `${regionMatch[1]} 관할 구역` : '담당 구역 선택';
        }
      });
    });
  }


  /* =========================================================================
     0-5B. 변호사 전용 맵 노출 필터 (NRI 70점 이상: 임계치 도달 90+ 및 바로 아래 단계 70~89)
           + 입점 승인 변호사 로그인 시 전용 맵 자동 진입 (b141)
     ========================================================================= */
  let lawyerCasesWrappedB141 = false;
  let lawyerAutoOpenedUidB141 = '';

  function parseNriNumberB144(val) {
    if (typeof val === 'number' && !Number.isNaN(val) && val > 0 && val <= 100) return val;
    if (typeof val === 'string') {
      const m = val.match(/(\d+(?:\.\d+)?)/);
      if (m) {
        const num = Number(m[1]);
        if (!Number.isNaN(num) && num > 0 && num <= 100) return num;
      }
    }
    return 0;
  }

  function extractNriFromObjB144(obj, depth) {
    if (!obj || typeof obj !== 'object' || (depth || 0) > 2) return 0;
    const primaryKeys = [
      'nri', 'nriScore', 'nriTotal', 'nriValue',
      'cis', 'cisScore', 'trustScore', 'trustIndex',
      'reliabilityScore', 'reliability', 'totalScore', 'score'
    ];
    for (let i = 0; i < primaryKeys.length; i++) {
      const k = primaryKeys[i];
      if (!(k in obj)) continue;
      const v = obj[k];
      const num = parseNriNumberB144(v);
      if (num > 0) return num;
      if (v && typeof v === 'object') {
        const nested = extractNriFromObjB144(v, (depth || 0) + 1);
        if (nested > 0) return nested;
      }
    }
    // 키 이름이 다른 경우(예: totalNri, finalTrust 등) 패턴 탐색
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (/nri|cis|trust|reliab/i.test(k) && !/shock|night|repeat|neighbor|max|min|target|threshold|label|grade|stage|color|text|desc/i.test(k)) {
        const num = parseNriNumberB144(obj[k]);
        if (num > 0) return num;
      }
    }
    return 0;
  }

  function getCaseNriScoreB141(item) {
    if (!item) return 0;
    // 1) item 자체 및 item.metrics / item.m / item.analysis / item.nri 탐색
    const directCandidates = [item, item.metrics, item.m, item.analysis, item.nriObj, item.trust];
    for (let i = 0; i < directCandidates.length; i++) {
      const sc = extractNriFromObjB144(directCandidates[i], 0);
      if (sc > 0) return sc;
    }

    // 2) post 객체에 대해 원앱 computePostMetrics 및 NRI 계산 함수 호출
    const post = item.post || item;
    if (post && typeof post === 'object') {
      const calcFns = [
        typeof computePostMetrics === 'function' ? computePostMetrics : null,
        typeof window.computeNRI === 'function' ? window.computeNRI : null,
        typeof window.calcNRI === 'function' ? window.calcNRI : null,
        typeof window.calculateNRI === 'function' ? window.calculateNRI : null,
        typeof window.getNriScore === 'function' ? window.getNriScore : null
      ];
      for (let i = 0; i < calcFns.length; i++) {
        const fn = calcFns[i];
        if (!fn) continue;
        try {
          const res = fn(post);
          const sc = typeof res === 'number' ? parseNriNumberB144(res) : extractNriFromObjB144(res, 0);
          if (sc > 0) return sc;
        } catch (e) {}
      }

      // 3) post 자체 필드 탐색
      const postScore = extractNriFromObjB144(post, 0);
      if (postScore > 0) return postScore;
    }
    return 0;
  }

  function isCaseEligibleForLawyerMapB141(item) {
    const score = getCaseNriScoreB141(item);
    if (score >= 70) return true;
    const post = (item && item.post) || item;
    if (post && (post.claimedBy || post.lawyerId || post.claimedLawyerId || post.status === 'claimed')) {
      return true;
    }
    if (post && post.id) {
      const claims = loadLocalClaims();
      if (claims[String(post.id)]) return true;
    }
    return false;
  }

  function wrapLawyerDistrictCasesB141() {
    if (lawyerCasesWrappedB141) return;
    if (typeof window.getLawyerDistrictCases !== 'function') return;
    const origFn = window.getLawyerDistrictCases;
    window.getLawyerDistrictCases = function (curLawyer) {
      const list = origFn.apply(this, arguments);
      if (!Array.isArray(list)) return list;
      return list.filter(isCaseEligibleForLawyerMapB141);
    };
    lawyerCasesWrappedB141 = true;

    // 이미 전용 맵이 열려 있다면 필터 기준으로 즉시 재렌더링
    const lmapScreen = document.getElementById('screen-lawyer-map');
    if (lmapScreen && !lmapScreen.hidden && typeof window.syncLawyerMapAndCards === 'function') {
      try { window.syncLawyerMapAndCards(); } catch (e) {}
    }
  }

  function maybeAutoOpenLawyerMapB141() {
    syncLawyerAuthFromLiveStateB143();
    if (!lawyerAuthCache.loaded || !lawyerAuthCache.isApprovedLawyer || !lawyerAuthCache.uid) return;
    if (lawyerAutoOpenedUidB141 === lawyerAuthCache.uid) return;

    // 스플래시나 로그인 화면이 아직 열려 있으면 대기
    const splash = document.getElementById('screen-splash');
    const authScr = document.getElementById('screen-auth');
    const mainScr = document.getElementById('screen-main');
    const lmapScr = document.getElementById('screen-lawyer-map');

    if ((splash && !splash.hidden) || (authScr && !authScr.hidden)) return;
    if (lmapScr && !lmapScr.hidden) {
      lawyerAutoOpenedUidB141 = lawyerAuthCache.uid;
      return;
    }
    if (!mainScr || mainScr.hidden) return;

    if (typeof window.openLawyerMapScreen !== 'function' || typeof window.getAllLawyers !== 'function') return;
    const lawyers = window.getAllLawyers();
    if (!Array.isArray(lawyers) || lawyers.length === 0) return;

    lawyerAutoOpenedUidB141 = lawyerAuthCache.uid;
    const myDoc = lawyerAuthCache.myLawyerDoc;
    const targetId = (myDoc && (myDoc.id || myDoc._id)) || null;
    try {
      window.openLawyerMapScreen(targetId);
    } catch (e) {
      console.warn('[53dB v1.0.0+b156] auto open lawyer map warning:', e);
    }
  }

  function upgradeLawyerTrackCards(screenRoot, track, bottomPanel) {
    const allDivs = Array.from(track.children).filter((el) => el.nodeType === 1);
    if (allDivs.length === 0) return;

    track.classList.add('lm121-track');
    track.classList.toggle('lm121-multi', allDivs.length > 1);

    allDivs.forEach((cardEl) => {
      if (cardEl.dataset.lm124Upgraded === '1') return;
      const t = cardEl.textContent || '';
      if (!t.includes('신뢰지수') && !t.includes('dB')) return;

      cardEl.dataset.lm124Upgraded = '1';
      const data = parseLawyerCardData(cardEl, screenRoot);
      const kwTitle = String(data.title || '').split(/[·•]/)[0].trim();
      cardEl.dataset.b153Kw = kwTitle;
      cardEl.dataset.b153State = data.claimState || 'avail';

      cardEl.classList.add('lm121-card-shell');

      const nri = data.nriBreakdown;
      const userChipsHtml = data.participants.map((u) =>
        `<span class="lm124-user-chip ${u.agree ? 'agree' : ''}">${u.agree ? '✓ ' : ''}${escapeHtmlV121(u.name)}</span>`
      ).join('');

      const compact = document.createElement('div');
      compact.className = 'lm121-compact';
      compact.innerHTML = [
        '<div class="lm121-row1">',
        '  <div class="lm121-badge-wrap">',
        (() => {
          const cleanLbl = String(data.shortBadge || '').replace(/^[★●✓]\s*/, '').trim();
          if (data.claimState === 'avail') {
            return `    <span class="lm121-badge avail"><span class="lm151-beacon-dot"></span>${escapeHtmlV121(cleanLbl)}</span>`;
          }
          const dotColorMap = { prog: '#D97706', mine: '#1E3A8A', other: '#1E3A8A', closed: '#1E3A8A' };
          const dCol = dotColorMap[data.claimState] || '#64748B';
          return `    <span class="lm121-badge ${data.claimState}"><span class="lm151-status-dot" style="background:${dCol};"></span>${escapeHtmlV121(cleanLbl)}</span>`;
        })(),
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
        openLawyerCaseModalV124(data, () => {
          cardEl.dataset.lm124Upgraded = '';
          compact.remove();
          upgradeLawyerTrackCards(screenRoot, track, bottomPanel);
        });
      });

      cardEl.appendChild(compact);
    });

    if (!track.dataset.lm121ScrollBound && allDivs.length > 1) {
      track.dataset.lm121ScrollBound = '1';
      track.addEventListener('scroll', () => {
        const cardW = allDivs[0].offsetWidth + 10;
        if (cardW <= 0) return;
        const idx = Math.min(allDivs.length - 1, Math.max(0, Math.round(track.scrollLeft / cardW)));
        track.dataset.b153ActiveIdx = String(idx);
        if (bottomPanel) {
          const cntBadge = Array.from(bottomPanel.querySelectorAll('span, div')).find((el) => {
            if (el.children.length > 0) return false;
            return /^\d+\s*\/\s*\d+$/.test((el.textContent || '').trim());
          });
          if (cntBadge) {
            cntBadge.textContent = `${idx + 1}/${allDivs.length}`;
          }
        }
        recolorLawyerMapPinsToBlueB151(screenRoot);
      }, { passive: true });
    }
  }


  function recolorLawyerMapPinsToBlueB151(screenRoot) {
    if (!screenRoot) return;

    // 1) 하단 범례(● 임계치 달성=레드 / ● 충족 진행 중=주황 / ● 수임 완료=딥블루) 점+글씨 동시 통일
    screenRoot.querySelectorAll('div, span, li, p').forEach((el) => {
      if (el.closest('#lmap-case-panel') || el.closest('#lawyer-kakao-map') || el.closest('#modal-lawyer-case-v121')) return;
      const t = (el.textContent || '').replace(/\s+/g, '');
      if (t.length === 0 || t.length > 18) return;
      let targetColor = '';
      if (t === '●임계치달성' || t === '임계치달성') targetColor = '#DC2626';
      else if (t === '●충족진행중' || t === '충족진행중') targetColor = '#D97706';
      else if (t === '●수임완료' || t === '수임완료') targetColor = '#1E3A8A';
      if (!targetColor) return;

      setImp(el, 'color', targetColor);
      // 내부 점 요소(span, i, em, b 등) 색상·배경색 모두 강제 통일
      el.querySelectorAll('span, i, em, b, div').forEach((ch) => {
        const ct = (ch.textContent || '').trim();
        if (ct.length <= 1) {
          setImp(ch, 'color', targetColor);
          try {
            const bg = window.getComputedStyle(ch).backgroundColor;
            if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
              setImp(ch, 'background-color', targetColor);
            }
          } catch (e) {}
        }
      });
      // 앞 형제 점 요소가 있는 경우 함께 통일
      const prevSib = el.previousElementSibling;
      if (prevSib && (prevSib.textContent || '').trim().length <= 1) {
        setImp(prevSib, 'color', targetColor);
        try {
          const bg = window.getComputedStyle(prevSib).backgroundColor;
          if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
            setImp(prevSib, 'background-color', targetColor);
          }
        } catch (e) {}
      }
    });

    // 2) 현재 하단 카드 목록 및 실제 선택 인덱스 정확히 산출 (#lmap-case-indicator 우선 → scrollLeft → dataset)
    const panel = document.getElementById('lmap-case-panel');
    const track = panel ? (panel.querySelector('.lm121-track') || panel) : null;
    const cardEls = track ? Array.from(track.querySelectorAll('.lm121-card-shell')) : [];
    if (cardEls.length === 0) return;

    let activeIdx = 0;
    const indEl = document.getElementById('lmap-case-indicator');
    const indMatch = indEl ? (indEl.textContent || '').match(/(\d+)\s*\/\s*(\d+)/) : null;
    if (indMatch) {
      activeIdx = Math.max(0, Math.min(cardEls.length - 1, parseInt(indMatch[1], 10) - 1));
    } else if (track && track.scrollLeft > 10 && cardEls[0] && cardEls[0].offsetWidth > 0) {
      activeIdx = Math.max(0, Math.min(cardEls.length - 1, Math.round(track.scrollLeft / (cardEls[0].offsetWidth + 10))));
    } else if (track && track.dataset.b153ActiveIdx) {
      activeIdx = Math.max(0, Math.min(cardEls.length - 1, parseInt(track.dataset.b153ActiveIdx, 10) || 0));
    }

    const cardsMeta = cardEls.map((c, i) => ({
      kw: c.dataset.b153Kw || '',
      state: c.dataset.b153State || 'avail',
      isActive: i === activeIdx
    }));

    const stateColorMap = {
      avail: { hex: '#DC2626', rgba: 'rgba(220, 38, 38, 0.30)' },
      prog: { hex: '#D97706', rgba: 'rgba(217, 119, 6, 0.28)' },
      mine: { hex: '#1E3A8A', rgba: 'rgba(30, 58, 138, 0.28)' },
      other: { hex: '#1E3A8A', rgba: 'rgba(30, 58, 138, 0.28)' },
      closed: { hex: '#1E3A8A', rgba: 'rgba(30, 58, 138, 0.28)' }
    };

    const mapCanvas = document.getElementById('lawyer-kakao-map');
    if (!mapCanvas) return;

    // 3) 지도 위 말단 텍스트 라벨만 정확히 선택 (바깥 핀 래퍼에 흰 박스 씌우는 오류 원천 차단!)
    const labelEls = Array.from(mapCanvas.querySelectorAll('div, span')).filter((el) => {
      // 자식에 div, svg, img가 하나라도 있으면 래퍼이므로 제외!
      if (el.querySelector('div, svg, img')) return false;
      const t = (el.textContent || '').trim();
      if (!t || t.length > 22) return false;
      return cardsMeta.some((cm) => cm.kw && t.includes(cm.kw));
    });

    labelEls.forEach((lbl) => {
      const t = (lbl.textContent || '').trim();
      const matched = cardsMeta.find((cm) => cm.kw && t.includes(cm.kw));
      if (!matched) return;

      const palette = stateColorMap[matched.state] || stateColorMap.avail;
      const isSelected = matched.isActive;

      // 말풍선 라벨: 선택된 핀 1개만 단색 채움(흰 글씨), 미선택 핀은 일반 사용자 맵처럼 깔끔한 텍스트
      if (isSelected) {
        setImp(lbl, 'background-color', palette.hex);
        setImp(lbl, 'background-image', 'none');
        setImp(lbl, 'color', '#FFFFFF');
        setImp(lbl, 'border', 'none');
        setImp(lbl, 'border-radius', '999px');
        setImp(lbl, 'padding', '4px 10px');
        setImp(lbl, 'font-weight', '800');
        setImp(lbl, 'box-shadow', `0 3px 10px ${palette.rgba}`);
      } else {
        setImp(lbl, 'background-color', 'rgba(255, 255, 255, 0.88)');
        setImp(lbl, 'background-image', 'none');
        setImp(lbl, 'color', palette.hex);
        setImp(lbl, 'border', 'none');
        setImp(lbl, 'border-radius', '6px');
        setImp(lbl, 'padding', '2px 6px');
        setImp(lbl, 'font-weight', '800');
        setImp(lbl, 'box-shadow', '0 1px 3px rgba(15, 23, 42, 0.14)');
      }

      // 같은 핀 컨테이너 안의 SVG 핀·펄스 링 색상 통일 (래퍼 자체 배경은 절대 건드리지 않음)
      let pinWrap = lbl.parentElement;
      for (let i = 0; i < 3 && pinWrap && pinWrap !== mapCanvas; i++) {
        if (pinWrap.querySelector('svg')) break;
        pinWrap = pinWrap.parentElement;
      }
      if (pinWrap && pinWrap !== mapCanvas) {
        // 혹시 이전 스타일이 남아있다면 래퍼 배경 투명 보장
        if (pinWrap !== lbl) {
          setImp(pinWrap, 'background-color', 'transparent');
          setImp(pinWrap, 'box-shadow', 'none');
          setImp(pinWrap, 'border', 'none');
        }
        pinWrap.querySelectorAll('svg path, svg circle, svg ellipse, svg polygon').forEach((node) => {
          const fill = (node.getAttribute('fill') || '').toLowerCase();
          if (fill && fill !== 'none' && fill !== '#ffffff' && fill !== '#fff' && fill !== 'white' && fill !== 'transparent') {
            node.setAttribute('fill', palette.hex);
          }
          const stroke = (node.getAttribute('stroke') || '').toLowerCase();
          if (stroke && stroke !== 'none' && stroke !== '#ffffff' && stroke !== '#fff' && stroke !== 'white' && stroke !== 'transparent') {
            node.setAttribute('stroke', palette.hex);
          }
        });
        // 펄스 링은 선택된 핀에만 표시, 미선택 핀에서는 숨김
        pinWrap.querySelectorAll('div, span').forEach((sub) => {
          if (sub === lbl || sub.contains(lbl) || lbl.contains(sub)) return;
          if ((sub.textContent || '').trim() !== '') return;
          const cs = window.getComputedStyle(sub);
          const br = parseFloat(cs.borderRadius) || 0;
          if (br >= 20 || cs.borderRadius === '50%') {
            if (isSelected) {
              sub.style.removeProperty('display');
              setImp(sub, 'background-color', palette.rgba);
              setImp(sub, 'border-color', palette.hex);
            } else {
              setImp(sub, 'display', 'none');
            }
          }
        });
      }
    });
  }

  function patchLawyerMapUX() {
    ensureLawyerMapV124Styles();
    ensureBlueThemeUnifyB147Styles();
    patchLawyerTabTitle();
    wrapLawyerDistrictCasesB141();
    maybeAutoOpenLawyerMapB141();

    const screenRoot = document.getElementById('screen-lawyer-map');
    if (!screenRoot || screenRoot.hidden || !isVisibleEl(screenRoot)) return;

    // 상단 변호사명 노출 제거 + 보라색(핀·펄스·범례 포함) 블루 통일
    sanitizeLawyerHeaderSelect(screenRoot);
    replaceRemainingPurplesWithBlueB147(screenRoot);
    recolorLawyerMapPinsToBlueB151(screenRoot);

    const lmapCanvas = document.getElementById('lawyer-kakao-map');
    if (lmapCanvas && !lmapCanvas.dataset.b151PinObserved) {
      lmapCanvas.dataset.b151PinObserved = '1';
      let pinRecolorBusy = false;
      const pinObs = new MutationObserver(() => {
        if (pinRecolorBusy) return;
        pinRecolorBusy = true;
        try {
          recolorLawyerMapPinsToBlueB151(screenRoot);
        } catch (e) {} finally {
          try { pinObs.takeRecords(); } catch (e) {}
          pinRecolorBusy = false;
        }
      });
      pinObs.observe(lmapCanvas, { childList: true, subtree: true });
    }

    // 1화면 고정 + 지도 영역 확장
    screenRoot.classList.add('lm121-screen-fixed');
    const mapArea = screenRoot.querySelector('.lmap-area');
    if (mapArea) mapArea.classList.add('lm121-map-flex');
    const bottomPanel = screenRoot.querySelector('.lmap-bottom-sheet');
    if (bottomPanel) bottomPanel.classList.add('lm121-bottom-panel');

    // 지도가 확장된 높이에 맞춰 타일을 꽉 채우도록 Kakao Map relayout 실행
    const st = getAppState();
    const mapBox = document.getElementById('lawyer-kakao-map');
    if (st && st.lawyerMap && mapBox && mapBox.offsetHeight > 0) {
      const hSig = String(mapBox.offsetHeight);
      if (mapBox.dataset.lm141LastH !== hSig) {
        mapBox.dataset.lm141LastH = hSig;
        setTimeout(() => {
          try {
            if (st.lawyerMap) {
              if (typeof st.lawyerMap.setDraggable === 'function') st.lawyerMap.setDraggable(true);
              if (typeof st.lawyerMap.setZoomable === 'function') st.lawyerMap.setZoomable(true);
              if (typeof st.lawyerMap.relayout === 'function') st.lawyerMap.relayout();
            }
          } catch (e) {}
        }, 60);
      }
    }

    const panel = document.getElementById('lmap-case-panel');
    if (!panel) return;

    // 내부에 캐러셀 래퍼가 1겹 더 있는 경우 실제 카드들의 부모를 track으로 선택
    let track = panel;
    const directChildren = Array.from(panel.children).filter((el) => el.nodeType === 1);
    if (directChildren.length === 1 && !directChildren[0].classList.contains('lm121-card-shell') && !directChildren[0].classList.contains('lm141-empty')) {
      const grandChildren = Array.from(directChildren[0].children).filter((el) => el.nodeType === 1 && ((el.textContent || '').includes('신뢰지수') || (el.textContent || '').includes('dB')));
      if (grandChildren.length >= 1) {
        track = directChildren[0];
      }
    }

    upgradeLawyerTrackCards(screenRoot, track, bottomPanel);

    // 70점 이상 사건이 0건일 때 깔끔한 빈 상태 표시
    const validCards = Array.from(track.children).filter((el) => el.classList && el.classList.contains('lm121-card-shell'));
    if (validCards.length === 0) {
      if (!track.querySelector('.lm141-empty')) {
        track.innerHTML = '<div class="lm141-empty">현재 화면 내에 임계치 도달(90점+) 또는 근접(70점+) 사건이 없습니다.<br><span style="font-size:12px; font-weight:600; color:#94A3B8;">초기·주의 단계 소음은 좌측 상단 &lt; 버튼(일반 소음지도)에서 확인할 수 있습니다.</span></div>';
      }
    } else {
      const oldEmpty = track.querySelector('.lm141-empty');
      if (oldEmpty) oldEmpty.remove();
    }

    // ★ 0ms 전용 옵저버: 지도 이동으로 구버전 카드가 재렌더링되는 즉시(페인트 전) 새 카드로 교체
    if (!panel.dataset.lm124TrackObserved) {
      panel.dataset.lm124TrackObserved = '1';
      const trackObs = new MutationObserver(() => {
        patchLawyerMapUX();
      });
      trackObs.observe(panel, { childList: true });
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

const partCnt = metrics ? Math.max(1, metrics.participatingHouseholds || metrics.uniqueCnt || 1) : 1;
    const nriScore = metrics
      ? (typeof metrics.nri === 'number' ? metrics.nri : (typeof metrics.cis === 'number' ? metrics.cis : null))
      : null;
    const dataNote = nriScore ? ` (인근 ${partCnt}세대 참여 · 신뢰지수 ${nriScore}점)` : '';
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


  /* =========================================================================
     0-6. 변호사 탭 권한 분리 & 변호사 개인 소개 화면 (v1.2.5)
          - Firestore users + lawyers 기준으로 현재 로그인 사용자의 '입점 승인 변호사' 여부 정확 판별
          - 변호사 카드 터치 시: 모든 사용자에게 '변호사 소개 화면' 오픈 (사진·이름·사무소·활동지역·담당분야·넉넉한 소개·대표전화·상담안내전용전화 / 입점 문구 제외)
          - 카드 내 '전용맵 보기' 버튼: 해당 변호사 본인 외 모두 숨김(진입 불가)
          - 상단 '변호사 전용 맵' 버튼: 승인 변호사는 본인 전용맵, 일반 사용자·미입점자는 '전용맵 둘러보기' 샘플 모달 오픈
     ========================================================================= */
  let lawyerAuthCache = {
    loaded: false,
    uid: '',
    email: '',
    isApprovedLawyer: false,
    myLawyerDoc: null,
    lawyers: []
  };

  function normNameV125(s) {
    return String(s || '').replace(/변호사/g, '').replace(/\s+/g, '').trim().toLowerCase();
  }

  function isApprovedDocV125(l) {
    if (!l) return false;
    const st = String(l.status || l.state || l.approvalStatus || '').toLowerCase();
    return l.approved === true || l.isApproved === true || l.verified === true || !!l.approvedAt ||
      st === 'approved' || st === 'active' || st === 'verified' || st === 'complete' || st === 'completed' || st === 'ok' ||
      st.includes('승인');
  }

  function syncLawyerAuthFromLiveStateB143() {
    const st = getAppState();
    let uid = lawyerAuthCache.uid || '';
    let email = lawyerAuthCache.email || '';
    try {
      if (!uid && st && st.user && st.user.uid) uid = String(st.user.uid);
      if (!email && st && st.user && st.user.email) email = String(st.user.email).toLowerCase().trim();
      if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
        const u = firebase.auth().currentUser;
        if (!uid) uid = String(u.uid || '');
        if (!email) email = String(u.email || '').toLowerCase().trim();
      }
    } catch (e) {}

    let liveList = [];
    try {
      if (typeof window.getAllLawyers === 'function') {
        const res = window.getAllLawyers();
        if (Array.isArray(res) && res.length > 0) liveList = res;
      }
    } catch (e) {}
    if (liveList.length === 0 && st && Array.isArray(st.experts) && st.experts.length > 0) {
      liveList = st.experts;
    }

    if (liveList.length > 0) {
      const mergedMap = new Map();
      (lawyerAuthCache.lawyers || []).forEach((l) => {
        const key = String(l._id || l.id || normNameV125(l.name || l.lawyerName) || '');
        if (key) mergedMap.set(key, l);
      });
      liveList.forEach((l) => {
        const key = String(l._id || l.id || normNameV125(l.name || l.lawyerName) || '');
        if (key) mergedMap.set(key, Object.assign({}, mergedMap.get(key) || {}, l));
      });
      lawyerAuthCache.lawyers = Array.from(mergedMap.values());
    }

    const OWNER_UID_KEYS = ['ownerUid', 'uid', 'userId', 'applicantUid', 'lawyerUid', 'createdByUid'];
    const OWNER_EMAIL_KEYS = ['ownerEmail', 'email', 'userEmail', 'applicantEmail', 'lawyerEmail'];
    const approvedPool = (lawyerAuthCache.lawyers || []).filter((l) => isApprovedDocV125(l) || (liveList.includes(l) && String(l.status || '').toLowerCase() !== 'pending' && String(l.status || '').toLowerCase() !== 'rejected'));

    let myDoc = null;
    if (st && st.loggedInLawyerId) {
      myDoc = approvedPool.find((l) => String(l.id || l._id) === String(st.loggedInLawyerId)) || null;
    }
    if (!myDoc && (uid || email)) {
      myDoc = approvedPool.find((l) => {
        const lUids = OWNER_UID_KEYS.map((k) => String(l[k] || '').trim()).filter(Boolean);
        const lEmails = OWNER_EMAIL_KEYS.map((k) => String(l[k] || '').toLowerCase().trim()).filter(Boolean);
        if (uid && uid.length >= 6 && lUids.includes(uid)) return true;
        if (email && email.includes('@') && lEmails.includes(email)) return true;
        return false;
      }) || null;
    }

    if (uid) lawyerAuthCache.uid = uid;
    if (email) lawyerAuthCache.email = email;
    if (myDoc) {
      lawyerAuthCache.loaded = true;
      lawyerAuthCache.isApprovedLawyer = true;
      lawyerAuthCache.myLawyerDoc = myDoc;
    }
  }

  async function refreshLawyerAuthCache() {
    let uid = '';
    let email = '';
    try {
      if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
        const u = firebase.auth().currentUser;
        uid = String(u.uid || '');
        email = String(u.email || '').toLowerCase().trim();
      }
    } catch (e) {}

    const st = getAppState();
    let lawyersList = [];
    if (st && Array.isArray(st.experts) && st.experts.length > 0) {
      lawyersList = st.experts.slice();
    } else if (st && Array.isArray(st.lawyers) && st.lawyers.length > 0) {
      lawyersList = st.lawyers.slice();
    }

    try {
      if (typeof firebase !== 'undefined' && firebase.firestore) {
        const db = firebase.firestore();
        if (lawyersList.length === 0) {
          const snap = await db.collection('lawyers').get();
          if (snap && snap.docs) {
            lawyersList = snap.docs.map((d) => Object.assign({ _id: d.id }, d.data() || {}));
          }
        }
        let userDoc = null;
        if (uid) {
          const uSnap = await db.collection('users').doc(uid).get();
          if (uSnap && uSnap.exists) userDoc = uSnap.data() || {};
        }

        const approvedList = lawyersList.filter(isApprovedDocV125);
        let myDoc = null;
        const OWNER_UID_KEYS_B142 = ['ownerUid', 'uid', 'userId', 'applicantUid', 'lawyerUid', 'createdByUid'];
        const OWNER_EMAIL_KEYS_B142 = ['ownerEmail', 'email', 'userEmail', 'applicantEmail', 'lawyerEmail'];

        if (uid || email) {
          myDoc = approvedList.find((l) => {
            const lUids = OWNER_UID_KEYS_B142.map((k) => String(l[k] || '').trim()).filter(Boolean);
            const lEmails = OWNER_EMAIL_KEYS_B142.map((k) => String(l[k] || '').toLowerCase().trim()).filter(Boolean);
            if (uid && uid.length >= 6 && lUids.includes(uid)) return true;
            if (email && email.includes('@') && lEmails.includes(email)) return true;
            if (userDoc && userDoc.lawyerId && (l._id === userDoc.lawyerId || l.id === userDoc.lawyerId)) {
              // 다른 계정이 명시적 소유자인 경우(승인자 오매칭 잔재) 제외
              if (lUids.length > 0 && uid && !lUids.includes(uid)) return false;
              if (lEmails.length > 0 && email && !lEmails.includes(email)) return false;
              return true;
            }
            return false;
          }) || null;
        }

        const isRoleLawyer = !!(userDoc && (String(userDoc.role || '').toLowerCase() === 'lawyer' || userDoc.isLawyer === true || userDoc.lawyerApproved === true));

        lawyerAuthCache = {
          loaded: true,
          uid,
          email,
          isApprovedLawyer: !!(myDoc || (uid && isRoleLawyer)),
          myLawyerDoc: myDoc,
          lawyers: lawyersList
        };
        schedulePatches(60);
        return;
      }
    } catch (err) {
      console.warn('[53dB v1.0.0+b156] lawyer auth check warning:', err);
    }

    lawyerAuthCache = {
      loaded: true,
      uid,
      email,
      isApprovedLawyer: false,
      myLawyerDoc: null,
      lawyers: lawyersList
    };
  }

  function ensureLawyerProfileV125Styles() {
    const old = document.getElementById('lawyer-profile-v125-styles');
    if (old) old.remove();
    if (document.getElementById('lawyer-profile-v128-styles')) return;

    const style = document.createElement('style');
    style.id = 'lawyer-profile-v128-styles';
    style.textContent = [
      '.lp125-overlay {',
      '  position: fixed; inset: 0; z-index: 99999; background: rgba(15, 23, 42, 0.65);',
      '  display: flex; align-items: flex-end; justify-content: center; padding: 0; box-sizing: border-box;',
      '}',
      '.lp125-sheet {',
      '  width: 100%; max-width: 480px; height: 94dvh; max-height: 94dvh;',
      '  background: #FFFFFF; border-radius: 22px 22px 0 0; overflow: hidden;',
      '  display: flex; flex-direction: column; box-shadow: 0 -12px 40px rgba(15, 23, 42, 0.28);',
      '  font-family: inherit; box-sizing: border-box;',
      '}',
      /* ① 상단: 로톡형 대형 변호사 사진 포트레이트 영역 */
      '.lp128-top-photo {',
      '  position: relative; width: 100%; height: 245px; flex-shrink: 0;',
      '  background: linear-gradient(160deg, #0F172A 0%, #1E3A8A 55%, #1E3A8A 100%);',
      '  overflow: hidden; display: flex; align-items: center; justify-content: center;',
      '}',
      '.lp128-top-photo img {',
      '  width: 100%; height: 100%; object-fit: cover; object-position: center top; display: block;',
      '}',
      '.lp128-photo-empty {',
      '  display: flex; flex-direction: column; align-items: center; justify-content: center;',
      '  color: rgba(255, 255, 255, 0.72); gap: 8px; padding-bottom: 48px;',
      '}',
      '.lp128-photo-avatar {',
      '  width: 82px; height: 82px; border-radius: 999px; background: rgba(255, 255, 255, 0.14);',
      '  border: 2px solid rgba(255, 255, 255, 0.35); display: flex; align-items: center; justify-content: center; font-size: 38px;',
      '}',
      '.lp128-photo-grad {',
      '  position: absolute; left: 0; right: 0; bottom: 0; padding: 38px 20px 16px 20px;',
      '  background: linear-gradient(180deg, rgba(15, 23, 42, 0) 0%, rgba(15, 23, 42, 0.72) 55%, rgba(15, 23, 42, 0.92) 100%);',
      '  color: #FFFFFF; box-sizing: border-box;',
      '}',
      '.lp125-close {',
      '  position: absolute; top: 14px; right: 14px; z-index: 5; width: 34px; height: 34px;',
      '  border-radius: 999px; border: none; background: rgba(15, 23, 42, 0.45);',
      '  color: #FFFFFF; font-size: 18px; font-weight: 700; cursor: pointer;',
      '  display: flex; align-items: center; justify-content: center;',
      '}',
      '.lp128-name { font-size: 24px; font-weight: 900; letter-spacing: -0.03em; line-height: 1.2; margin-bottom: 5px; }',
      '.lp128-subline { font-size: 14px; font-weight: 600; color: #E2E8F0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }',
      '.lp128-region-pill {',
      '  display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 700;',
      '  background: rgba(255, 255, 255, 0.18); color: #FFFFFF; padding: 2px 9px; border-radius: 999px;',
      '}',
      /* ② 중단: 담당 분야 + 넉넉한 변호사 소개 (남는 공간 전부 소개로 확장) */
      '.lp128-mid {',
      '  flex: 1 1 auto; overflow-y: auto; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px;',
      '  background: #F8FAFC; box-sizing: border-box;',
      '}',
      '.lp125-section {',
      '  background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 15px; padding: 14px 16px;',
      '  box-sizing: border-box;',
      '}',
      '.lp125-section.lp125-intro-grow {',
      '  flex: 1 1 auto; display: flex; flex-direction: column; min-height: 150px;',
      '}',
      '.lp125-sec-title {',
      '  font-size: 13px; font-weight: 800; color: #1E3A8A; margin-bottom: 8px; letter-spacing: -0.02em;',
      '}',
      '.lp125-tags { display: flex; flex-wrap: wrap; gap: 6px; }',
      '.lp125-tag {',
      '  background: #EFF6FF; color: #1E40AF; border: 1px solid #BFDBFE;',
      '  padding: 5px 11px; border-radius: 999px; font-size: 13px; font-weight: 700;',
      '}',
      '.lp125-intro-text {',
      '  font-size: 15px; line-height: 1.7; color: #1E293B; font-weight: 500;',
      '  white-space: pre-line; word-break: keep-all; flex: 1 1 auto;',
      '}',
      '.lp125-intro-empty { font-size: 14px; color: #94A3B8; font-weight: 500; }',
      /* ③ 하단: AI 주민 만족도 + 상담전화번호 고정 영역 */
      '.lp128-bottom {',
      '  flex-shrink: 0; background: #FFFFFF; border-top: 1px solid #E2E8F0;',
      '  padding: 12px 16px max(14px, env(safe-area-inset-bottom)) 16px;',
      '  display: flex; flex-direction: column; gap: 10px; box-sizing: border-box;',
      '  box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.06);',
      '}',
      '.lp125-footer {',
      '  display: grid; grid-template-columns: 1fr 1.35fr; gap: 9px; box-sizing: border-box;',
      '}',
      '.lp125-btn-tel {',
      '  height: 48px; border-radius: 13px; border: 1.5px solid #CBD5E1; background: #FFFFFF;',
      '  color: #0F172A; font-size: 14.5px; font-weight: 800; cursor: pointer;',
      '  display: flex; align-items: center; justify-content: center; text-decoration: none; gap: 5px;',
      '}',
      '.lp125-btn-consult {',
      '  height: 48px; border-radius: 13px; border: none; background: #1E3A8A;',
      '  color: #FFFFFF; font-size: 14.5px; font-weight: 800; cursor: pointer;',
      '  display: flex; align-items: center; justify-content: center; text-decoration: none; gap: 5px;',
      '  box-shadow: 0 6px 14px rgba(30, 58, 138, 0.22);',
      '}',
      '.lp125-hero {',
      '  position: relative; background: linear-gradient(155deg, #0F172A 0%, #1E3A8A 55%, #1E3A8A 100%);',
      '  color: #FFFFFF; padding: 20px; flex-shrink: 0;',
      '}',
      '.lp125-body {',
      '  flex: 1 1 auto; overflow-y: auto; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px;',
      '  box-sizing: border-box; background: #F8FAFC;',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  /* =========================================================================
     0-7. AI 소음 해결 주민 만족도 분석 + 수임 종료 후 평가 동선 (v1.2.6)
     ========================================================================= */
  let lawyerReviewsCache = [];

  function analyzeReviewWithAI(sentiment, rawText) {
    const text = String(rawText || '').trim();
    const tags = [];
    let score = sentiment === 'satisfied' ? 85 : 45;

    if (sentiment === 'satisfied') {
      if (/해결|멈췄|조용|사라졌|끝났|효과|개선|줄었|성공|완화/.test(text)) {
        score += 6;
        tags.push('실질적 소음 해결');
      }
      if (/빠르|빨리|즉시|바로|적극|신속|내용증명|연락/.test(text)) {
        score += 4;
        tags.push('빠른 법률 대응');
      }
      if (/친절|꼼꼼|자세|경청|따뜻|위로|안심|설명|이해/.test(text)) {
        score += 3;
        tags.push('친절·꼼꼼한 소통');
      }
      if (/감사|고맙|최고|추천|든든|덕분|은인|끝까지|책임/.test(text)) {
        score += 4;
        tags.push('강력 추천');
      }
      if (text.length >= 25) score += 2;
      if (text.length >= 55) score += 2;
      if (tags.length === 0) tags.push('도움이 된 상담');
      score = Math.max(85, Math.min(100, score));
    } else {
      if (/여전|똑같|안\s*됨|실패|소용없|악화|그대로|해결\s*안/.test(text)) {
        score -= 15;
        tags.push('소음 해결 미흡');
      }
      if (/연락|답장|느리|불친절|무시|답답|지연/.test(text)) {
        score -= 10;
        tags.push('소통·응답 지연');
      }
      if (/비용|수임료|돈|복잡|부담/.test(text)) {
        score -= 5;
        tags.push('절차 안내 보완');
      }
      if (tags.length === 0) tags.push('아쉬운 진행 결과');
      score = Math.max(20, Math.min(60, score));
    }

    return { score, tags: tags.slice(0, 3) };
  }

  async function loadLawyerReviewsFor(lawyerKey) {
    const localList = loadLocalReviews().filter((r) => r.lawyerKey === lawyerKey);
    let remoteList = [];
    try {
      if (typeof firebase !== 'undefined' && firebase.firestore) {
        const snap = await firebase.firestore()
          .collection('lawyer_reviews')
          .where('lawyerKey', '==', lawyerKey)
          .get();
        if (snap && snap.docs) {
          remoteList = snap.docs.map((d) => Object.assign({ id: d.id }, d.data() || {}));
        }
      }
    } catch (e) {}

    const map = new Map();
    [...remoteList, ...localList].forEach((r) => {
      if (r && r.id) map.set(r.id, r);
    });
    const merged = Array.from(map.values()).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    lawyerReviewsCache = merged;
    return merged;
  }

  function computeSatisfactionStats(reviews) {
    if (!reviews || reviews.length === 0) {
      return { count: 0, avgScore: null, satisfiedRate: 0, topTags: [] };
    }
    let sum = 0;
    let satCnt = 0;
    const tagCount = {};
    reviews.forEach((r) => {
      sum += Number(r.aiScore || 85);
      if (r.sentiment === 'satisfied') satCnt++;
      (r.aiTags || []).forEach((t) => {
        tagCount[t] = (tagCount[t] || 0) + 1;
      });
    });
    const topTags = Object.entries(tagCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map((e) => e[0]);

    return {
      count: reviews.length,
      avgScore: Math.round(sum / reviews.length),
      satisfiedRate: Math.round((satCnt / reviews.length) * 100),
      topTags
    };
  }

  function ensureSatisfactionV126Styles() {
    if (document.getElementById('sat-v126-styles')) return;
    const style = document.createElement('style');
    style.id = 'sat-v126-styles';
    style.textContent = [
      '.sat126-box {',
      '  background: linear-gradient(135deg, #EFF6FF 0%, #EFF6FF 100%);',
      '  border: 1.5px solid #BFDBFE; border-radius: 16px; padding: 14px 16px; box-sizing: border-box;',
      '}',
      '.sat126-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; }',
      '.sat126-score-row { display: flex; align-items: baseline; gap: 8px; }',
      '.sat126-score { font-size: 28px; font-weight: 900; color: #1E3A8A; line-height: 1; font-variant-numeric: tabular-nums; }',
      '.sat126-meta { font-size: 12.5px; font-weight: 700; color: #475569; }',
      '.sat126-write-btn {',
      '  border: none; background: #1E3A8A; color: #FFFFFF; border-radius: 10px;',
      '  padding: 7px 12px; font-size: 12.5px; font-weight: 800; cursor: pointer; white-space: nowrap;',
      '}',
      '.sat126-kw-row { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 10px; }',
      '.sat126-kw {',
      '  background: #FFFFFF; border: 1px solid #93C5FD; color: #1E40AF;',
      '  border-radius: 999px; padding: 3px 9px; font-size: 12px; font-weight: 700;',
      '}',
      '.sat126-reviews { display: flex; flex-direction: column; gap: 7px; }',
      '.sat126-rev-item {',
      '  background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 11px; padding: 9px 11px;',
      '}',
      '.sat126-rev-head { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; margin-bottom: 4px; }',
      '.sat126-rev-badge { font-weight: 800; padding: 2px 7px; border-radius: 999px; }',
      '.sat126-rev-badge.sat { background: #DCFCE7; color: #166534; }',
      '.sat126-rev-badge.unsat { background: #FEE2E2; color: #991B1B; }',
      '.sat126-rev-txt { font-size: 13.5px; line-height: 1.5; color: #1E293B; word-break: keep-all; }',
      /* 만족도 작성 모달 */
      '.sat126-choice-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }',
      '.sat126-choice {',
      '  border: 2px solid #E2E8F0; background: #FFFFFF; border-radius: 14px; padding: 14px 10px;',
      '  text-align: center; cursor: pointer; transition: all 0.15s;',
      '}',
      '.sat126-choice.active-sat { border-color: #16A34A; background: #F0FDF4; }',
      '.sat126-choice.active-unsat { border-color: #DC2626; background: #FEF2F2; }',
      '.sat126-ta {',
      '  width: 100%; box-sizing: border-box; min-height: 92px; padding: 11px 12px;',
      '  border: 1.5px solid #CBD5E1; border-radius: 12px; font-size: 14px; line-height: 1.55;',
      '  font-family: inherit; resize: none; outline: none; margin-bottom: 10px;',
      '}',
      '.sat126-ta:focus { border-color: #1E3A8A; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function openReviewComposerV126(info, contextPost, onSaved) {
    ensureSatisfactionV126Styles();
    const existing = document.getElementById('modal-review-composer-v126');
    if (existing) existing.remove();

    let sentiment = 'satisfied';
    const overlay = document.createElement('div');
    overlay.id = 'modal-review-composer-v126';
    overlay.className = 'lp125-overlay';
    overlay.style.zIndex = '100001';
    overlay.style.alignItems = 'center';
    overlay.style.padding = '16px';

    const caseLabel = contextPost
      ? `${contextPost.adminDong || ''} · ${contextPost.category || '소음 사건'}`.replace(/^ · /, '')
      : '소음 해결 법률 대응';

    overlay.innerHTML = [
      '<div style="width:100%; max-width:400px; background:#FFFFFF; border-radius:22px; padding:20px; box-shadow:0 20px 50px rgba(15,23,42,0.32); font-family:inherit; box-sizing:border-box;">',
      '  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">',
      '    <div style="font-size:17px; font-weight:900; color:#0F172A;">소음 해결 주민 만족도 남기기</div>',
      '    <button type="button" id="sat126-comp-close" style="border:none; background:transparent; font-size:20px; color:#64748B; cursor:pointer;">✕</button>',
      '  </div>',
      `  <div style="font-size:13px; color:#64748B; margin-bottom:14px;"><b>${escapeHtmlV121(info.name)}</b> · ${escapeHtmlV121(caseLabel)}</div>`,
      '  <div class="sat126-choice-grid">',
      '    <button type="button" class="sat126-choice active-sat" id="sat126-btn-sat">',
      '      <div style="font-size:24px; margin-bottom:4px;">😊</div>',
      '      <div style="font-size:14.5px; font-weight:800; color:#15803D;">만족해요</div>',
      '      <div style="font-size:11.5px; color:#475569; margin-top:2px;">소음 해결·도움됨</div>',
      '    </button>',
      '    <button type="button" class="sat126-choice" id="sat126-btn-unsat">',
      '      <div style="font-size:24px; margin-bottom:4px;">😞</div>',
      '      <div style="font-size:14.5px; font-weight:800; color:#B91C1C;">아쉬워요</div>',
      '      <div style="font-size:11.5px; color:#475569; margin-top:2px;">해결 미흡·불만족</div>',
      '    </button>',
      '  </div>',
      '  <textarea id="sat126-ta" class="sat126-ta" placeholder="변호사님의 어떤 도움이 가장 고마우셨나요? (예: 내용증명 발송 후 새벽 소음이 멈췄어요)"></textarea>',
      '  <div style="font-size:11.5px; color:#2563EB; background:#EFF6FF; border-radius:9px; padding:7px 10px; margin-bottom:14px; font-weight:600;">✨ 작성하신 후기는 AI가 해결도·감사 강도를 분석해 주민 만족도 점수와 강점 키워드에 자동 반영됩니다.</div>',
      '  <button type="button" id="sat126-submit" style="width:100%; height:48px; border:none; border-radius:13px; background:#1E3A8A; color:#FFFFFF; font-size:15px; font-weight:800; cursor:pointer;">AI 분석 후 만족도 등록</button>',
      '</div>'
    ].join('');

    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector('#sat126-comp-close').onclick = close;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const btnSat = overlay.querySelector('#sat126-btn-sat');
    const btnUnsat = overlay.querySelector('#sat126-btn-unsat');
    const ta = overlay.querySelector('#sat126-ta');

    btnSat.onclick = () => {
      sentiment = 'satisfied';
      btnSat.className = 'sat126-choice active-sat';
      btnUnsat.className = 'sat126-choice';
      ta.placeholder = '변호사님의 어떤 도움이 가장 고마우셨나요? (예: 내용증명 발송 후 새벽 소음이 멈췄어요)';
    };
    btnUnsat.onclick = () => {
      sentiment = 'unsatisfied';
      btnSat.className = 'sat126-choice';
      btnUnsat.className = 'sat126-choice active-unsat';
      ta.placeholder = '어떤 부분이 아쉽거나 미흡했나요? 솔직하게 남겨주시면 서비스 개선에 반영됩니다.';
    };

    overlay.querySelector('#sat126-submit').onclick = async () => {
      const text = (ta.value || '').trim();
      if (text.length < 5) {
        safeToast('후기를 5자 이상 간단히 남겨 주세요.');
        return;
      }

      const user = getCurrentUserInfo();
      const lawyerKey = normNameV125(info.name) || 'lawyer';
      const postId = contextPost ? String(contextPost.id) : 'direct';
      const docId = `${lawyerKey}_${postId}_${user.uid}`.replace(/[^a-zA-Z0-9_-]/g, '_');

      const ai = analyzeReviewWithAI(sentiment, text);
      const reviewObj = {
        id: docId,
        lawyerKey,
        lawyerName: info.name,
        postId,
        caseLabel,
        uid: user.uid,
        authorName: user.name,
        sentiment,
        text,
        aiScore: ai.score,
        aiTags: ai.tags,
        ts: Date.now(),
        createdAt: new Date().toISOString()
      };

      saveLocalReview(reviewObj);
      try {
        if (typeof firebase !== 'undefined' && firebase.firestore) {
          await firebase.firestore().collection('lawyer_reviews').doc(docId).set(reviewObj, { merge: true });
        }
      } catch (e) {
        console.warn('[53dB v1.0.0+b156] review save warning:', e);
      }

      close();
      safeToast(`AI 만족도 분석 완료 (${ai.score}점 반영)! 소중한 후기 감사합니다.`);
      if (typeof onSaved === 'function') onSaved();
    };
  }

  function renderSatisfactionBlockHtml(reviews) {
    const st = computeSatisfactionStats(reviews);
    if (st.count === 0) {
      return [
        '<div class="sat126-box">',
        '  <div class="sat126-top">',
        '    <div>',
        '      <div style="font-size:13px; font-weight:800; color:#1E3A8A; margin-bottom:3px;">✨ AI 소음 해결 주민 만족도</div>',
        '      <div style="font-size:13px; color:#64748B; font-weight:600;">첫 번째 소음 해결 후기 집계 대기 중</div>',
        '    </div>',
        '    <button type="button" class="sat126-write-btn" id="sat126-open-composer">만족도 평가</button>',
        '  </div>',
        '</div>'
      ].join('');
    }

    const kwHtml = st.topTags.map((t) => `<span class="sat126-kw"># ${escapeHtmlV121(t)}</span>`).join('');
    const revHtml = reviews.slice(0, 3).map((r) => {
      const isSat = r.sentiment === 'satisfied';
      return [
        '<div class="sat126-rev-item">',
        '  <div class="sat126-rev-head">',
        `    <span class="sat126-rev-badge ${isSat ? 'sat' : 'unsat'}">${isSat ? '😊 만족' : '😞 아쉬움'} · AI ${r.aiScore}점</span>`,
        `    <span style="color:#64748B; font-weight:600;">${escapeHtmlV121(r.caseLabel || '의뢰인')}</span>`,
        '  </div>',
        `  <div class="sat126-rev-txt">"${escapeHtmlV121(r.text)}"</div>`,
        '</div>'
      ].join('');
    }).join('');

    return [
      '<div class="sat126-box">',
      '  <div class="sat126-top">',
      '    <div>',
      '      <div style="font-size:12.5px; font-weight:800; color:#1E3A8A; margin-bottom:4px;">✨ AI 소음 해결 주민 만족도</div>',
      '      <div class="sat126-score-row">',
      `        <span class="sat126-score">${st.avgScore}<span style="font-size:15px; font-weight:800;">점</span></span>`,
      `        <span class="sat126-meta">만족률 ${st.satisfiedRate}% · ${st.count}명 참여</span>`,
      '      </div>',
      '    </div>',
      '    <button type="button" class="sat126-write-btn" id="sat126-open-composer">만족도 평가</button>',
      '  </div>',
      kwHtml ? `  <div class="sat126-kw-row">${kwHtml}</div>` : '',
      `  <div class="sat126-reviews">${revHtml}</div>`,
      '</div>'
    ].join('');
  }

  function injectClosedCaseReviewBtnOnPost() {
    const post = getSelectedPost();
    if (!post) return;

    const claims = loadLocalClaims();
    const lc = claims[String(post.id)] || null;
const isClosed = !!(post.caseClosed === true || post.status === 'closed' || (lc && lc.closed === true));
    const isClaimed = !!(post.retainedBy || post.claimedBy || post.lawyerId || post.status === 'claimed' || lc);

    const legalBtn = findLegalActionBtn();
    const anchorRow = legalBtn ? legalBtn.parentElement : null;
    if (!anchorRow) return;

    let caseBtn = document.getElementById('btn-case-lawyer-status-v126');
    if (!isClosed && !isClaimed) {
      if (caseBtn) caseBtn.remove();
      return;
    }

    if (!caseBtn) {
      caseBtn = document.createElement('button');
      caseBtn.id = 'btn-case-lawyer-status-v126';
      caseBtn.type = 'button';
      anchorRow.insertAdjacentElement('afterend', caseBtn);
    }

    const lawyerName = (post.retainedBy && post.retainedBy.name) || post.claimedLawyerName || (lc && lc.lawyerName) || '담당 변호사';

    if (isClosed) {
      caseBtn.textContent = `✓ 수임 종료 · ${lawyerName} 만족도 남기기 →`;
      caseBtn.style.cssText = 'display:block; width:100%; margin-top:8px; padding:12px; border-radius:12px; border:none; background:linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%); color:#FFFFFF; font-size:14px; font-weight:800; text-align:center; cursor:pointer; box-shadow:0 4px 12px rgba(30,58,138,0.24);';
      caseBtn.onclick = () => {
        const matched = lawyerAuthCache.lawyers.find((l) => {
          const ln = normNameV125(l.name || l.lawyerName);
          return ln && normNameV125(lawyerName).includes(ln);
        }) || lawyerAuthCache.lawyers[0] || {};
        openLawyerProfileModalV125({
          name: matched.name || matched.lawyerName || lawyerName,
          firm: matched.firm || matched.lawFirm || '소속 법률사무소',
          region: matched.region || matched.district || post.adminDong || '',
          photo: matched.photoUrl || matched.avatar || '',
          fields: Array.isArray(matched.fields) ? matched.fields : [],
          intro: matched.intro || matched.bio || '',
          phone: matched.phone || matched.officePhone || '',
          consultPhone: matched.consultPhone || matched.directPhone || matched.phone || ''
        }, { autoOpenReview: true, contextPost: post });
      };
    } else {
      caseBtn.textContent = `⚖️ ${lawyerName} 수임 진행 중`;
      caseBtn.style.cssText = 'display:block; width:100%; margin-top:8px; padding:11px 12px; border-radius:12px; border:1.5px solid #BFDBFE; background:#F8FAFC; color:#1E40AF; font-size:13.5px; font-weight:800; text-align:center; cursor:pointer;';
      caseBtn.onclick = () => {
        const matched = lawyerAuthCache.lawyers.find((l) => {
          const ln = normNameV125(l.name || l.lawyerName);
          return ln && normNameV125(lawyerName).includes(ln);
        }) || lawyerAuthCache.lawyers[0] || {};
        openLawyerProfileModalV125({
          name: matched.name || matched.lawyerName || lawyerName,
          firm: matched.firm || matched.lawFirm || '소속 법률사무소',
          region: matched.region || matched.district || post.adminDong || '',
          photo: matched.photoUrl || matched.avatar || '',
          fields: Array.isArray(matched.fields) ? matched.fields : [],
          intro: matched.intro || matched.bio || '',
          phone: matched.phone || matched.officePhone || '',
          consultPhone: matched.consultPhone || matched.directPhone || matched.phone || ''
        });
      };
    }
  }

  function cleanRegionLabelV128(raw) {
    return String(raw || '')
      .replace(/주\s*활동\s*지역\s*[:：·•\-]?\s*/g, '')
      .replace(/관할\s*[:：·•\-]?\s*/g, '')
      .replace(/^[\s·•:\-]+/, '')
      .trim();
  }

  function cleanFirmLabelV128(raw) {
    return String(raw || '').replace(/^\(/, '').replace(/\)$/, '').trim();
  }

  function ensureLawtalkBrightV145Styles() {
    if (document.getElementById('lawtalk-v145-styles')) return;
    const style = document.createElement('style');
    style.id = 'lawtalk-v145-styles';
    style.textContent = [
      '.lt145-overlay {',
      '  position: fixed; inset: 0; z-index: 99999; background: rgba(15, 23, 42, 0.56);',
      '  display: flex; align-items: flex-end; justify-content: center; padding: 0; box-sizing: border-box;',
      '}',
      '.lt145-sheet {',
      '  width: 100%; max-width: 480px; height: 96dvh; max-height: 96dvh;',
      '  background: #FFFFFF; border-radius: 20px 20px 0 0; overflow: hidden;',
      '  display: flex; flex-direction: column; box-shadow: 0 -10px 36px rgba(15, 23, 42, 0.22);',
      '  font-family: inherit; color: #0F172A; box-sizing: border-box;',
      '}',
      /* 상단 고정 네비게이션 바 */
      '.lt145-topbar {',
      '  height: 52px; flex-shrink: 0; background: #FFFFFF; border-bottom: 1px solid #F1F5F9;',
      '  display: flex; align-items: center; justify-content: center; position: relative; padding: 0 48px;',
      '}',
      '.lt145-back-btn {',
      '  position: absolute; left: 8px; top: 50%; transform: translateY(-50%);',
      '  width: 38px; height: 38px; border: none; background: transparent; color: #0F172A;',
      '  font-size: 22px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center;',
      '}',
      '.lt145-top-title { font-size: 16px; font-weight: 800; color: #0F172A; letter-spacing: -0.02em; }',
      /* 스크롤 본문 */
      '.lt145-scroll {',
      '  flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; background: #F8FAFC;',
      '}',
      /* 포트레이트 배너 (로톡형 밝은 스튜디오 톤) */
      '.lt145-hero {',
      '  position: relative; width: 100%; height: 220px; background: linear-gradient(180deg, #E2E8F0 0%, #CBD5E1 100%);',
      '  overflow: hidden; display: flex; align-items: center; justify-content: center;',
      '}',
      '.lt145-hero img { width: 100%; height: 100%; object-fit: cover; object-position: center top; display: block; }',
      '.lt145-hero-placeholder {',
      '  display: flex; flex-direction: column; align-items: center; justify-content: center;',
      '  color: #475569; gap: 6px; padding-bottom: 34px;',
      '}',
      '.lt145-hero-avatar {',
      '  width: 74px; height: 74px; border-radius: 999px; background: #FFFFFF;',
      '  border: 2px solid #CBD5E1; display: flex; align-items: center; justify-content: center;',
      '  font-size: 34px; box-shadow: 0 6px 16px rgba(15, 23, 42, 0.08);',
      '}',
      '.lt145-hero-slogan {',
      '  position: absolute; left: 0; right: 0; bottom: 0; padding: 34px 18px 14px 18px;',
      '  background: linear-gradient(180deg, rgba(15, 23, 42, 0) 0%, rgba(15, 23, 42, 0.68) 100%);',
      '  color: #FFFFFF; font-size: 17px; font-weight: 900; line-height: 1.35; letter-spacing: -0.03em;',
      '  word-break: keep-all; box-sizing: border-box;',
      '}',
      /* 3개 탭 바 (변호사홈 / 변호사정보 / 후기) */
      '.lt145-tabs {',
      '  position: sticky; top: 0; z-index: 10; background: #FFFFFF; border-bottom: 1px solid #E2E8F0;',
      '  display: flex; padding: 0 12px; gap: 4px;',
      '}',
      '.lt145-tab {',
      '  flex: 1; height: 46px; border: none; background: transparent; color: #64748B;',
      '  font-size: 14.5px; font-weight: 700; cursor: pointer; position: relative;',
      '  display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap;',
      '}',
      '.lt145-tab.active { color: #0F172A; font-weight: 900; }',
      '.lt145-tab.active::after {',
      '  content: ""; position: absolute; left: 14%; right: 14%; bottom: 0; height: 2.5px;',
      '  background: #0F172A; border-radius: 2px;',
      '}',
      '.lt145-tab-cnt {',
      '  font-size: 11px; font-weight: 800; background: #F1F5F9; color: #475569;',
      '  padding: 1px 7px; border-radius: 999px;',
      '}',
      '.lt145-tab.active .lt145-tab-cnt { background: #EFF6FF; color: #1D4ED8; }',
      /* 탭 섹션 카드 (밝은 화이트) */
      '.lt145-sec { background: #FFFFFF; padding: 18px; margin-bottom: 8px; box-sizing: border-box; }',
      '.lt145-name-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-bottom: 6px; }',
      '.lt145-name { font-size: 22px; font-weight: 900; color: #0F172A; letter-spacing: -0.03em; }',
      '.lt145-cert { display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; font-weight: 800; background: #EFF6FF; color: #1D4ED8; padding: 3px 8px; border-radius: 999px; }',
      '.lt145-firm { font-size: 14.5px; font-weight: 700; color: #334155; margin-bottom: 4px; }',
      '.lt145-addr { font-size: 13px; color: #64748B; font-weight: 500; line-height: 1.45; }',
      /* 53데시벨 무료 법률 대응 배너 (로톡 상담비 영역 대체) */
      '.lt145-free-box {',
      '  margin-top: 14px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px;',
      '  padding: 14px 15px; display: flex; justify-content: space-between; align-items: center; gap: 10px;',
      '}',
      '.lt145-free-price { font-size: 18px; font-weight: 900; color: #1E3A8A; letter-spacing: -0.02em; }',
      '.lt145-free-pill { font-size: 11.5px; font-weight: 800; background: #DBEAFE; color: #1E40AF; padding: 4px 9px; border-radius: 999px; white-space: nowrap; }',
      /* 요약 정보표 */
      '.lt145-kv-row { display: flex; gap: 14px; padding: 6px 0; font-size: 14px; line-height: 1.5; }',
      '.lt145-kv-k { flex: 0 0 46px; font-weight: 800; color: #0F172A; }',
      '.lt145-kv-v { flex: 1; color: #475569; font-weight: 500; word-break: keep-all; }',
      '.lt145-more-btn {',
      '  width: 100%; height: 44px; margin-top: 12px; border-radius: 11px; border: 1px solid #CBD5E1;',
      '  background: #FFFFFF; color: #0F172A; font-size: 14px; font-weight: 700; cursor: pointer;',
      '}',
      /* 파트너 배지 (로톡 배지 섹션 오마주) */
      '.lt145-badge-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 10px; }',
      '.lt145-badge-card {',
      '  background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 6px;',
      '  text-align: center;',
      '}',
      '.lt145-badge-ico { font-size: 22px; margin-bottom: 4px; }',
      '.lt145-badge-t { font-size: 12.5px; font-weight: 800; color: #0F172A; }',
      '.lt145-badge-s { font-size: 11px; color: #64748B; margin-top: 2px; line-height: 1.3; word-break: keep-all; }',
      /* 변호사정보 타임라인 */
      '.lt145-sec-h { font-size: 16.5px; font-weight: 900; color: #0F172A; margin-bottom: 12px; letter-spacing: -0.02em; }',
      '.lt145-sub-h { font-size: 13.5px; font-weight: 800; color: #334155; margin: 12px 0 8px 0; }',
      '.lt145-timeline { border-left: 2px solid #E2E8F0; padding-left: 12px; display: flex; flex-direction: column; gap: 7px; }',
      '.lt145-tl-item { font-size: 13.5px; color: #334155; line-height: 1.5; word-break: keep-all; }',
      /* 후기 탭 키워드 가로 막대 그래프 (로톡 스타일) */
      '.lt145-kw-bars { display: flex; flex-direction: column; gap: 8px; margin: 12px 0 16px 0; }',
      '.lt145-kw-bar-wrap {',
      '  position: relative; height: 38px; border-radius: 10px; background: #F1F5F9;',
      '  overflow: hidden; display: flex; align-items: center; justify-content: space-between; padding: 0 12px;',
      '}',
      '.lt145-kw-bar-fill {',
      '  position: absolute; left: 0; top: 0; bottom: 0; background: #DBEAFE; border-radius: 10px;',
      '}',
      '.lt145-kw-bar-lbl { position: relative; z-index: 2; font-size: 13.5px; font-weight: 700; color: #0F172A; }',
      '.lt145-kw-bar-cnt { position: relative; z-index: 2; font-size: 12px; font-weight: 800; color: #1E40AF; }',
      /* 하단 고정 2버튼 바 (로톡 스타일 상단 안내 문구 포함) */
      '.lt145-bottom-bar {',
      '  flex-shrink: 0; background: #FFFFFF; border-top: 1px solid #E2E8F0;',
      '  padding: 10px 14px max(12px, env(safe-area-inset-bottom)) 14px;',
      '  display: grid; grid-template-columns: 1fr 1.25fr; gap: 9px; box-sizing: border-box;',
      '}',
      '.lt145-cta-col { display: flex; flex-direction: column; align-items: center; gap: 4px; }',
      '.lt145-cta-tip { font-size: 11px; font-weight: 700; color: #64748B; white-space: nowrap; }',
      '.lt145-btn-sub {',
      '  width: 100%; height: 46px; border-radius: 12px; border: 1.5px solid #BFDBFE;',
      '  background: #EFF6FF; color: #1E3A8A; font-size: 14.5px; font-weight: 800;',
      '  cursor: pointer; display: flex; align-items: center; justify-content: center; text-decoration: none; gap: 5px;',
      '}',
      '.lt145-btn-main {',
      '  width: 100%; height: 46px; border-radius: 12px; border: none;',
      '  background: #1E3A8A; color: #FFFFFF; font-size: 14.5px; font-weight: 800;',
      '  cursor: pointer; display: flex; align-items: center; justify-content: center; text-decoration: none; gap: 5px;',
      '  box-shadow: 0 5px 14px rgba(30, 58, 138, 0.22);',
      '}',
      /* 전용맵 둘러보기 풀스크린 스플래시형 (b146) */
      '#modal-lawyer-preview-v125 {',
      '  position: fixed; inset: 0; z-index: 100010; background: #F8FAFC;',
      '  display: flex; justify-content: center; align-items: stretch; padding: 0; box-sizing: border-box;',
      '  contain: layout style paint; will-change: opacity;',
      '}',
      '.pv146-root {',
      '  position: relative; width: 100%; max-width: 480px; height: 100dvh;',
      '  background: #F8FAFC; display: flex; flex-direction: column; overflow: hidden;',
      '  font-family: inherit; box-sizing: border-box;',
      '}',
      '.pv146-topbar {',
      '  display: flex; justify-content: space-between; align-items: center;',
      '  padding: 14px 18px 6px 18px; flex-shrink: 0; z-index: 20;',
      '}',
      '.pv146-badge {',
      '  font-size: 12px; font-weight: 800; color: #1E40AF; background: #DBEAFE;',
      '  padding: 4px 10px; border-radius: 999px; letter-spacing: -0.02em;',
      '}',
      '.pv146-close {',
      '  border: none; background: transparent; color: #334155; font-size: 14.5px;',
      '  font-weight: 800; cursor: pointer; padding: 6px 4px;',
      '}',
      '.pv146-header {',
      '  text-align: center; padding: 6px 18px 4px 18px; flex-shrink: 0; z-index: 20;',
      '}',
      '.pv146-title {',
      '  font-size: clamp(18px, 4.8vw, 21px); font-weight: 900; color: #0F172A;',
      '  letter-spacing: -0.03em; line-height: 1.3; margin-bottom: 5px; word-break: keep-all;',
      '}',
      '.pv146-desc {',
      '  font-size: 13px; font-weight: 600; color: #475569; line-height: 1.48;',
      '  word-break: keep-all; max-width: 340px; margin: 0 auto;',
      '}',
      '.pv146-dots {',
      '  display: flex; justify-content: center; align-items: center; gap: 7px;',
      '  padding: 10px 0 10px 0; flex-shrink: 0; z-index: 20;',
      '}',
      '.pv146-dot {',
      '  width: 7px; height: 7px; border-radius: 999px; background: #CBD5E1;',
      '  border: none; padding: 0; cursor: pointer; transition: all 0.2s ease;',
      '}',
      '.pv146-dot.active { width: 22px; background: #2563EB; }',
      '.pv146-stage {',
      '  position: relative; flex: 1 1 auto; min-height: 0; width: 100%;',
      '  overflow: hidden; display: flex; align-items: stretch; justify-content: center;',
      '  padding: 0 20px; box-sizing: border-box;',
      '}',
      '.pv146-slide {',
      '  display: none; width: 100%; height: 100%; flex-direction: column;',
      '  align-items: center; justify-content: flex-start; box-sizing: border-box;',
      '}',
      '.pv146-slide.active { display: flex; }',
      '.pv146-frame {',
      '  width: 86%; max-width: 340px; height: 100%;',
      '  border-radius: 26px 26px 0 0; background: #FFFFFF;',
      '  border: 1.5px solid #CBD5E1; border-bottom: none;',
      '  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.12);',
      '  overflow: hidden; position: relative; display: flex;',
      '  align-items: flex-start; justify-content: center; box-sizing: border-box;',
      '}',
      '.pv146-frame img {',
      '  width: 100%; height: 100%; object-fit: cover; object-position: top center;',
      '  display: block;',
      '}',
      '.pv146-fallback {',
      '  display: none; width: 100%; height: 100%; padding: 48px 20px;',
      '  flex-direction: column; align-items: center; justify-content: center;',
      '  text-align: center; color: #64748B; font-size: 13.5px; line-height: 1.6; word-break: keep-all;',
      '  box-sizing: border-box;',
      '}',
      '.pv146-footer {',
      '  flex-shrink: 0; background: #FFFFFF; border-top: 1px solid #E2E8F0;',
      '  padding: 12px 18px max(16px, env(safe-area-inset-bottom)) 18px;',
      '  box-sizing: border-box; z-index: 30;',
      '}',
      '.pv146-btn-row { display: flex; align-items: center; gap: 10px; }',
      '.pv146-btn-prev {',
      '  flex: 0 0 82px; height: 48px; border-radius: 13px; border: 1.5px solid #CBD5E1;',
      '  background: #FFFFFF; color: #334155; font-size: 15px; font-weight: 700; cursor: pointer;',
      '}',
      '.pv146-btn-next {',
      '  flex: 1; height: 48px; border-radius: 13px; border: none;',
      '  background: #2563EB; color: #FFFFFF; font-size: 15.5px; font-weight: 800;',
      '  cursor: pointer; letter-spacing: -0.02em; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.22);',
      '}',
      '.pv146-btn-done {',
      '  flex: 1; height: 48px; border-radius: 13px; border: none;',
      '  background: #0F172A; color: #FFFFFF; font-size: 15.5px; font-weight: 800;',
      '  cursor: pointer; letter-spacing: -0.02em;',
      '}',
      '.pv146-sub-link {',
      '  display: none; width: 100%; margin-top: 8px; padding: 6px 4px; border: none;',
      '  background: transparent; color: #2563EB; font-size: 13px; font-weight: 700;',
      '  cursor: pointer; text-align: center;',
      '}',
    ].join('\n');
    document.head.appendChild(style);
  }

  function openLawyerProfileModalV125(info, opts) {
    opts = opts || {};
    ensureSatisfactionV126Styles();
    ensureLawyerProfileV125Styles();
    ensureLawtalkBrightV145Styles();
    const existing = document.getElementById('modal-lawyer-profile-v125');
    if (existing) existing.remove();

    const cleanName = String(info.name || '담당 변호사').trim();
    const titleName = cleanName.includes('변호사') ? cleanName : `${cleanName} 변호사`;
    const cleanFirm = cleanFirmLabelV128(info.firm) || '소속 법률사무소';
    const cleanRegion = cleanRegionLabelV128(info.region) || '담당 관할 구역';
    const cleanAddr = String(info.address || '').trim();
    const slogan = String(info.slogan || '').trim() || '소음 피해 이웃의 권리를 끝까지 대변하겠습니다.';
    const fields = (info.fields && info.fields.length > 0) ? info.fields : ['층간·생활소음 분쟁', '손해배상·내용증명'];
    const rawIntro = String(info.intro || '').replace(/^["“]+|["”]+$/g, '').trim();
    const careers = Array.isArray(info.careers) ? info.careers.filter(Boolean) : [];
    const qualifications = Array.isArray(info.qualifications) ? info.qualifications.filter(Boolean) : [];
    const education = Array.isArray(info.education) ? info.education.filter(Boolean) : [];

    const mainTel = (info.phone || '').replace(/[^0-9-]/g, '');
    const consultTel = (info.consultPhone || info.phone || '').replace(/[^0-9-]/g, '');

    const photoHtml = info.photo
      ? `<img src="${escapeHtmlV121(info.photo)}" alt="${escapeHtmlV121(titleName)}" />`
      : '<div class="lt145-hero-placeholder"><div class="lt145-hero-avatar">⚖️</div><div style="font-size:12px; font-weight:700;">53데시벨 파트너 변호사</div></div>';

    const tagsHtml = fields.map((f) => `<span class="lp125-tag" style="background:#EFF6FF; color:#1E40AF; border-color:#BFDBFE;"># ${escapeHtmlV121(f)}</span>`).join('');
    const mapQuery = encodeURIComponent(cleanAddr || `${cleanRegion} ${cleanFirm}`);

    const overlay = document.createElement('div');
    overlay.id = 'modal-lawyer-profile-v125';
    overlay.className = 'lt145-overlay';

    let activeTab = opts.initialTab || 'home';
    let loadedReviews = [];

    function renderHomeTabHtml() {
      const summaryRows = [
        `<div class="lt145-kv-row"><span class="lt145-kv-k">분야</span><span class="lt145-kv-v">${escapeHtmlV121(fields.join(', '))}</span></div>`,
        careers.length ? `<div class="lt145-kv-row"><span class="lt145-kv-k">경력</span><span class="lt145-kv-v">${escapeHtmlV121(careers[0])}</span></div>` : '',
        `<div class="lt145-kv-row"><span class="lt145-kv-k">소속</span><span class="lt145-kv-v">${escapeHtmlV121(cleanFirm)} · ${escapeHtmlV121(cleanRegion)}</span></div>`,
        education.length ? `<div class="lt145-kv-row"><span class="lt145-kv-k">학력</span><span class="lt145-kv-v">${escapeHtmlV121(education[0])}</span></div>` : ''
      ].join('');

      return [
        '<div class="lt145-sec">',
        '  <div class="lt145-name-row">',
        `    <span class="lt145-name">${escapeHtmlV121(titleName)}</span>`,
        '    <span class="lt145-cert">✓ 53dB 인증</span>',
        '  </div>',
        `  <div class="lt145-firm">${escapeHtmlV121(cleanFirm)}</div>`,
        `  <div class="lt145-addr">📍 ${escapeHtmlV121(cleanAddr || `주 활동지역 · ${cleanRegion}`)}</div>`,
        '  <div class="lt145-free-box">',
        '    <div style="width:100%;">',
        '      <div style="font-size:12.5px; font-weight:700; color:#475569; margin-bottom:3px;">53데시벨 임계치 도달 사건 수임 변호사</div>',
        '      <div class="lt145-free-price" style="font-size:16.5px;">임계치 도달 시 변호사가 데이터를 검토해 수임을 선택합니다</div>',
        '    </div>',
        '  </div>',
        '</div>',
        '<div class="lt145-sec">',
        summaryRows,
        '  <button type="button" class="lt145-more-btn" id="lt145-go-info">변호사정보 자세히 보기 ›</button>',
        '</div>',
        '<div class="lt145-sec">',
        '  <div class="lt145-sec-h">53dB 파트너 배지</div>',
        '  <div class="lt145-badge-grid">',
        '    <div class="lt145-badge-card"><div class="lt145-badge-ico">🛡️</div><div class="lt145-badge-t">자격 검증</div><div class="lt145-badge-s">대한변협 등록 확인</div></div>',
        '    <div class="lt145-badge-card"><div class="lt145-badge-ico">📍</div><div class="lt145-badge-t">지역 전담</div><div class="lt145-badge-s">' + escapeHtmlV121(cleanRegion) + '</div></div>',
        '    <div class="lt145-badge-card"><div class="lt145-badge-ico">⚖️</div><div class="lt145-badge-t">소음 특화</div><div class="lt145-badge-s">검증 데이터 수임</div></div>',
        '  </div>',
        '</div>',
        '<div class="lt145-sec">',
        '  <div class="lt145-sec-h">변호사 소개</div>',
        rawIntro
          ? `  <div class="lp125-intro-text">${escapeHtmlV121(rawIntro)}</div>`
          : '  <div class="lp125-intro-empty">소음 피해 이웃의 일상 회복을 위해 데이터 기반의 신속한 법률 대응을 지원합니다.</div>',
        '</div>'
      ].join('');
    }

    function renderInfoTabHtml() {
      const mkTimeline = (title, items) => {
        if (!items || !items.length) return '';
        return [
          `  <div class="lt145-sub-h">${title}</div>`,
          '  <div class="lt145-timeline">',
          items.map((it) => `    <div class="lt145-tl-item">${escapeHtmlV121(it)}</div>`).join(''),
          '  </div>'
        ].join('');
      };

      const hasCareerBlock = careers.length > 0 || qualifications.length > 0 || education.length > 0;

      return [
        '<div class="lt145-sec">',
        '  <div class="lt145-sec-h">주요 분야</div>',
        `  <div class="lp125-tags">${tagsHtml}</div>`,
        '</div>',
        '<div class="lt145-sec">',
        '  <div class="lt145-sec-h">이력사항</div>',
        hasCareerBlock
          ? [mkTimeline('경력', careers), mkTimeline('자격', qualifications), mkTimeline('학력', education)].join('')
          : '  <div class="lp125-intro-empty">변호사 상세 이력이 업데이트 예정입니다.<br><span style="font-size:12px;">(입점 변호사는 마이페이지 → 내 정보 수정에서 직접 입력 가능)</span></div>',
        '</div>',
        '<div class="lt145-sec">',
        '  <div class="lt145-sec-h">사무실 정보</div>',
        `  <div style="font-size:15.5px; font-weight:800; color:#0F172A; margin-bottom:4px;">${escapeHtmlV121(cleanFirm)}</div>`,
        `  <div style="font-size:13.5px; color:#475569; margin-bottom:10px; line-height:1.5;">${escapeHtmlV121(cleanAddr || `주 활동지역: ${cleanRegion}`)}</div>`,
        '  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding-top:8px; border-top:1px solid #F1F5F9;">',
        `    <span style="font-size:14px; font-weight:800; color:#1E3A8A;">📞 ${escapeHtmlV121(mainTel || '대표전화 등록 준비 중')}</span>`,
        `    <a href="https://map.kakao.com/link/search/${mapQuery}" target="_blank" rel="noopener" style="font-size:12.5px; font-weight:700; color:#2563EB; text-decoration:none;">카카오맵으로 보기 ›</a>`,
        '  </div>',
        '</div>'
      ].join('');
    }

    function renderReviewsTabHtml() {
      const st = computeSatisfactionStats(loadedReviews);
      const medals = ['🥇', '🥈', '🥉'];
      const tagMap = {};
      loadedReviews.forEach((r) => {
        (r.aiTags || []).forEach((t) => { tagMap[t] = (tagMap[t] || 0) + 1; });
      });
      const sortedTags = Object.entries(tagMap).sort((a, b) => b[1] - a[1]);
      const maxTagCnt = sortedTags.length ? sortedTags[0][1] : 1;

      const kwBarsHtml = sortedTags.length
        ? [
          '<div style="font-size:13px; font-weight:700; color:#475569; margin-top:4px;">후기에서 자주 언급된 키워드에요.</div>',
          '<div class="lt145-kw-bars">',
          sortedTags.map(([tag, cnt], idx) => {
            const pct = Math.max(24, Math.round((cnt / maxTagCnt) * 100));
            const prefix = idx < 3 ? `${medals[idx]} ` : '';
            return [
              '<div class="lt145-kw-bar-wrap">',
              `  <div class="lt145-kw-bar-fill" style="width:${pct}%;"></div>`,
              `  <span class="lt145-kw-bar-lbl">${prefix}${escapeHtmlV121(tag)}</span>`,
              `  <span class="lt145-kw-bar-cnt">${cnt}명</span>`,
              '</div>'
            ].join('');
          }).join(''),
          '</div>'
        ].join('')
        : '<div style="background:#F8FAFC; border:1px dashed #CBD5E1; border-radius:12px; padding:18px 14px; text-align:center; color:#64748B; font-size:13.5px; margin:12px 0;">아직 등록된 소음 해결 후기가 없습니다.<br><span style="font-size:12px; color:#94A3B8;">수임 종료 후 피해 주민이 남긴 후기가 AI 분석되어 표시됩니다.</span></div>';

      const listHtml = loadedReviews.map((r) => {
        const isSat = r.sentiment === 'satisfied';
        return [
          '<div class="sat126-rev-item" style="margin-bottom:8px;">',
          '  <div class="sat126-rev-head">',
          `    <span class="sat126-rev-badge ${isSat ? 'sat' : 'unsat'}">${isSat ? '😊 만족' : '😞 아쉬움'} · AI ${r.aiScore}점</span>`,
          `    <span style="color:#64748B; font-weight:600;">${escapeHtmlV121(r.caseLabel || '의뢰인')}</span>`,
          '  </div>',
          `  <div class="sat126-rev-txt">"${escapeHtmlV121(r.text)}"</div>`,
          '</div>'
        ].join('');
      }).join('');

      return [
        '<div class="lt145-sec">',
        '  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">',
        '    <div>',
        '      <div class="lt145-sec-h" style="margin-bottom:2px;">의뢰인 후기를 확인하세요.</div>',
        st.count > 0
          ? `      <div style="font-size:13px; font-weight:700; color:#1E40AF;">AI 평균 만족도 ${st.avgScore}점 · 만족률 ${st.satisfiedRate}% (${st.count}명)</div>`
          : '      <div style="font-size:12.5px; color:#64748B;">실제 소음 해결 주민 후기 기반 AI 집계</div>',
        '    </div>',
        '    <button type="button" class="sat126-write-btn" id="sat126-open-composer" style="background:#1E3A8A;">만족도 평가</button>',
        '  </div>',
        kwBarsHtml,
        listHtml,
        '</div>'
      ].join('');
    }

    overlay.innerHTML = [
      '<div class="lt145-sheet">',
      '  <div class="lt145-topbar">',
      '    <button type="button" class="lt145-back-btn" id="lp125-close-btn" aria-label="닫기">‹</button>',
      `    <div class="lt145-top-title">${escapeHtmlV121(titleName)}</div>`,
      '  </div>',
      '  <div class="lt145-scroll" id="lt145-scroll">',
      '    <div class="lt145-hero">',
      `      ${photoHtml}`,
      `      <div class="lt145-hero-slogan">${escapeHtmlV121(slogan)}</div>`,
      '    </div>',
      '    <div class="lt145-tabs">',
      '      <button type="button" class="lt145-tab active" data-lt-tab="home">변호사홈</button>',
      '      <button type="button" class="lt145-tab" data-lt-tab="info">변호사정보</button>',
      '      <button type="button" class="lt145-tab" data-lt-tab="reviews">후기 <span class="lt145-tab-cnt" id="lt145-rev-cnt">0</span></button>',
      '    </div>',
      '    <div id="lt145-tab-body"></div>',
      '  </div>',
      '  <div class="lt145-bottom-bar">',
      '    <div class="lt145-cta-col">',
      '      <span class="lt145-cta-tip">정식 상담 전 미리 점검</span>',
      mainTel
        ? `      <a class="lt145-btn-sub" href="tel:${escapeHtmlV121(mainTel)}">📞 대표전화</a>`
        : '      <button type="button" class="lt145-btn-sub" id="lp125-no-tel">📞 대표전화</button>',
      '    </div>',
      '    <div class="lt145-cta-col">',
      '      <span class="lt145-cta-tip">정확한 법률 조언이 필요하다면</span>',
      consultTel
        ? `      <a class="lt145-btn-main" href="tel:${escapeHtmlV121(consultTel)}">💬 상담안내전용전화</a>`
        : '      <button type="button" class="lt145-btn-main" id="lp125-no-consult">💬 상담안내전용전화</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector('#lp125-close-btn').onclick = close;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });

    const noTel = overlay.querySelector('#lp125-no-tel');
    if (noTel) noTel.onclick = () => safeToast('등록된 대표전화 번호가 아직 없습니다.');
    const noConsult = overlay.querySelector('#lp125-no-consult');
    if (noConsult) noConsult.onclick = () => safeToast('등록된 상담안내전용전화 번호가 아직 없습니다.');

    const tabBtns = Array.from(overlay.querySelectorAll('[data-lt-tab]'));
    const tabBody = overlay.querySelector('#lt145-tab-body');
    const revCntEl = overlay.querySelector('#lt145-rev-cnt');
    const lawyerKey = normNameV125(info.name) || 'lawyer';

    function renderActiveTab() {
      tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.ltTab === activeTab));
      if (revCntEl) revCntEl.textContent = String(loadedReviews.length);

      if (activeTab === 'home') {
        tabBody.innerHTML = renderHomeTabHtml();
        const goInfo = tabBody.querySelector('#lt145-go-info');
        if (goInfo) {
          goInfo.onclick = () => {
            activeTab = 'info';
            renderActiveTab();
            const sc = overlay.querySelector('#lt145-scroll');
            if (sc) sc.scrollTop = 210;
          };
        }
      } else if (activeTab === 'info') {
        tabBody.innerHTML = renderInfoTabHtml();
      } else {
        tabBody.innerHTML = renderReviewsTabHtml();
        const writeBtn = tabBody.querySelector('#sat126-open-composer');
        if (writeBtn) {
          writeBtn.onclick = () => {
            openReviewComposerV126(info, opts.contextPost || null, refreshReviews);
          };
        }
      }
    }

    tabBtns.forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.ltTab;
        renderActiveTab();
      };
    });

    async function refreshReviews() {
      loadedReviews = await loadLawyerReviewsFor(lawyerKey);
      renderActiveTab();
    }

    renderActiveTab();
    refreshReviews();

    if (opts.autoOpenReview) {
      activeTab = 'reviews';
      renderActiveTab();
      setTimeout(() => {
        openReviewComposerV126(info, opts.contextPost || null, refreshReviews);
      }, 180);
    }
  }

  function openLawyerMapPreviewModalV125() {
    // 이미 둘러보기 모달이 열려 있으면 중복 오픈(1번 화면 리셋) 차단
    if (document.getElementById('modal-lawyer-preview-v125')) return;

    ensureLawyerProfileV125Styles();
    ensureLawtalkBrightV145Styles();

    const slides = [
      {
sources: ['./lawyer-preview-1.png?v=1.1.0'],
        title: '관심 지역 소음 지도, 핵심 사건 카드',
        desc: '신뢰지수(NRI) 70점 이상 검증 사건만 표시'
      },
      {
sources: ['./lawyer-preview-2.png?v=1.1.0'],
        title: '임계치 도달 사건 원클릭 수임',
        desc: 'NRI 90점 이상 사건에 수임하기 버튼 노출'
      },
      {
sources: ['./lawyer-preview-3.png?v=1.1.0'],
        title: '임계치 사건 상세 정보',
        desc: 'NRI 점수, 24시간 소음패턴, 참여 임계치 정보'
      }
    ];

    const dotsHtml = slides.map((_, idx) =>
      `<button type="button" class="pv146-dot ${idx === 0 ? 'active' : ''}" data-pv-dot="${idx}" aria-label="${idx + 1}번 미리보기"></button>`
    ).join('');

    const slidesHtml = slides.map((s, idx) => [
      `<div class="pv146-slide ${idx === 0 ? 'active' : ''}" data-pv-slide="${idx}">`,
      '  <div class="pv146-frame">',
      `    <img data-pv-img="${idx}" alt="${escapeHtmlV121(s.title)}" loading="${idx === 0 ? 'eager' : 'lazy'}" fetchpriority="${idx === 0 ? 'high' : 'low'}" decoding="${idx === 0 ? 'sync' : 'async'}" />`,
      '    <div class="pv146-fallback" data-pv-fb="' + idx + '">',
      '      <div style="font-size:32px; margin-bottom:10px;">🗺️</div>',
      '      <div style="font-weight:800; color:#334155; margin-bottom:4px;">미리보기 이미지 준비 중</div>',
      `      <div style="font-size:12px; color:#94A3B8;">lawyer-preview-${idx + 1}.jpg 업로드 시 화면이 표시됩니다.</div>`,
      '    </div>',
      '  </div>',
      '</div>'
    ].join('')).join('');

    const overlay = document.createElement('div');
    overlay.id = 'modal-lawyer-preview-v125';

    overlay.innerHTML = [
      '<div class="pv146-root">',
      '  <div class="pv146-topbar">',
      `    <span class="pv146-badge" id="pv146-badge">변호사 전용맵 둘러보기 1/${slides.length}</span>`,
      '    <button type="button" class="pv146-close" id="lp125-prev-close" aria-label="닫기">닫기 ✕</button>',
      '  </div>',
      '  <div class="pv146-header">',
      `    <div class="pv146-title" id="pv146-title">${escapeHtmlV121(slides[0].title)}</div>`,
      `    <div class="pv146-desc" id="pv146-desc">${escapeHtmlV121(slides[0].desc)}</div>`,
      '  </div>',
      `  <div class="pv146-dots">${dotsHtml}</div>`,
      `  <div class="pv146-stage" id="pv146-stage">${slidesHtml}</div>`,
      '  <div class="pv146-footer">',
      '    <div class="pv146-btn-row">',
      '      <button type="button" class="pv146-btn-prev" id="pv146-prev" style="display:none;">이전</button>',
      '      <button type="button" class="pv146-btn-next" id="pv146-next">다음</button>',
      '    </div>',
      '    <button type="button" class="pv146-sub-link" id="lp125-prev-apply">변호사이신가요? 무료 입점 신청 안내 ›</button>',
      '  </div>',
      '</div>'
    ].join('');

    document.body.appendChild(overlay);

    // 각 슬라이드 이미지 순차 폴백 로드 (.jpg -> .png -> 깔끔한 안내)
    slides.forEach((s, idx) => {
      const imgEl = overlay.querySelector(`[data-pv-img="${idx}"]`);
      const fbEl = overlay.querySelector(`[data-pv-fb="${idx}"]`);
      if (!imgEl) return;
      let srcIdx = 0;
      const tryNext = () => {
        if (srcIdx >= s.sources.length) {
          imgEl.style.display = 'none';
          if (fbEl) fbEl.style.display = 'flex';
          return;
        }
        imgEl.src = s.sources[srcIdx++];
      };
      imgEl.onerror = tryNext;
      tryNext();
    });

    const close = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      overlay.remove();
    };
    overlay.querySelector('#lp125-prev-close').addEventListener('click', close);

    let cur = 0;
    let lastNavTs = 0;
    const total = slides.length;
    const badgeEl = overlay.querySelector('#pv146-badge');
    const titleEl = overlay.querySelector('#pv146-title');
    const descEl = overlay.querySelector('#pv146-desc');
    const prevBtn = overlay.querySelector('#pv146-prev');
    const nextBtn = overlay.querySelector('#pv146-next');
    const applyLink = overlay.querySelector('#lp125-prev-apply');
    const slideEls = Array.from(overlay.querySelectorAll('[data-pv-slide]'));
    const dotEls = Array.from(overlay.querySelectorAll('[data-pv-dot]'));

    function renderSlide(i) {
      const nextIndex = Math.max(0, Math.min(total - 1, Number(i) || 0));
      cur = nextIndex;
      overlay.dataset.pvCur = String(cur);
      const cfg = slides[cur];
      if (badgeEl) badgeEl.textContent = `변호사 전용맵 둘러보기 ${cur + 1}/${total}`;
      titleEl.textContent = cfg.title;
      descEl.textContent = cfg.desc;
      slideEls.forEach((el, idx) => el.classList.toggle('active', idx === cur));
      dotEls.forEach((el, idx) => el.classList.toggle('active', idx === cur));

      prevBtn.style.display = cur === 0 ? 'none' : 'block';
      const isLast = cur === total - 1;
      nextBtn.textContent = isLast ? '둘러보기 닫기' : '다음';
      nextBtn.className = isLast ? 'pv146-btn-done' : 'pv146-btn-next';
      applyLink.style.display = isLast ? 'block' : 'none';
    }

    prevBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const now = Date.now();
      if (now - lastNavTs < 200) return;
      lastNavTs = now;
      if (cur > 0) renderSlide(cur - 1);
    });

    nextBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const now = Date.now();
      if (now - lastNavTs < 200) return;
      lastNavTs = now;
      if (cur < total - 1) {
        renderSlide(cur + 1);
      } else {
        close();
      }
    });

    dotEls.forEach((d, idx) => {
      d.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        renderSlide(idx);
      });
    });

    // 스와이프: touchstart가 stage 안에서 시작된 경우에만 처리 (sx=null 가드로 1번 튕김 원천 차단)
    let sx = null;
    const stage = overlay.querySelector('#pv146-stage');
    stage.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1) sx = e.touches[0].clientX;
      else sx = null;
    }, { passive: true });
    stage.addEventListener('touchcancel', () => { sx = null; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (sx === null || !e.changedTouches || !e.changedTouches[0]) {
        sx = null;
        return;
      }
      const dx = e.changedTouches[0].clientX - sx;
      sx = null;
      if (dx < -45 && cur < total - 1) renderSlide(cur + 1);
      else if (dx > 45 && cur > 0) renderSlide(cur - 1);
    }, { passive: true });

    applyLink.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      close();
      const applyBtn = Array.from(document.querySelectorAll('button')).find((b) => {
        const t = (b.textContent || '').replace(/\s+/g, '');
        return t.includes('입점신청') || t.includes('변호사입점') || t.includes('무료입점') || t === '+입점';
      });
      if (applyBtn) applyBtn.click();
      else safeToast('상단 [+ 입점] 버튼에서 무료로 입점 신청하실 수 있습니다.');
    });

    renderSlide(0);
  }

  function extractCardLawyerInfoV128(card) {
    const rawText = (card.innerText || card.textContent || '').trim();
    const lines = rawText.split(/\n+/).map((s) => s.trim()).filter(Boolean);

    // 1) 카드 DOM에서 순수 이름/사무소/지역/소개 먼저 추출 (안내 배너 문구 원천 제외)
    const isBannerNoise = (l) => /임계치|수임료|선별|전용맵|입점|둘러보기/.test(l);
    const domName = lines.find((l) => !isBannerNoise(l) && l.includes('변호사') && l.length <= 26) || '';
    const domNameShort = normNameV125(domName.replace(/\([^)]*\)/g, ''));

    // 2) 실시간 state.experts + Firestore lawyers 문서에서 이 카드의 변호사와 정확히 매칭
    syncLawyerAuthFromLiveStateB143();
    const matched = (lawyerAuthCache.lawyers || []).find((l) => {
      const nm = String(l.name || l.lawyerName || '').trim();
      const nmShort = normNameV125(nm);
      const firm = String(l.firm || l.lawFirm || l.office || '').trim();
      if (domNameShort && nmShort && domNameShort === nmShort) return true;
      if (nmShort && nmShort.length >= 2 && rawText.includes(nmShort)) return true;
      if (firm && firm.length >= 3 && rawText.includes(firm)) return true;
      return false;
    }) || null;
    const domFirm = lines.find((l) => !isBannerNoise(l) && /법률|법무|사무소|로펌/.test(l) && l.length <= 30) || '';
    const domRegion = lines.find((l) => !isBannerNoise(l) && (/활동\s*지역|관할/.test(l) || (/[시군구]/.test(l) && !l.includes('변호사') && !l.includes('사무소') && l.length <= 28))) || '';
    const domQuote = lines.find((l) => !isBannerNoise(l) && (l.startsWith('"') || l.startsWith('“')) && l.length >= 6) || '';

    const finalName = (matched && (matched.name || matched.lawyerName)) || domName || '담당 변호사';
    const finalFirm = cleanFirmLabelV128((matched && (matched.firm || matched.lawFirm || matched.office)) || domFirm);
    const finalRegion = cleanRegionLabelV128((matched && (matched.region || matched.district || matched.area)) || domRegion);

    const imgEl = card.querySelector('img');
    const photo = (matched && (matched.photoUrl || matched.photo || matched.avatar)) || (imgEl && imgEl.src && !imgEl.src.includes('icon-192') ? imgEl.src : '');

    let fields = [];
    if (matched) {
      if (Array.isArray(matched.fields) && matched.fields.length) fields = matched.fields;
      else if (typeof matched.fields === 'string' && matched.fields.trim()) fields = matched.fields.split(/[,·\/]+/).map((s) => s.trim()).filter(Boolean);
      else if (Array.isArray(matched.specialties) && matched.specialties.length) fields = matched.specialties;
      else if (typeof matched.specialties === 'string' && matched.specialties.trim()) fields = matched.specialties.split(/[,·\/]+/).map((s) => s.trim()).filter(Boolean);
    }

    const splitLinesB145 = (v) => {
      if (Array.isArray(v)) return v.map((s) => String(s || '').trim()).filter(Boolean);
      if (typeof v === 'string' && v.trim()) return v.split(/\n+/).map((s) => s.trim()).filter(Boolean);
      return [];
    };

    const intro = (matched && (matched.intro || matched.bio || matched.message || matched.oneLine || matched.description)) || domQuote || '';
    const slogan = (matched && (matched.slogan || matched.tagline || matched.headline)) || domQuote || '';
    const address = (matched && (matched.address || matched.officeAddr || matched.officeAddress)) || '';
    const careers = matched ? splitLinesB145(matched.careers || matched.career) : [];
    const qualifications = matched ? splitLinesB145(matched.qualifications || matched.licenses) : [];
    const education = matched ? splitLinesB145(matched.education || matched.edu) : [];
    const phone = (matched && (matched.phone || matched.officePhone || matched.tel || matched.mainPhone)) || '';
    const consultPhone = (matched && (matched.consultPhone || matched.directPhone || matched.mobile || matched.phone)) || phone;

    return {
      name: finalName,
      firm: finalFirm,
      region: finalRegion,
      photo,
      fields,
      intro,
      slogan,
      address,
      careers,
      qualifications,
      education,
      phone,
      consultPhone
    };
  }


  /* =========================================================================
     0-6B. 앱 전체 보라색 제거 → 블루 컬러 통일 + 변호사 목록 카드형 UI & 정보/버튼 구별 (b147)
     ========================================================================= */


  /* =========================================================================
     0-6C. 전 화면·탭 전환 보라색 잔상/깜빡임 0ms 완전 근절 엔진 (b153)
           1) 수학적 보라색 판별(임의의 Hex·RGB·RGBA 보라/바이올렛/인디고/라벤더 전부 포착)
           2) <style> + 외부 <link rel="stylesheet"> (document.styleSheets 전체 cssRules) + :root CSS 변수 즉시 치환
           3) Element.prototype.innerHTML 보라색 인라인 style/fill/stroke 0ms 선차단
           4) 숨겨진 화면(hidden) 포함 전체 DOM 사전 정화 + style/class/hidden 변화 즉시 반영
     ========================================================================= */
  function mapPurpleRgbToBlueB153(r, g, b) {
    // 명백한 보라/바이올렛/라벤더/인디고 계열 수학적 판별 (파랑·빨강이 초록보다 뚜렷하게 높고 보라 톤일 때)
    const isDarkOrMidPurple = (b > g + 26 && r > g + 14 && r <= b + 35 && !(r > 200 && g < 80 && b < 130));
    const isLightLavender = (b >= 228 && r >= 198 && g < b - 8 && r > g + 4);
    if (!isDarkOrMidPurple && !isLightLavender) return null;

    const lum = (0.299 * r) + (0.587 * g) + (0.114 * b);
    if (lum >= 228) return { hex: '#EFF6FF', r: 239, g: 246, b: 255 };
    if (lum >= 190) return { hex: '#DBEAFE', r: 219, g: 234, b: 254 };
    if (lum >= 155) return { hex: '#BFDBFE', r: 191, g: 219, b: 254 };
    if (lum >= 115) return { hex: '#3B82F6', r: 59, g: 130, b: 246 };
    if (lum >= 72) return { hex: '#2563EB', r: 37, g: 99, b: 235 };
    return { hex: '#1E3A8A', r: 30, g: 58, b: 138 };
  }

  function replaceAnyPurpleColorsInCssTextB153(cssText) {
    if (!cssText || (cssText.indexOf('#') === -1 && cssText.indexOf('rgb') === -1 && cssText.indexOf('RGB') === -1)) {
      return cssText;
    }
    let out = cssText.replace(/#([0-9a-fA-F]{6})\b/g, (full, hex) => {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const mapped = mapPurpleRgbToBlueB153(r, g, b);
      return mapped ? mapped.hex : full;
    });
    out = out.replace(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)/gi, (full, rs, gs, bs, a) => {
      const mapped = mapPurpleRgbToBlueB153(parseInt(rs, 10), parseInt(gs, 10), parseInt(bs, 10));
      if (!mapped) return full;
      return a !== undefined ? `rgba(${mapped.r}, ${mapped.g}, ${mapped.b}, ${a})` : `rgb(${mapped.r}, ${mapped.g}, ${mapped.b})`;
    });
    return out;
  }

  function sanitizeCssRuleListB153(rules) {
    if (!rules) return;
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      if (!rule) continue;
      if (rule.cssRules && rule.cssRules.length) {
        sanitizeCssRuleListB153(rule.cssRules);
      }
      if (rule.style && rule.style.cssText) {
        const orig = rule.style.cssText;
        const next = replaceAnyPurpleColorsInCssTextB153(orig);
        if (next !== orig) {
          try { rule.style.cssText = next; } catch (e) {}
        }
      }
    }
  }

  function neutralizeAllPurpleStylesheetsB153() {
    try {
      // 1) 동적 <style> 태그 중 보라색이 남은 경우만 치환 (index.html #app-main-style 재파싱 깜빡임 원천 차단)
      document.querySelectorAll('style').forEach((stEl) => {
        if (stEl.id === 'app-main-style' || stEl.id === 'blue-unify-b147-styles' || stEl.id === 'lawyer-map-b134-styles') return;
        const txt = stEl.textContent || '';
        if (!txt) return;
        const next = replaceAnyPurpleColorsInCssTextB153(txt);
        if (next !== txt) {
          stEl.textContent = next;
        }
      });

      // 2) 외부 <link rel="stylesheet"> 포함 모든 document.styleSheets의 cssRules 직접 치환
      if (document.styleSheets) {
        for (let i = 0; i < document.styleSheets.length; i++) {
          const sheet = document.styleSheets[i];
          if (!sheet) continue;
          if (sheet.ownerNode && (sheet.ownerNode.id === 'blue-unify-b147-styles' || sheet.ownerNode.id === 'lawyer-map-b134-styles')) continue;
          try {
            const rules = sheet.cssRules || sheet.rules;
            if (rules && rules.length) sanitizeCssRuleListB153(rules);
          } catch (e) {
            // cross-origin stylesheet (Google Fonts 등) 무시
          }
        }
      }

      // 3) :root CSS 커스텀 프로퍼티(--purple, --lawyer 등) 보라색 값 즉시 블루로 오버라이드
      try {
        const rootSt = window.getComputedStyle(document.documentElement);
        for (let i = 0; i < rootSt.length; i++) {
          const prop = rootSt[i];
          if (!prop || !prop.startsWith('--')) continue;
          const val = rootSt.getPropertyValue(prop);
          if (!val) continue;
          const nextVal = replaceAnyPurpleColorsInCssTextB153(val);
          if (nextVal !== val) {
            document.documentElement.style.setProperty(prop, nextVal.trim(), 'important');
          }
        }
      } catch (e) {}

      // 4) html / body / theme-color 보라색 배경 잔상 원천 차단
      [document.documentElement, document.body].forEach((node) => {
        if (!node) return;
        try {
          const cs = window.getComputedStyle(node);
          if (cs.backgroundColor && isPurpleRgbB147(cs.backgroundColor)) {
            setImp(node, 'background-color', '#F8FAFC');
          }
          if (cs.backgroundImage && cs.backgroundImage !== 'none') {
            const nextBg = replaceAnyPurpleColorsInCssTextB153(cs.backgroundImage);
            if (nextBg !== cs.backgroundImage) setImp(node, 'background-image', nextBg);
          }
        } catch (e) {}
      });
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
        const c = m.getAttribute('content') || '';
        const nextC = replaceAnyPurpleColorsInCssTextB153(c);
        if (nextC !== c) m.setAttribute('content', nextC);
      });
    } catch (err) {
      console.warn('[53dB v1.0.0+b156] stylesheet neutralize warning:', err);
    }
  }

  // Element.prototype.innerHTML 선차단: 원앱 JS가 화면/탭 전환 시 인라인 보라색 HTML을 삽입하는 순간 0ms로 블루 치환
  let innerHtmlHookedB153 = false;
  function hookInnerHtmlAntiPurpleB153() {
    if (innerHtmlHookedB153) return;
    innerHtmlHookedB153 = true;
    try {
      const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      if (!desc || !desc.set || !desc.get) return;
      Object.defineProperty(Element.prototype, 'innerHTML', {
        configurable: true,
        enumerable: desc.enumerable,
        get: function () {
          return desc.get.call(this);
        },
        set: function (val) {
          if (typeof val === 'string' && val.length > 10 && val.length < 60000 && (val.indexOf('#') !== -1 || val.indexOf('rgb') !== -1)) {
            if (this.id !== 'blue-unify-b147-styles' && this.id !== 'lawyer-map-b134-styles') {
              // style="..." / fill="..." / stroke="..." / <style>...</style> 내부의 보라색만 안전하게 치환
              const cleaned = val
                .replace(/(style|fill|stroke)\s*=\s*(["'])([^"']*)\2/gi, (m, attr, q, body) => {
                  const nextBody = replaceAnyPurpleColorsInCssTextB153(body);
                  return nextBody === body ? m : `${attr}=${q}${nextBody}${q}`;
                })
                .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, open, body, close) => {
                  const nextBody = replaceAnyPurpleColorsInCssTextB153(body);
                  return nextBody === body ? m : `${open}${nextBody}${close}`;
                });
              return desc.set.call(this, cleaned);
            }
          }
          return desc.set.call(this, val);
        }
      });
    } catch (e) {
      console.warn('[53dB v1.0.0+b156] innerHTML hook warning:', e);
    }
  }

  function sanitizeInlinePurplesFastB153(root) {
    if (!root || !root.querySelectorAll) return;
    const nodes = root.querySelectorAll('[style], [fill], [stroke]');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.closest && (el.closest('#screen-splash') || el.closest('#modal-lawyer-preview-v125'))) continue;
      const stAttr = el.getAttribute('style');
      if (stAttr && (stAttr.indexOf('#') !== -1 || stAttr.indexOf('rgb') !== -1)) {
        const nextSt = replaceAnyPurpleColorsInCssTextB153(stAttr);
        if (nextSt !== stAttr) el.setAttribute('style', nextSt);
      }
      ['fill', 'stroke'].forEach((attr) => {
        const v = el.getAttribute(attr);
        if (v && (v.indexOf('#') !== -1 || v.indexOf('rgb') !== -1)) {
          const nextV = replaceAnyPurpleColorsInCssTextB153(v);
          if (nextV !== v) el.setAttribute(attr, nextV);
        }
      });
    }
  }

  function neutralizeBasePurpleStylesheetsB152() {
    neutralizeAllPurpleStylesheetsB153();
  }

  function ensureBlueThemeUnifyB147Styles() {
    if (document.getElementById('blue-unify-b147-styles')) return;
    const style = document.createElement('style');
    style.id = 'blue-unify-b147-styles';
    style.textContent = [
      /* 0) 화면 전환 시 바탕 보라색 잔상 원천 방지 */
      'html, body { background-color: #F8FAFC !important; }',
      /* 1) 변호사 전용 맵 상단/범례/인디케이터 보라색 → 블루 통일 */
      '#lmap-region-badge { color: #1E40AF !important; background: #EFF6FF !important; border: 1px solid #BFDBFE !important; }',
      '#btn-lmap-center-hall { color: #1E3A8A !important; border-color: #BFDBFE !important; background: #FFFFFF !important; }',
      '#btn-lmap-fit-all { color: #1E3A8A !important; border-color: #BFDBFE !important; background: #EFF6FF !important; }',
      '#lmap-case-indicator { background: transparent !important; border: none !important; box-shadow: none !important; border-radius: 0 !important; padding: 0 2px !important; color: #64748B !important; font-size: 13px !important; font-weight: 800 !important; letter-spacing: 0.02em !important; }',
      '#lmap-total-scope-badge { color: #2563EB !important; }',
      /* 2) 소음 해결 변호사 탭 상단 버튼 (보조 버튼 표준: 흰 배경 + 블루 테두리 + 블루 글씨) */
      '.lt147-top-outline-btn {',
      '  background: #FFFFFF !important; color: #1E3A8A !important;',
      '  border: 1.5px solid #BFDBFE !important; border-radius: 10px !important;',
      '  font-weight: 800 !important;',
      '}',
      '.lt147-top-ghost-btn {',
      '  color: #2563EB !important; font-weight: 800 !important;',
      '}',
      /* 2-1) 활동 변호사 / 쉬운 소음 판례 탭 보라색 밑줄 → 블루 통일 */
      '.lt148-tab-blue {',
      '  border-bottom-color: #2563EB !important;',
      '}',
      '.lt148-tab-blue::after, .lt148-tab-blue::before {',
      '  background: #2563EB !important;',
      '  background-color: #2563EB !important;',
      '}',
      /* 3) 변호사 목록: 소음카드와 동일한 클릭형 카드 스타일 적용 (불필요한 여백 제거) */
      '.lt147-lawyer-card {',
      '  background: #FFFFFF !important;',
      '  border: 1.5px solid #E2E8F0 !important;',
      '  border-radius: 16px !important;',
      '  padding: 13px 14px 11px 14px !important;',
      '  margin: 0 12px 10px 12px !important;',
      '  box-shadow: 0 3px 10px rgba(15, 23, 42, 0.06) !important;',
      '  transition: transform 0.14s ease, border-color 0.14s ease !important;',
      '  box-sizing: border-box !important;',
      '  position: relative !important;',
      '}',
      '.lt147-lawyer-card:active {',
      '  transform: scale(0.99) !important;',
      '  border-color: #93C5FD !important;',
      '}',
      /* 단순 상태 안내 + 프로필 보기 1줄 통합 행 */
      '.lt147-status-plain {',
      '  background: transparent !important;',
      '  border: none !important;',
      '  border-top: 1px solid #F1F5F9 !important;',
      '  border-radius: 0 !important;',
      '  padding: 9px 0 0 0 !important;',
      '  margin: 10px 0 0 0 !important;',
      '  color: #64748B !important;',
      '  font-size: 12.5px !important;',
      '  font-weight: 600 !important;',
      '  box-shadow: none !important;',
      '  display: flex !important;',
      '  align-items: center !important;',
      '  justify-content: space-between !important;',
      '  gap: 8px !important;',
      '  width: 100% !important;',
      '  box-sizing: border-box !important;',
      '}',
      '.lt148-status-txt {',
      '  flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;',
      '  color: #64748B; font-size: 12.5px; font-weight: 600;',
      '}',
      '.lt148-inline-profile-btn {',
      '  flex: 0 0 auto; white-space: nowrap; font-size: 12.5px; font-weight: 800;',
      '  color: #2563EB; letter-spacing: -0.02em;',
      '}',
      /* 하단 빈 변호사 카드 자리 (입점 대기 슬롯) */
      '.lt148-empty-slot-card {',
      '  background: #F8FAFC !important;',
      '  border: 1.5px dashed #CBD5E1 !important;',
      '  border-radius: 16px !important;',
      '  padding: 13px 14px 11px 14px !important;',
      '  margin: 0 12px 14px 12px !important;',
      '  box-sizing: border-box !important;',
      '  cursor: pointer !important;',
      '  transition: border-color 0.14s ease, background 0.14s ease !important;',
      '}',
      '.lt148-empty-slot-card:active {',
      '  border-color: #93C5FD !important;',
      '  background: #EFF6FF !important;',
      '}',
      '.lt148-slot-top { display: flex; align-items: flex-start; gap: 12px; }',
      '.lt148-slot-avatar {',
      '  width: 68px; height: 78px; border-radius: 12px; background: #E2E8F0;',
      '  display: flex; align-items: center; justify-content: center; flex-shrink: 0;',
      '  color: #94A3B8;',
      '}',
      '.lt148-slot-info { flex: 1; min-width: 0; }',
      '.lt148-slot-region { font-size: 12.5px; font-weight: 700; color: #94A3B8; margin-bottom: 4px; }',
      '.lt148-slot-name { font-size: 17px; font-weight: 900; color: #64748B; margin-bottom: 5px; letter-spacing: -0.02em; }',
      '.lt148-slot-desc { font-size: 13.5px; color: #94A3B8; line-height: 1.48; min-height: 40px; }',
      '.lt148-slot-foot {',
      '  margin-top: 8px; padding-top: 8px; border-top: 1px solid #E2E8F0;',
      '  display: flex; align-items: center; justify-content: space-between; gap: 8px;',
      '}',
      /* '입점 계정' 단순 상태 라벨 (채움 버튼 형태 → 얇은 텍스트 배지로 힘 빼기) */
      '.lt147-own-tag {',
      '  background: #F1F5F9 !important;',
      '  color: #475569 !important;',
      '  border: 1px solid #CBD5E1 !important;',
      '  font-size: 11px !important;',
      '  font-weight: 700 !important;',
      '  box-shadow: none !important;',
      '}',
      /* '내 전용맵 진입 ›' 실제 실행 버튼 (선명한 블루 단색 채움 + 흰 글씨) */
      '.lt147-map-cta {',
      '  background: #2563EB !important;',
      '  color: #FFFFFF !important;',
      '  border: none !important;',
      '  border-radius: 999px !important;',
      '  padding: 5px 11px !important;',
      '  font-size: 12px !important;',
      '  font-weight: 800 !important;',
      '  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.24) !important;',
      '}',
      /* 카드 우측 하단 클릭 유도 힌트 */
      '.lt147-card-hint {',
      '  display: flex; justify-content: flex-end; align-items: center;',
      '  margin-top: 6px; font-size: 12px; font-weight: 800; color: #2563EB;',
      '  letter-spacing: -0.02em;',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function isPurpleRgbB147(rgbStr) {
    const m = String(rgbStr || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (!m) return false;
    const r = parseInt(m[1], 10);
    const g = parseInt(m[2], 10);
    const b = parseInt(m[3], 10);
    // 보라/바이올렛 계열 판별: 파랑과 빨강이 초록보다 뚜렷하게 높고, 빨강이 파랑과 비슷한 범위
    if (b > g + 35 && r > g + 20 && r <= b + 20) return true;
    // 연보라 배경 (#F3E8FF: 243,232,255 / #F5F3FF: 245,243,255 / #DDD6FE: 221,214,254)
    if (b >= 245 && r >= 215 && g < b - 10 && r > g + 3) return true;
    return false;
  }

  function replaceRemainingPurplesWithBlueB147(scope) {
    if (!scope || !scope.querySelectorAll) return;
    const els = scope.querySelectorAll('button, a, span, div, i, svg, path, p, h1, h2, h3');
    els.forEach((el) => {
      if (el.closest('#screen-splash') || el.closest('#modal-lawyer-preview-v125')) return;
      if (el.dataset.blueUnifiedB147 === '1') return;

      const txtRaw = (el.textContent || '').replace(/\s+/g, '');
      if (txtRaw === '입점계정' || txtRaw.includes('전용맵진입') || txtRaw.includes('전용맵보기') ||
          (el.classList && (el.classList.contains('lt147-map-cta') || el.classList.contains('lt147-own-tag')))) {
        return;
      }

      const inlineStyle = el.getAttribute('style') || '';
      if (/7c3aed|6d28d9|5b21b6|4c1d95|9333ea|a855f7/i.test(inlineStyle)) {
        const hasDarkBg = el.style.backgroundColor && /7c3aed|6d28d9|5b21b6|4c1d95|9333ea/i.test(el.style.backgroundColor);
        if (hasDarkBg) {
          setImp(el, 'background-color', '#2563EB');
          setImp(el, 'color', '#FFFFFF');
        } else if (el.style.color) {
          setImp(el, 'color', '#2563EB');
        }
        if (el.style.borderColor) setImp(el, 'border-color', '#BFDBFE');
        el.dataset.blueUnifiedB147 = '1';
        return;
      }

      if (el.tagName === 'SVG' || el.tagName === 'PATH') return;
      if (!isVisibleEl(el)) return;

      try {
        const st = window.getComputedStyle(el);
        let touched = false;
        let appliedDarkBg = false;
        if (st.backgroundColor && st.backgroundColor !== 'rgba(0, 0, 0, 0)' && isPurpleRgbB147(st.backgroundColor)) {
          const m = st.backgroundColor.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
          const isLight = m && parseInt(m[1], 10) > 200;
          setImp(el, 'background-color', isLight ? '#EFF6FF' : '#2563EB');
          if (!isLight) {
            setImp(el, 'color', '#FFFFFF');
            appliedDarkBg = true;
          }
          touched = true;
        }
        if (!appliedDarkBg && isPurpleRgbB147(st.color)) {
          setImp(el, 'color', '#2563EB');
          touched = true;
        }
        if (st.borderBottomColor && parseFloat(st.borderBottomWidth) >= 2 && isPurpleRgbB147(st.borderBottomColor)) {
          setImp(el, 'border-bottom-color', '#2563EB');
          touched = true;
        }
        if (st.borderColor && parseFloat(st.borderWidth) >= 1 && isPurpleRgbB147(st.borderColor)) {
          setImp(el, 'border-color', '#BFDBFE');
          touched = true;
        }
        if (touched) el.dataset.blueUnifiedB147 = '1';
      } catch (e) {}
    });
  }

  function patchLawyerTabPermissionsAndProfile() {
    if (document.getElementById('modal-lawyer-preview-v125')) return;
    const tabTitle = Array.from(document.querySelectorAll('h1, h2, h3, div, span')).find((el) => {
      if (el.children.length > 0) return false;
      const t = (el.textContent || '').trim();
      return (t === '소음 해결 변호사' || t === '소음 변호사') && !el.closest('button') && isVisibleEl(el);
    });
    if (!tabTitle) return;

    let tabRoot = tabTitle.parentElement;
    for (let i = 0; i < 6 && tabRoot && tabRoot !== document.body; i++) {
      if (tabRoot.id || (typeof tabRoot.className === 'string' && tabRoot.className.includes('screen'))) break;
      tabRoot = tabRoot.parentElement;
    }
    if (!tabRoot) tabRoot = document.body;

    // 실시간 state.experts 기준으로 최신 승인 변호사 상태 즉시 반영
    syncLawyerAuthFromLiveStateB143();
    const isApproved = lawyerAuthCache.isApprovedLawyer;
    const myDoc = lawyerAuthCache.myLawyerDoc;
    const myNameNorm = myDoc ? normNameV125(myDoc.name || myDoc.lawyerName) : '';

    // 1) 상단 '변호사 전용 맵' 버튼 → 일반 사용자·변호사 전 계정 '전용맵 둘러보기'로 일치 통일
    const topBtns = Array.from(tabRoot.querySelectorAll('button'));
    topBtns.forEach((btn) => {
      const txt = (btn.textContent || '').trim();
      if (txt === '변호사 전용 맵' || txt === '변호사 전용 맵 둘러보기' || txt === '전용맵 둘러보기' || txt === '변호사 둘러보기') {
        if (txt !== '전용맵 둘러보기') btn.textContent = '전용맵 둘러보기';
        btn.classList.add('lt147-top-outline-btn');
        if (!btn.dataset.lp147PreviewBound) {
          btn.dataset.lp147PreviewBound = '1';
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopImmediatePropagation();
            openLawyerMapPreviewModalV125();
          }, true);
        }
      } else if (txt === '+ 입점' || txt === '+입점') {
        btn.classList.add('lt147-top-ghost-btn');
      }
    });

    // 2) 개별 변호사 카드만 정확히 탐색 (복수 카드를 감싸는 리스트 래퍼로 절대 올라가지 않도록 가드)
    const isMapEntryBtnText = (el) => {
      const t = (el.textContent || '').replace(/\s+/g, '');
      return t.includes('전용맵보기') || t.includes('전용맵>') || t.includes('전용맵›') || t.includes('전용맵진입');
    };

    const countRegionLabelsIn = (el) => {
      const m = (el.textContent || '').match(/주\s*활동지역/g);
      return m ? m.length : 0;
    };

// 각 변호사 카드의 '주 활동지역' 라벨을 기준점으로 단일 카드 컨테이너를 정확히 특정
    const regionLeaves = Array.from(tabRoot.querySelectorAll('div, span, p')).filter((el) => {
      if (el.closest('#lt150-empty-lawyer-slots')) return false;
      if (el.children.length > 0) return false;
      const t = (el.textContent || '').trim();
      return t.startsWith('주 활동지역') && isVisibleEl(el);
    });

    const singleCards = [];
    regionLeaves.forEach((leaf) => {
      let cur = leaf.parentElement;
      let card = null;
      for (let i = 0; i < 6 && cur && cur !== tabRoot && cur !== document.body; i++) {
        const ct = cur.textContent || '';
        // 복수 카드 리스트 래퍼 또는 상단 배너에 닿으면 즉시 중단
        if (countRegionLabelsIn(cur) > 1) break;
        if (ct.includes('임계치와 주민') || ct.includes('수임료를 받지') || ct.includes('소음 해결 변호사')) break;
        if (ct.includes('변호사') || ct.includes('법률') || ct.includes('사무소')) {
          card = cur;
        }
        cur = cur.parentElement;
      }
      if (card && !singleCards.includes(card)) {
        singleCards.push(card);
      }
    });

    ensureBlueThemeUnifyB147Styles();
    replaceRemainingPurplesWithBlueB147(tabRoot);
    // 상단 서브 탭('활동 변호사', '쉬운 소음 판례') 보라색 밑줄(::after 포함) 블루로 강제 통일
    Array.from(tabRoot.querySelectorAll('button, div, span')).forEach((el) => {
      const t = (el.textContent || '').trim();
      if (t === '활동 변호사' || t === '53dB 활동 변호사' || t === '쉬운 소음 판례') {
        const targetTab = el.closest('button') || el;
        targetTab.classList.add('lt148-tab-blue');
        const st = window.getComputedStyle(targetTab);
        if (parseFloat(st.borderBottomWidth) >= 2 && isPurpleRgbB147(st.borderBottomColor)) {
          setImp(targetTab, 'border-bottom-color', '#2563EB');
        }
      }
    });
    // 하단 네비게이션 바 보라색도 블루로 통일 (탭 전환 시 재검사)
    const navBar = document.querySelector('nav, .bottom-nav, #bottom-nav');
    if (navBar) {
      navBar.querySelectorAll('[data-blue-unified-b147]').forEach((n) => { n.dataset.blueUnifiedB147 = ''; });
      replaceRemainingPurplesWithBlueB147(navBar);
    }

    singleCards.forEach((card) => {
      card.classList.add('lt147-lawyer-card');

      // 구버전 2줄 힌트가 남아있으면 제거
      const oldHint = card.querySelector('.lt147-card-hint');
      if (oldHint) oldHint.remove();

      // 1) 단순 상태 안내('임계치 사건 검토 중')를 1줄 flex 행으로 만들고 바깥 래퍼 여백까지 완전히 제거
      let statusRowEl = null;
      Array.from(card.querySelectorAll('div, p, span')).forEach((el) => {
        if (el.classList && (el.classList.contains('lt148-status-txt') || el.classList.contains('lt148-inline-profile-btn'))) return;
        const t = (el.textContent || '').trim();
        if (t.includes('임계치 사건 검토 중') && t.length <= 42 && !el.closest('button') && !statusRowEl) {
          const hasInnerStatus = Array.from(el.children).some((ch) => (ch.textContent || '').includes('임계치 사건 검토 중'));
          if (!hasInnerStatus) {
            statusRowEl = el;
          }
        } else if (t === '입점 계정' && el.children.length === 0) {
          el.classList.add('lt147-own-tag');
          setImp(el, 'background-color', '#F1F5F9');
          setImp(el, 'color', '#334155');
          setImp(el, 'border', '1px solid #CBD5E1');
          setImp(el, 'box-shadow', 'none');
        }
      });

      if (statusRowEl) {
        // 상태 텍스트를 감싸는 불필요한 회색 박스(직계 래퍼)의 여백·테두리·배경 제거
        let outerStatus = statusRowEl;
        while (outerStatus.parentElement && outerStatus.parentElement !== card) {
          const p = outerStatus.parentElement;
          const pt = (p.textContent || '').trim();
          if (pt.includes('변호사') || pt.includes('주 활동지역') || pt.includes('대변')) break;
          setImp(p, 'background', 'transparent');
          setImp(p, 'border', 'none');
          setImp(p, 'padding', '0');
          setImp(p, 'margin', '0');
          setImp(p, 'min-height', '0');
          outerStatus = p;
        }
        // 카드 직계 자식 간 불필요한 상단/하단 여백 축소
        setImp(card, 'gap', '8px');
        statusRowEl.classList.add('lt147-status-plain');
        setImp(statusRowEl, 'margin-top', '8px');
        setImp(statusRowEl, 'padding-top', '8px');
        if (!statusRowEl.querySelector('.lt148-inline-profile-btn')) {
          const cleanStatusText = (statusRowEl.textContent || '').trim();
          statusRowEl.innerHTML = [
            `<span class="lt148-status-txt">${escapeHtmlV121(cleanStatusText)}</span>`,
            '<span class="lt148-inline-profile-btn">프로필 보기 ›</span>'
          ].join('');
        }
      } else if (!card.querySelector('.lt148-inline-profile-btn')) {
        const fallbackRow = document.createElement('div');
        fallbackRow.className = 'lt147-status-plain';
        fallbackRow.innerHTML = '<span class="lt148-status-txt">● 담당 지역 활동 중</span><span class="lt148-inline-profile-btn">프로필 보기 ›</span>';
        card.appendChild(fallbackRow);
      }

      const info = extractCardLawyerInfoV128(card);
      const cardNameNorm = normNameV125(info.name);
      const cardText = card.textContent || '';
      const hasNativeOwnBadge = cardText.includes('입점 계정') || cardText.includes('내 전용맵 진입');
      const isMyOwnCard = hasNativeOwnBadge || (isApproved && myNameNorm && cardNameNorm && cardNameNorm.includes(myNameNorm));

      const mBtns = Array.from(card.querySelectorAll('button, span, a')).filter((el) => el.children.length === 0 && isMapEntryBtnText(el));
      mBtns.forEach((mBtn) => {
        if (!isMyOwnCard) {
          setImp(mBtn, 'display', 'none');
        } else {
          mBtn.style.removeProperty('display');
          mBtn.classList.add('lt147-map-cta');
          setImp(mBtn, 'background-color', '#2563EB');
          setImp(mBtn, 'color', '#FFFFFF');
          setImp(mBtn, 'border', 'none');
        }
      });

      if (!card.dataset.lp143CardBound) {
        card.dataset.lp143CardBound = '1';
        card.style.cursor = 'pointer';
        card.addEventListener('click', (e) => {
          syncLawyerAuthFromLiveStateB143();
          const liveMyDoc = lawyerAuthCache.myLawyerDoc;
          const liveMyNorm = liveMyDoc ? normNameV125(liveMyDoc.name || liveMyDoc.lawyerName) : '';
          const liveCardText = card.textContent || '';
          const liveInfo = extractCardLawyerInfoV128(card);
          const liveCardNorm = normNameV125(liveInfo.name);
          const curMyOwn = liveCardText.includes('입점 계정') || liveCardText.includes('내 전용맵 진입') ||
            (lawyerAuthCache.isApprovedLawyer && liveMyNorm && liveCardNorm && liveCardNorm.includes(liveMyNorm));

          // 본인 카드의 '내 전용맵 진입 ›' / '전용맵 보기' 버튼 터치 시 원앱의 전용맵 진입 동작 그대로 통과
          const clickedMapBtn = Array.from(card.querySelectorAll('button, span, a')).find((el) =>
            isMapEntryBtnText(el) && (e.target === el || el.contains(e.target))
          );
          if (curMyOwn && clickedMapBtn) {
            return;
          }

          e.preventDefault();
          e.stopImmediatePropagation();
          openLawyerProfileModalV125(liveInfo);
        }, true);
      }
    });

    // 3) 하단부 미입점 변호사 카드 4자리('OOO 변호사') 배치 (화면에 1자리 + 스크롤 시 3자리 더 노출)
    const oldSingleSlot = tabRoot.querySelector('#lt148-empty-lawyer-slot');
    if (oldSingleSlot) oldSingleSlot.remove();

    const existingWrap = tabRoot.querySelector('#lt150-empty-lawyer-slots');
    if (singleCards.length > 0) {
      const lastCard = singleCards[singleCards.length - 1];
      const listParent = lastCard && lastCard.parentElement;
      if (listParent) {
        let wrap = existingWrap;
        if (!wrap) {
          wrap = document.createElement('div');
          wrap.id = 'lt150-empty-lawyer-slots';
          wrap.style.cssText = 'padding-bottom: 24px;';
          const SLOT_COUNT = 4;
          for (let sIdx = 0; sIdx < SLOT_COUNT; sIdx++) {
            const slot = document.createElement('div');
            slot.className = 'lt148-empty-slot-card';
            slot.innerHTML = [
              '<div class="lt148-slot-top">',
              '  <div class="lt148-slot-avatar">',
              '    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>',
              '  </div>',
              '  <div class="lt148-slot-info">',
              '    <div class="lt148-slot-region">주 활동지역 · 입력사항 없음</div>',
              '    <div class="lt148-slot-name">OOO 변호사</div>',
              '    <div class="lt148-slot-desc">등록된 변호사 소개가 없습니다.<br>입점 승인 후 프로필이 표시됩니다.</div>',
              '  </div>',
              '</div>',
              '<div class="lt148-slot-foot">',
              '  <span class="lt148-status-txt">● 신규 변호사 입점 대기 중</span>',
              '  <span class="lt148-inline-profile-btn">+ 입점 신청 ›</span>',
              '</div>'
            ].join('');
            slot.onclick = () => {
              const applyBtn = Array.from(tabRoot.querySelectorAll('button')).find((b) => {
                const t = (b.textContent || '').replace(/\s+/g, '');
                return t === '+입점' || t.includes('입점신청');
              });
              if (applyBtn) applyBtn.click();
              else safeToast('상단 [+ 입점] 버튼에서 무료로 입점 신청하실 수 있습니다.');
            };
            wrap.appendChild(slot);
          }
        }
        if (wrap.parentElement !== listParent || lastCard.nextElementSibling !== wrap) {
          lastCard.insertAdjacentElement('afterend', wrap);
        }
      }
    } else if (existingWrap) {
      existingWrap.remove();
    }
  }


  /* =========================================================================
     0-8. 상용 앱 표준 '마이페이지' + 우측 톱니바퀴 '설정' + '내 정보 수정' + '구독·결제 관리' (v1.3.2)
          - 마이페이지(허브): 프로필 행(터치→내 정보 수정), 상단 우측 ⚙️ 설정 버튼, 구독·결제/동의 내역 메뉴, 기존 고객지원·로그아웃·탈퇴 보존
          - 내 정보 수정(서브): 닉네임·내 동네·연락처 수정 + 입점 변호사 프로필(담당분야·소개·대표/상담전화) 수정
          - 설정(서브): 로그인 상태 유지, 서비스 푸시 알림, 광고성 정보 수신 동의(앱 푸시/SMS/이메일), 구독·결제, 버전 정보 (iOS/안드로이드 표준 스위치)
          - 구독·결제 관리(서브): 변호사 파트너 구독 플랜, 결제 수단, 결제 내역, 세금계산서·영수증 수신 이메일 설정
          - 개발자용 배지(Firebase 실시간 연결, UID), 전체 통계, 중복 제보, 호수 비공개 안내 박스 완전 제거
     ========================================================================= */
  const MYINFO_LOCAL_KEY = '53db_myinfo_profile_v1';
  const SETTINGS_LOCAL_KEY = '53db_app_settings_v1';

  let myInfoCache = {
    uid: '',
    loaded: false,
    loading: false,
    profile: null
  };

  function getDefaultSettingsV132() {
    return {
      keepLogin: true,
      pushActivity: true,
      pushMatching: true,
      pushLawyerAlert: true,
      mktPush: false,
      mktSms: false,
      mktEmail: false,
      billingEmail: ''
    };
  }

  function loadAppSettingsV132(uid) {
    try {
      const all = JSON.parse(localStorage.getItem(SETTINGS_LOCAL_KEY) || '{}');
      const key = uid || 'guest';
      return Object.assign(getDefaultSettingsV132(), all[key] || {});
    } catch (e) {
      return getDefaultSettingsV132();
    }
  }

  function saveAppSettingsV132(uid, patch) {
    const key = uid || 'guest';
    const next = Object.assign(loadAppSettingsV132(uid), patch || {});
    try {
      const all = JSON.parse(localStorage.getItem(SETTINGS_LOCAL_KEY) || '{}');
      all[key] = next;
      localStorage.setItem(SETTINGS_LOCAL_KEY, JSON.stringify(all));
    } catch (e) {}
    if (uid) {
      try {
        if (typeof firebase !== 'undefined' && firebase.firestore) {
          firebase.firestore().collection('users').doc(uid).set({
            settings: next,
            notifyEnabled: !!(next.pushActivity || next.pushMatching),
            billingEmail: next.billingEmail || '',
            updatedAt: new Date().toISOString()
          }, { merge: true }).catch(() => {});
        }
      } catch (e) {}
    }
    return next;
  }

  function ensureMyInfoV132Styles() {
    const old = document.getElementById('myinfo-v131-styles');
    if (old) old.remove();
    if (document.getElementById('myinfo-v132-styles')) return;
    const style = document.createElement('style');
    style.id = 'myinfo-v132-styles';
    style.textContent = [
      /* 마이페이지 상단 톱니바퀴(설정) 버튼 */
      '#mp132-gear-btn {',
      '  width: 36px; height: 36px; border-radius: 999px; border: none;',
      '  background: transparent; color: #1E293B; cursor: pointer;',
      '  display: inline-flex; align-items: center; justify-content: center;',
      '  margin-right: 4px; padding: 0; flex-shrink: 0;',
      '  -webkit-tap-highlight-color: transparent;',
      '}',
      '#mp132-gear-btn:active { background: #F1F5F9; }',
      /* 마이페이지 본문 컨테이너 */
      '#myinfo-v131-root {',
      '  width: 100%; box-sizing: border-box; padding: 2px 0 12px 0;',
      '  display: flex; flex-direction: column; gap: 12px; font-family: inherit;',
      '}',
      /* 프로필 클릭 행 (요기요 스타일) */
      '.mp132-profile-row {',
      '  width: 100%; border: 1px solid #E2E8F0; background: #FFFFFF; border-radius: 16px;',
      '  padding: 15px 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px;',
      '  cursor: pointer; text-align: left; box-sizing: border-box;',
      '  transition: background 0.14s ease;',
      '}',
      '.mp132-profile-row:active { background: #F8FAFC; }',
      '.mp132-prof-left { flex: 1; min-width: 0; }',
      '.mp132-name-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-bottom: 5px; }',
      '.mp132-name { font-size: 19px; font-weight: 900; color: #0F172A; letter-spacing: -0.03em; }',
      '.mp132-role-chip {',
      '  font-size: 11.5px; font-weight: 800; padding: 2px 8px; border-radius: 999px;',
      '  background: #EFF6FF; color: #1E40AF;',
      '}',
      '.mp132-role-chip.lawyer { background: #EFF6FF; color: #2563EB; }',
      '.mp132-acct-row { display: flex; align-items: center; gap: 6px; font-size: 13px; color: #64748B; font-weight: 600; }',
      '.mp132-prov-icon {',
      '  display: inline-flex; align-items: center; justify-content: center;',
      '  width: 18px; height: 18px; border-radius: 4px; font-size: 11px; font-weight: 900; flex-shrink: 0;',
      '}',
      '.mp132-prov-icon.naver { background: #03C75A; color: #FFFFFF; }',
      '.mp132-prov-icon.kakao { background: #FEE500; color: #191919; }',
      '.mp132-prov-icon.google { background: #E2E8F0; color: #1E293B; }',
      '.mp132-prov-icon.email { background: #1E3A8A; color: #FFFFFF; }',
      '.mp132-chev { font-size: 20px; color: #94A3B8; font-weight: 600; flex-shrink: 0; }',
      /* 멤버십·구독 배너 */
      '.mp132-sub-banner {',
      '  width: 100%; border-radius: 14px; padding: 13px 15px; box-sizing: border-box;',
      '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
      '  background: linear-gradient(135deg, #EFF6FF 0%, #EFF6FF 100%);',
      '  border: 1px solid #BFDBFE; cursor: pointer; text-align: left;',
      '}',
      '.mp132-sub-banner-title { font-size: 13.5px; font-weight: 800; color: #1E3A8A; line-height: 1.35; }',
      '.mp132-sub-banner-sub { font-size: 12px; font-weight: 600; color: #475569; margin-top: 2px; }',
      '.mp132-sub-cta {',
      '  flex-shrink: 0; background: #1E293B; color: #FFFFFF; font-size: 12px; font-weight: 800;',
      '  padding: 6px 11px; border-radius: 999px; white-space: nowrap;',
      '}',
      /* 메뉴 리스트 섹션 */
      '.mp132-menu-sec {',
      '  background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden;',
      '}',
      '.mp132-menu-sec-lbl {',
      '  font-size: 12px; font-weight: 800; color: #64748B; padding: 12px 16px 6px 16px;',
      '}',
      '.mp132-menu-item {',
      '  width: 100%; border: none; border-top: 1px solid #F1F5F9; background: #FFFFFF;',
      '  padding: 13px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px;',
      '  cursor: pointer; text-align: left; box-sizing: border-box;',
      '}',
      '.mp132-menu-item:first-of-type { border-top: none; }',
      '.mp132-menu-item:active { background: #F8FAFC; }',
      '.mp132-menu-title { font-size: 14.5px; font-weight: 700; color: #0F172A; }',
      '.mp132-menu-sub { font-size: 12px; color: #64748B; margin-top: 2px; font-weight: 500; }',
      '.mp132-menu-right { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; color: #2563EB; }',
      /* 풀스크린 서브 페이지 (설정 / 내 정보 수정 / 구독·결제 관리) */
      '.mp132-subpage-overlay {',
      '  position: fixed; inset: 0; z-index: 100020; background: #F8FAFC;',
      '  display: flex; flex-direction: column; max-width: 480px; margin: 0 auto;',
      '  font-family: inherit; box-sizing: border-box; box-shadow: 0 0 36px rgba(15, 23, 42, 0.22);',
      '}',
      '.mp132-sub-header {',
      '  height: 54px; flex-shrink: 0; background: #FFFFFF; border-bottom: 1px solid #E2E8F0;',
      '  display: flex; align-items: center; justify-content: center; position: relative; padding: 0 48px;',
      '}',
      '.mp132-sub-back {',
      '  position: absolute; left: 8px; top: 50%; transform: translateY(-50%);',
      '  width: 38px; height: 38px; border: none; background: transparent;',
      '  font-size: 22px; color: #0F172A; cursor: pointer; display: flex; align-items: center; justify-content: center;',
      '}',
      '.mp132-sub-title { font-size: 16.5px; font-weight: 800; color: #0F172A; letter-spacing: -0.02em; }',
      '.mp132-sub-scroll {',
      '  flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch;',
      '  padding-bottom: max(28px, env(safe-area-inset-bottom)); box-sizing: border-box;',
      '}',
      /* 설정 페이지 행 + 스위치 (요기요 설정 스타일) */
      '.st132-group { background: #FFFFFF; margin-bottom: 10px; border-top: 1px solid #F1F5F9; border-bottom: 1px solid #E2E8F0; }',
      '.st132-group-head {',
      '  padding: 15px 18px 8px 18px; background: #FFFFFF;',
      '}',
      '.st132-group-title { font-size: 15px; font-weight: 800; color: #0F172A; }',
      '.st132-group-desc { font-size: 12.5px; color: #64748B; margin-top: 3px; }',
      '.st132-row {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 14px;',
      '  padding: 15px 18px; border-top: 1px solid #F1F5F9; background: #FFFFFF; box-sizing: border-box;',
      '}',
      '.st132-row:first-child { border-top: none; }',
      '.st132-row.clickable { cursor: pointer; width: 100%; border-left: none; border-right: none; border-bottom: none; text-align: left; }',
      '.st132-row.clickable:active { background: #F8FAFC; }',
      '.st132-row-txt { flex: 1; min-width: 0; }',
      '.st132-row-title { font-size: 15px; font-weight: 700; color: #0F172A; letter-spacing: -0.02em; }',
      '.st132-row-sub { font-size: 12.5px; color: #64748B; margin-top: 3px; line-height: 1.4; }',
      /* 표준 토글 스위치 */
      '.st132-switch {',
      '  position: relative; display: inline-block; width: 46px; height: 26px; flex-shrink: 0; cursor: pointer;',
      '}',
      '.st132-switch input { opacity: 0; width: 0; height: 0; position: absolute; }',
      '.st132-slider {',
      '  position: absolute; inset: 0; border-radius: 999px; background: #E2E8F0;',
      '  transition: background 0.2s ease;',
      '}',
      '.st132-slider:before {',
      '  content: ""; position: absolute; left: 3px; top: 3px; width: 20px; height: 20px;',
      '  border-radius: 50%; background: #FFFFFF; box-shadow: 0 1px 4px rgba(15, 23, 42, 0.22);',
      '  transition: transform 0.2s ease;',
      '}',
      '.st132-switch input:checked + .st132-slider { background: #1E3A8A; }',
      '.st132-switch input:checked + .st132-slider:before { transform: translateX(20px); }',
      /* 폼 요소 (내 정보 수정 / 구독 결제) */
      '.mi132-form-wrap { padding: 16px; display: flex; flex-direction: column; gap: 12px; }',
      '.mi131-form-card {',
      '  background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px;',
      '  padding: 16px; box-sizing: border-box; display: flex; flex-direction: column; gap: 12px;',
      '}',
      '.mi131-sec-head {',
      '  display: flex; justify-content: space-between; align-items: center;',
      '  font-size: 14.5px; font-weight: 800; color: #0F172A;',
      '}',
      '.mi131-sec-hint { font-size: 11.5px; font-weight: 600; color: #64748B; }',
      '.mi131-field { display: flex; flex-direction: column; gap: 5px; }',
      '.mi131-lbl { font-size: 12.5px; font-weight: 700; color: #334155; }',
      '.mi131-inp {',
      '  width: 100%; box-sizing: border-box; height: 44px; padding: 0 12px;',
      '  border: 1.5px solid #CBD5E1; border-radius: 11px; background: #F8FAFC;',
      '  color: #0F172A; font-size: 14.5px; font-weight: 600; font-family: inherit; outline: none;',
      '}',
      '.mi131-inp:focus { border-color: #1E3A8A; background: #FFFFFF; }',
      '.mi131-ta {',
      '  width: 100%; box-sizing: border-box; min-height: 98px; padding: 10px 12px;',
      '  border: 1.5px solid #CBD5E1; border-radius: 11px; background: #F8FAFC;',
      '  color: #0F172A; font-size: 14px; line-height: 1.55; font-family: inherit;',
      '  resize: vertical; outline: none;',
      '}',
      '.mi131-ta:focus { border-color: #1E3A8A; background: #FFFFFF; }',
      '.mi131-save-btn {',
      '  width: 100%; height: 46px; border: none; border-radius: 12px;',
      '  background: #1E3A8A; color: #FFFFFF; font-size: 15px; font-weight: 800;',
      '  cursor: pointer; margin-top: 2px; box-shadow: 0 4px 12px rgba(30, 58, 138, 0.20);',
      '}',
      '.mi131-save-btn:disabled { opacity: 0.6; cursor: wait; }',
      '.mi131-save-btn.purple { background: #1E3A8A; box-shadow: 0 4px 12px rgba(30, 58, 138, 0.22); }',
      '.mi131-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function getActiveAuthAccountV131() {
    let uid = '';
    let email = '';
    let name = '';
    let providerType = 'email';
    let providerLabel = '';
    let isLoggedIn = false;

    const st = getAppState();
    if (st && st.user && (st.user.uid || st.user.id || st.user.email)) {
      uid = String(st.user.uid || st.user.id || '');
      email = String(st.user.email || '');
      name = String(st.user.nickname || st.user.displayName || st.user.name || '');
      isLoggedIn = true;
    }

    try {
      if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
        const u = firebase.auth().currentUser;
        if (!uid) uid = String(u.uid || '');
        if (!email) email = String(u.email || '');
        if (!name) name = String(u.displayName || '');
        isLoggedIn = true;
        if (Array.isArray(u.providerData) && u.providerData[0]) {
          const pid = String(u.providerData[0].providerId || '');
          if (pid.includes('google')) { providerType = 'google'; providerLabel = 'Google 계정'; }
          else if (pid.includes('password')) { providerType = 'email'; providerLabel = '이메일 계정'; }
        }
      }
    } catch (e) {}

    if (!providerLabel) {
      const lowerUid = uid.toLowerCase();
      if (lowerUid.startsWith('kakao')) { providerType = 'kakao'; providerLabel = '카카오 로그인'; }
      else if (lowerUid.startsWith('naver')) { providerType = 'naver'; providerLabel = '네이버 로그인'; }
      else if (email && email.endsWith('@gmail.com')) { providerType = 'google'; providerLabel = 'Google 계정'; }
      else if (isLoggedIn) { providerType = 'email'; providerLabel = '회원 계정'; }
      else { providerType = 'email'; providerLabel = '로그인이 필요합니다'; }
    }

    return { isLoggedIn, uid, email, name, providerType, providerLabel };
  }

  function loadLocalMyInfo(uid) {
    try {
      const all = JSON.parse(localStorage.getItem(MYINFO_LOCAL_KEY) || '{}');
      return (uid && all[uid]) ? all[uid] : null;
    } catch (e) {
      return null;
    }
  }

  function saveLocalMyInfo(uid, obj) {
    if (!uid) return;
    try {
      const all = JSON.parse(localStorage.getItem(MYINFO_LOCAL_KEY) || '{}');
      all[uid] = obj;
      localStorage.setItem(MYINFO_LOCAL_KEY, JSON.stringify(all));
    } catch (e) {}
  }

  function buildAutoDisplayNameB134(dong, residentSeq) {
    if (lawyerAuthCache.isApprovedLawyer && lawyerAuthCache.myLawyerDoc) {
      const ln = lawyerAuthCache.myLawyerDoc.name || lawyerAuthCache.myLawyerDoc.lawyerName;
      if (ln) return ln.includes('변호사') ? ln : `${ln} 변호사`;
    }
    const cleanDong = (dong && dong !== '내 동네' && dong !== '미설정') ? String(dong).trim() : '';
    const seqNum = String(residentSeq || '').replace(/[^0-9]/g, '');
    const suffix = seqNum ? `주민${seqNum}` : '실거주 주민';
    return cleanDong ? `${cleanDong} ${suffix}` : suffix;
  }

  async function fetchMyInfoProfileV131(acc) {
    if (!acc.isLoggedIn || !acc.uid) return null;
    if (myInfoCache.loaded && myInfoCache.uid === acc.uid && myInfoCache.profile) {
      return myInfoCache.profile;
    }
    if (myInfoCache.loading && myInfoCache.uid === acc.uid) {
      return myInfoCache.profile;
    }

    myInfoCache.uid = acc.uid;
    myInfoCache.loading = true;

    const st = getAppState();
    const localSaved = loadLocalMyInfo(acc.uid) || {};
    let remote = {};

    try {
      if (typeof firebase !== 'undefined' && firebase.firestore) {
        const snap = await firebase.firestore().collection('users').doc(acc.uid).get();
        if (snap && snap.exists) {
          remote = snap.data() || {};
        }
      }
    } catch (e) {
      console.warn('[53dB v1.0.0+b156] user profile fetch warning:', e);
    }

    if (remote.settings && typeof remote.settings === 'object') {
      saveAppSettingsV132(acc.uid, remote.settings);
    }

    const defaultDong = remote.dong || remote.adminDong || remote.region || localSaved.dong || (st && st.viewportDong) || '';
    const cleanDong = (defaultDong === '내 동네' || defaultDong === '미설정') ? '' : defaultDong;
    const residentSeq = remote.residentSeq || remote.seq || (st && st.user && (st.user.residentSeq || st.user.seq)) || localSaved.residentSeq || '';
    const autoLabel = buildAutoDisplayNameB134(cleanDong, residentSeq);
    const profile = {
      residentSeq,
      autoLabel,
      nickname: autoLabel,
      email: remote.email || acc.email || localSaved.email || '',
      dong: cleanDong,
      phone: remote.phone || remote.contact || localSaved.phone || '',
      billingEmail: remote.billingEmail || (remote.settings && remote.settings.billingEmail) || remote.email || acc.email || ''
    };

    myInfoCache = {
      uid: acc.uid,
      loaded: true,
      loading: false,
      profile
    };
    return profile;
  }

  /* ---- 서브화면 1: ⚙️ 설정 페이지 (요기요 스타일 표준 설정) ---- */
  function openSettingsSubpageV132(acc) {
    ensureMyInfoV132Styles();
    const existing = document.getElementById('mp132-subpage-settings');
    if (existing) existing.remove();

    const settings = loadAppSettingsV132(acc.uid);
    const isLawyer = lawyerAuthCache.isApprovedLawyer;
    const appVer = DISPLAY_APP_VERSION;

    const page = document.createElement('div');
    page.id = 'mp132-subpage-settings';
    page.className = 'mp132-subpage-overlay';

    const mkSwitch = (id, checked) =>
      `<label class="st132-switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} /><span class="st132-slider"></span></label>`;

    page.innerHTML = [
      '<div class="mp132-sub-header">',
      '  <button type="button" class="mp132-sub-back" id="st132-back" aria-label="뒤로">‹</button>',
      '  <div class="mp132-sub-title">설정</div>',
      '</div>',
      '<div class="mp132-sub-scroll">',
      '  <div class="st132-group">',
      '    <div class="st132-row">',
      '      <div class="st132-row-txt">',
      '        <div class="st132-row-title">로그인 상태 유지</div>',
      '        <div class="st132-row-sub">로그아웃 전까지 로그인 상태가 유지됩니다.</div>',
      '      </div>',
      mkSwitch('st132-keepLogin', settings.keepLogin),
      '    </div>',
      '  </div>',

      '  <div class="st132-group">',
      '    <div class="st132-row">',
      '      <div class="st132-row-txt">',
      '        <div class="st132-row-title">이웃 댓글 · 공감 앱 푸시 알림</div>',
      '        <div class="st132-row-sub">내 소음 제보와 참여 글의 이웃 반응을 알려드려요.</div>',
      '      </div>',
      mkSwitch('st132-pushActivity', settings.pushActivity),
      '    </div>',
      '    <div class="st132-row">',
      '      <div class="st132-row-txt">',
      '        <div class="st132-row-title">변호사 매칭 · 수임 진행 알림</div>',
      '        <div class="st132-row-sub">임계치 도달, 변호사 수임 및 사건 종료 현황을 알려드려요.</div>',
      '      </div>',
      mkSwitch('st132-pushMatching', settings.pushMatching),
      '    </div>',
      isLawyer ? [
        '    <div class="st132-row">',
        '      <div class="st132-row-txt">',
        '        <div class="st132-row-title">관할 지역 임계치 달성 알림 (변호사 전용)</div>',
        '        <div class="st132-row-sub">담당 구역에 수임 가능한 소음 사건이 발생하면 즉시 알려드려요.</div>',
        '      </div>',
        mkSwitch('st132-pushLawyerAlert', settings.pushLawyerAlert),
        '    </div>'
      ].join('') : '',
      '  </div>',

      '  <div class="st132-group">',
      '    <div class="st132-group-head">',
      '      <div class="st132-group-title">광고성 정보 수신 동의</div>',
      '      <div class="st132-group-desc">서비스 안내, 파트너 혜택 및 신규 기능 소식을 알려드려요.</div>',
      '    </div>',
      '    <div class="st132-row">',
      '      <div class="st132-row-txt"><div class="st132-row-title">앱 푸시 알림</div></div>',
      mkSwitch('st132-mktPush', settings.mktPush),
      '    </div>',
      '    <div class="st132-row">',
      '      <div class="st132-row-txt"><div class="st132-row-title">SMS 알림</div></div>',
      mkSwitch('st132-mktSms', settings.mktSms),
      '    </div>',
      '    <div class="st132-row">',
      '      <div class="st132-row-txt"><div class="st132-row-title">이메일 알림</div></div>',
      mkSwitch('st132-mktEmail', settings.mktEmail),
      '    </div>',
      '  </div>',

      '  <div class="st132-group">',
      '    <button type="button" class="st132-row clickable" id="st132-go-billing">',
      '      <div class="st132-row-txt">',
      '        <div class="st132-row-title">구독 및 결제 관리</div>',
      `        <div class="st132-row-sub">${isLawyer ? '구독 및 권한 안내 / 변호사 파트너 구독 상태 및 전용 맵 권한 확인' : '변호사 파트너 구독 안내 및 결제 설정'}</div>`,
      '      </div>',
      '      <span class="mp132-chev">›</span>',
      '    </button>',
      '  </div>',

      '  <div class="st132-group">',
      '    <div class="st132-row">',
      '      <div class="st132-row-txt">',
      '        <div class="st132-row-title">현재 최신 버전입니다.</div>',
      `        <div class="st132-row-sub">현재 버전 ${escapeHtmlV121(appVer)}</div>`,
      '      </div>',
      '      <button type="button" id="st132-check-ver" style="border:1px solid #CBD5E1; background:#FFFFFF; color:#334155; border-radius:8px; padding:6px 11px; font-size:12px; font-weight:700; cursor:pointer;">업데이트 확인</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    document.body.appendChild(page);
    page.querySelector('#st132-back').onclick = () => page.remove();

    const bindToggle = (id, key) => {
      const inp = page.querySelector('#' + id);
      if (!inp) return;
      inp.onchange = () => {
        saveAppSettingsV132(acc.uid, { [key]: !!inp.checked });
        if ((key === 'pushActivity' || key === 'pushMatching' || key === 'mktPush') && inp.checked) {
          try {
            if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
              Notification.requestPermission().catch(() => {});
            }
          } catch (e) {}
        }
        safeToast('설정이 저장되었습니다.');
      };
    };

    bindToggle('st132-keepLogin', 'keepLogin');
    bindToggle('st132-pushActivity', 'pushActivity');
    bindToggle('st132-pushMatching', 'pushMatching');
    bindToggle('st132-pushLawyerAlert', 'pushLawyerAlert');
    bindToggle('st132-mktPush', 'mktPush');
    bindToggle('st132-mktSms', 'mktSms');
    bindToggle('st132-mktEmail', 'mktEmail');

    page.querySelector('#st132-go-billing').onclick = () => openBillingSubpageV132(acc);
    page.querySelector('#st132-check-ver').onclick = () => {
      if (typeof checkForNewerVersion === 'function') checkForNewerVersion(true);
      else safeToast(`현재 최신 버전(${appVer})입니다.`);
    };
  }

  /* ---- 서브화면 2: 내 정보 확인 및 수정 ---- */
  function openProfileEditSubpageV132(acc, profile, onSaved) {
    ensureMyInfoV132Styles();
    const existing = document.getElementById('mp132-subpage-profile');
    if (existing) existing.remove();

    const isLawyer = lawyerAuthCache.isApprovedLawyer;
    const myLawyerDoc = lawyerAuthCache.myLawyerDoc;
    const displayName = (profile && profile.autoLabel) || buildAutoDisplayNameB134((profile && profile.dong) || (getAppState() && getAppState().viewportDong) || '', (profile && profile.residentSeq) || (getAppState() && getAppState().user && getAppState().user.residentSeq) || '');

    let lawyerEditHtml = '';
    if (isLawyer && myLawyerDoc) {
      let fieldsStr = '';
      if (Array.isArray(myLawyerDoc.fields)) fieldsStr = myLawyerDoc.fields.join(', ');
      else if (typeof myLawyerDoc.fields === 'string') fieldsStr = myLawyerDoc.fields;
      else if (Array.isArray(myLawyerDoc.specialties)) fieldsStr = myLawyerDoc.specialties.join(', ');

      const joinLinesB145 = (v) => Array.isArray(v) ? v.join('\n') : String(v || '');
      const sloganVal = myLawyerDoc.slogan || myLawyerDoc.tagline || '';
      const addrVal = myLawyerDoc.address || myLawyerDoc.officeAddr || '';
      const careersVal = joinLinesB145(myLawyerDoc.careers || myLawyerDoc.career);
      const qualVal = joinLinesB145(myLawyerDoc.qualifications || myLawyerDoc.licenses);
      const eduVal = joinLinesB145(myLawyerDoc.education || myLawyerDoc.edu);
      const introVal = myLawyerDoc.intro || myLawyerDoc.bio || myLawyerDoc.message || myLawyerDoc.oneLine || '';
      const telVal = myLawyerDoc.phone || myLawyerDoc.officePhone || myLawyerDoc.tel || '';
      const consultVal = myLawyerDoc.consultPhone || myLawyerDoc.directPhone || telVal || '';

      lawyerEditHtml = [
        '<div class="mi131-form-card" style="border-color:#BFDBFE; background:#F8FAFC;">',
        '  <div class="mi131-sec-head">',
        '    <span style="color:#1E3A8A;">⚖️ 내 변호사 프로필 수정</span>',
        '    <span class="mi131-sec-hint">변호사 소개 화면에 즉시 반영</span>',
        '  </div>',
        '  <div class="mi131-field">',
        '    <label class="mi131-lbl" for="mi132-l-slogan">한 줄 슬로건 (상단 배너 표기)</label>',
        `    <input id="mi132-l-slogan" class="mi131-inp" type="text" maxlength="50" value="${escapeHtmlV121(sloganVal)}" placeholder="예: 소음 피해 이웃의 권리를 끝까지 대변하겠습니다." />`,
        '  </div>',
        '  <div class="mi131-field">',
        '    <label class="mi131-lbl" for="mi132-l-fields">담당 분야 (쉼표로 구분)</label>',
        `    <input id="mi132-l-fields" class="mi131-inp" type="text" value="${escapeHtmlV121(fieldsStr)}" placeholder="예: 층간소음 분쟁, 생활소음 손해배상, 내용증명" />`,
        '  </div>',
        '  <div class="mi131-field">',
        '    <label class="mi131-lbl" for="mi132-l-addr">사무실 주소</label>',
        `    <input id="mi132-l-addr" class="mi131-inp" type="text" value="${escapeHtmlV121(addrVal)}" placeholder="예: 인천광역시 남동구 구월로 123, 4층" />`,
        '  </div>',
        '  <div class="mi131-field">',
        '    <label class="mi131-lbl" for="mi132-l-careers">경력 (줄바꿈으로 구분)</label>',
        `    <textarea id="mi132-l-careers" class="mi131-ta" rows="3" style="min-height:72px;" placeholder="예: 2020~현재 법무법인 춘향 대표변호사">${escapeHtmlV121(careersVal)}</textarea>`,
        '  </div>',
        '  <div class="mi131-grid2">',
        '    <div class="mi131-field">',
        '      <label class="mi131-lbl" for="mi132-l-qual">자격</label>',
        `      <input id="mi132-l-qual" class="mi131-inp" type="text" value="${escapeHtmlV121(qualVal)}" placeholder="예: 2019 변호사" />`,
        '    </div>',
        '    <div class="mi131-field">',
        '      <label class="mi131-lbl" for="mi132-l-edu">학력</label>',
        `      <input id="mi132-l-edu" class="mi131-inp" type="text" value="${escapeHtmlV121(eduVal)}" placeholder="예: 서울대 법학과 졸업" />`,
        '    </div>',
        '  </div>',
        '  <div class="mi131-field">',
        '    <label class="mi131-lbl" for="mi132-l-intro">변호사 소개</label>',
        `    <textarea id="mi132-l-intro" class="mi131-ta" rows="4" placeholder="피해 주민분들께 전할 인사말과 전문성·포부를 입력해 주세요.">${escapeHtmlV121(introVal)}</textarea>`,
        '  </div>',
        '  <div class="mi131-grid2">',
        '    <div class="mi131-field">',
        '      <label class="mi131-lbl" for="mi132-l-phone">대표전화</label>',
        `      <input id="mi132-l-phone" class="mi131-inp" type="tel" value="${escapeHtmlV121(telVal)}" placeholder="032-000-0000" />`,
        '    </div>',
        '    <div class="mi131-field">',
        '      <label class="mi131-lbl" for="mi132-l-consult">상담안내전용전화</label>',
        `      <input id="mi132-l-consult" class="mi131-inp" type="tel" value="${escapeHtmlV121(consultVal)}" placeholder="010-0000-0000" />`,
        '    </div>',
        '  </div>',
        '  <button type="button" id="mi132-btn-save-lawyer" class="mi131-save-btn">변호사 프로필 저장</button>',
        '</div>'
      ].join('');
    }

    const page = document.createElement('div');
    page.id = 'mp132-subpage-profile';
    page.className = 'mp132-subpage-overlay';

    page.innerHTML = [
      '<div class="mp132-sub-header">',
      '  <button type="button" class="mp132-sub-back" id="mp132-prof-back" aria-label="뒤로">‹</button>',
      '  <div class="mp132-sub-title">내 정보 수정</div>',
      '</div>',
      '<div class="mp132-sub-scroll">',
      '  <div class="mi132-form-wrap">',
      '    <div class="mi131-form-card">',
      '      <div class="mi131-sec-head">',
      '        <span>기본 회원 정보</span>',
      `        <span class="mi131-sec-hint">${escapeHtmlV121(acc.providerLabel)}</span>`,
      '      </div>',
      '      <div class="mi131-field">',
      '        <label class="mi131-lbl">활동 표기 (익명 보호 자동 부여)</label>',
      `        <div id="mi134-auto-label-box" style="height:44px; padding:0 12px; border-radius:11px; background:#F1F5F9; border:1px solid #E2E8F0; color:#334155; font-size:14.5px; font-weight:800; display:flex; align-items:center; justify-content:space-between;"><span>${escapeHtmlV121(displayName)}</span><span style="font-size:11.5px; font-weight:700; color:#64748B;">자동 표기</span></div>`,
      '        <div style="font-size:11.5px; color:#64748B; margin-top:2px;">이웃 간 익명 보호를 위해 관심 행정동과 순차번호로 자동 표기됩니다.</div>',
      '      </div>',
      '      <div class="mi131-field">',
      '        <label class="mi131-lbl" for="mi132-inp-dong">내 동네 (관심 행정동)</label>',
      `        <input id="mi132-inp-dong" class="mi131-inp" type="text" maxlength="24" value="${escapeHtmlV121((profile && profile.dong) || '')}" placeholder="예: 만수2동" />`,
      '      </div>',
      '      <div class="mi131-field">',
      '        <label class="mi131-lbl" for="mi132-inp-phone">연락처 (휴대폰 번호 또는 이메일)</label>',
      `        <input id="mi132-inp-phone" class="mi131-inp" type="text" maxlength="50" value="${escapeHtmlV121((profile && profile.phone) || '')}" placeholder="예: 010-1234-5678" />`,
      '      </div>',
      '      <button type="button" id="mi132-btn-save" class="mi131-save-btn">변경 내용 저장</button>',
      '    </div>',
      lawyerEditHtml,
      '  </div>',
      '</div>'
    ].join('');

    document.body.appendChild(page);
    page.querySelector('#mp132-prof-back').onclick = () => page.remove();

const saveBtn = page.querySelector('#mi132-btn-save');
    saveBtn.onclick = async () => {
      const dong = (page.querySelector('#mi132-inp-dong').value || '').trim();
      const phone = (page.querySelector('#mi132-inp-phone').value || '').trim();

      saveBtn.disabled = true;
      saveBtn.textContent = '저장 중...';

      let residentSeq = (profile && profile.residentSeq) || (myInfoCache.profile && myInfoCache.profile.residentSeq) || '';

      try {
        if (acc.uid && isValidDongB173(dong) && typeof window.assignDongResidentSeq === 'function') {
          const assignedSeq = await window.assignDongResidentSeq(acc.uid, acc.email || '', '', '', dong, {
            phone,
            contact: phone
          });
          if (assignedSeq > 0) {
            residentSeq = assignedSeq;
            if (userDongStateB173[acc.uid]) {
              userDongStateB173[acc.uid].dong = dong;
              userDongStateB173[acc.uid].confirmed = true;
              userDongStateB173[acc.uid].residentSeq = assignedSeq;
            }
          }
        } else if (typeof firebase !== 'undefined' && firebase.firestore && acc.uid) {
          await firebase.firestore().collection('users').doc(acc.uid).set({
            phone,
            contact: phone,
            updatedAt: Date.now()
          }, { merge: true });
        }
      } catch (err) {
        console.warn('[53dB v1.1.4] user save warning:', err);
      }

      const nextAutoLabel = buildAutoDisplayNameB134(dong, residentSeq);
      const updated = {
        dong,
        adminDong: dong,
        homeDong: dong,
        phone,
        contact: phone,
        updatedAt: Date.now()
      };

      saveLocalMyInfo(acc.uid, Object.assign({}, updated, { residentSeq, autoLabel: nextAutoLabel }));
      myInfoCache.profile = Object.assign({}, myInfoCache.profile || {}, updated, {
        residentSeq,
        autoLabel: nextAutoLabel,
        nickname: nextAutoLabel
      });

      const autoBox = page.querySelector('#mi134-auto-label-box span');
      if (autoBox) autoBox.textContent = nextAutoLabel;

      const st = getAppState();
      if (st && st.user && dong) {
        st.user.homeDong = dong;
        st.user.dong = dong;
        st.user.adminDong = dong;
        if (residentSeq) st.user.residentSeq = residentSeq;
      }

      saveBtn.disabled = false;
      saveBtn.textContent = '변경 내용 저장';
      safeToast('내 정보가 저장되었습니다.');
      if (typeof onSaved === 'function') onSaved();
    };

    const saveLawyerBtn = page.querySelector('#mi132-btn-save-lawyer');
    if (saveLawyerBtn && myLawyerDoc) {
      saveLawyerBtn.onclick = async () => {
        const slogan = (page.querySelector('#mi132-l-slogan').value || '').trim();
        const rawFields = (page.querySelector('#mi132-l-fields').value || '').trim();
        const fieldsArr = rawFields ? rawFields.split(/[,·\/]+/).map((s) => s.trim()).filter(Boolean) : [];
        const address = (page.querySelector('#mi132-l-addr').value || '').trim();
        const careers = (page.querySelector('#mi132-l-careers').value || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
        const qualStr = (page.querySelector('#mi132-l-qual').value || '').trim();
        const eduStr = (page.querySelector('#mi132-l-edu').value || '').trim();
        const intro = (page.querySelector('#mi132-l-intro').value || '').trim();
        const phone = (page.querySelector('#mi132-l-phone').value || '').trim();
        const consultPhone = (page.querySelector('#mi132-l-consult').value || '').trim();

        saveLawyerBtn.disabled = true;
        saveLawyerBtn.textContent = '저장 중...';

        const patchObj = {
          slogan,
          fields: fieldsArr,
          address,
          careers,
          qualifications: qualStr ? [qualStr] : [],
          education: eduStr ? [eduStr] : [],
          intro,
          phone,
          consultPhone: consultPhone || phone,
          updatedAt: new Date().toISOString()
        };

        Object.assign(myLawyerDoc, patchObj);

        try {
          if (typeof firebase !== 'undefined' && firebase.firestore && myLawyerDoc._id) {
            await firebase.firestore().collection('lawyers').doc(myLawyerDoc._id).set(patchObj, { merge: true });
          }
        } catch (err) {
          console.warn('[53dB v1.0.0+b156] lawyer profile save warning:', err);
        }

        saveLawyerBtn.disabled = false;
        saveLawyerBtn.textContent = '변호사 프로필 저장';
        safeToast('변호사 프로필이 저장되었습니다.');
      };
    }
  }

  /* ---- 서브화면 3: 변호사 구독 · 결제 관리 ---- */
  function openBillingSubpageV132(acc) {
    ensureMyInfoV132Styles();
    const existing = document.getElementById('mp132-subpage-billing');
    if (existing) existing.remove();

    const isLawyer = lawyerAuthCache.isApprovedLawyer;
    const myDoc = lawyerAuthCache.myLawyerDoc || {};
    const settings = loadAppSettingsV132(acc.uid);
    const billingEmail = settings.billingEmail || (myInfoCache.profile && myInfoCache.profile.billingEmail) || acc.email || '';

    const page = document.createElement('div');
    page.id = 'mp132-subpage-billing';
    page.className = 'mp132-subpage-overlay';

    page.innerHTML = [
      '<div class="mp132-sub-header">',
      '  <button type="button" class="mp132-sub-back" id="bl132-back" aria-label="뒤로">‹</button>',
      '  <div class="mp132-sub-title">구독 및 결제 관리</div>',
      '</div>',
      '<div class="mp132-sub-scroll">',
      '  <div class="mi132-form-wrap">',
      '    <div class="mi131-form-card" style="background:linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%); color:#FFFFFF; border:none;">',
      `      <div style="font-size:12px; font-weight:800; color:#BFDBFE;">${isLawyer ? '현재 이용 중인 파트너 플랜' : '변호사 파트너 구독 안내'}</div>`,
      `      <div style="font-size:20px; font-weight:900; letter-spacing:-0.03em;">${isLawyer ? '변호사 파트너 베타 (무료)' : '일반 시민 회원 (전 기능 무료)'}</div>`,
      `      <div style="font-size:13px; color:#E0E7FF; line-height:1.55;">${isLawyer
        ? `관할 구역(${escapeHtmlV121(myDoc.region || myDoc.district || '담당 지역')}) 전용 맵 열람 및 소음 사건 수임 기능이 활성화되어 있습니다. 정식 유료 구독 전환 전 30일 전 사전 안내드립니다.`
        : '피해 주민은 소음 지도, 이웃 공감, 변호사 매칭까지 모두 무료로 이용합니다. 변호사 파트너 입점·구독을 원하시면 변호사 탭에서 무료 입점을 신청해 주세요.'}</div>`,
      '    </div>',

      isLawyer ? [
        '    <div class="mi131-form-card">',
        '      <div class="mi131-sec-head"><span>결제 수단 관리</span><span class="mi131-sec-hint">정기결제 연동 준비 중</span></div>',
        '      <div style="font-size:13.5px; color:#475569; background:#F8FAFC; border:1px dashed #CBD5E1; border-radius:11px; padding:12px;">현재 베타 무료 기간으로 결제 수단 등록 없이 모든 파트너 기능을 이용하실 수 있습니다.</div>',
        '    </div>',
        '    <div class="mi131-form-card">',
        '      <div class="mi131-sec-head"><span>세금계산서 · 영수증 수신 이메일</span></div>',
        '      <div class="mi131-field">',
        `        <input id="bl132-email" class="mi131-inp" type="email" value="${escapeHtmlV121(billingEmail)}" placeholder="세금계산서 및 결제 영수증 수신 이메일" />`,
        '      </div>',
        '      <button type="button" id="bl132-save-email" class="mi131-save-btn purple">수신 이메일 저장</button>',
        '    </div>',
        '    <div class="mi131-form-card">',
        '      <div class="mi131-sec-head"><span>결제 내역</span></div>',
        '      <div style="font-size:13px; color:#94A3B8; text-align:center; padding:16px 8px;">아직 결제된 내역이 없습니다.</div>',
        '    </div>'
      ].join('') : [
        '    <div class="mi131-form-card">',
        '      <div class="mi131-sec-head"><span>변호사 파트너 구독 혜택</span></div>',
        '      <div style="font-size:13.5px; color:#334155; line-height:1.65;">',
        '        • 담당 지역 임계치 달성 소음 사건 실시간 전용 맵 열람<br>',
        '        • 24시간 소음 패턴 · NRI 신뢰지수 · 건물 공공데이터 분석<br>',
        '        • 사전 동의 완료된 피해 주민 연락처 원클릭 매칭<br>',
        '        • 변호사 개인 소개 페이지 및 AI 주민 만족도 리포트 노출',
        '      </div>',
        '    </div>'
      ].join(''),
      '  </div>',
      '</div>'
    ].join('');

    document.body.appendChild(page);
    page.querySelector('#bl132-back').onclick = () => page.remove();

    const saveEmailBtn = page.querySelector('#bl132-save-email');
    if (saveEmailBtn) {
      saveEmailBtn.onclick = () => {
        const val = (page.querySelector('#bl132-email').value || '').trim();
        if (!val || !val.includes('@')) {
          safeToast('올바른 이메일 주소를 입력해 주세요.');
          return;
        }
        saveAppSettingsV132(acc.uid, { billingEmail: val });
        if (myInfoCache.profile) myInfoCache.profile.billingEmail = val;
        safeToast('세금계산서·영수증 수신 이메일이 저장되었습니다.');
      };
    }
  }


  function findMyInfoModalRootV131() {
    const titleEl = Array.from(document.querySelectorAll('h1, h2, h3, h4, div, span')).find((el) => {
      if (el.closest('#myinfo-v131-root') || el.closest('.mp132-subpage-overlay')) return false;
      if (el.children.length > 0) return false;
      const t = (el.textContent || '').trim();
      if (t !== '내 정보' && t !== '마이페이지') return false;
      if (el.closest('button')) return false;
      return isVisibleEl(el);
    });
    if (!titleEl) return null;

    let cur = titleEl.parentElement;
    for (let i = 0; i < 8 && cur && cur !== document.body; i++) {
      const t = cur.textContent || '';
      if ((t.includes('내 정보') || t.includes('마이페이지')) && (t.includes('서비스 이용 및 안내') || t.includes('로그아웃') || t.includes('회원 탈퇴'))) {
        return { root: cur, titleEl };
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function hidePrototypeMyInfoBlocksV131(modalRoot) {
    const allEls = Array.from(modalRoot.querySelectorAll('div, p, span, section'));

    // 0) 마이페이지 하단 버전 표기 단일화 (SemVer 기준 DISPLAY_APP_VERSION)
    allEls.forEach((el) => {
      if (el.closest('#myinfo-v131-root')) return;
      if (el.children.length > 0) return;
      const t = (el.textContent || '').trim();
      if (/^v\d+\.\d+\.\d+$/.test(t) && t !== DISPLAY_APP_VERSION) {
        el.textContent = DISPLAY_APP_VERSION;
      }
    });

    // 1) 'Firebase 실시간 연결' 개발자 배지 & 'UID:' 숨김
    allEls.forEach((el) => {
      if (el.closest('#myinfo-v131-root')) return;
      if (el.children.length > 1) return;
      const t = (el.textContent || '').trim();
      if (t.includes('Firebase 실시간 연결') || /^UID\s*:/.test(t)) {
        setImp(el, 'display', 'none');
      }
    });

    // 2) '호수 자동 비공개 원칙' 노란 안내 박스 완전 숨김
    allEls.forEach((el) => {
      if (el.closest('#myinfo-v131-root')) return;
      const t = (el.textContent || '').trim();
      if (!t.includes('호수 자동 비공개 원칙')) return;
      if (t.includes('개인정보처리방침') || t.includes('서비스 이용 및 안내') || t.includes('마이페이지') || t.includes('내 정보')) return;
      let box = el;
      for (let i = 0; i < 4 && box.parentElement && box.parentElement !== modalRoot; i++) {
        const pt = box.parentElement.textContent || '';
        if (pt.includes('개인정보처리방침') || pt.includes('서비스 이용 및 안내') || pt.includes('로그아웃')) break;
        box = box.parentElement;
      }
      setImp(box, 'display', 'none');
    });

    // 3) 앱 전체 통계 카드 ('공유 소음' + '활동 변호사') 완전 숨김
    allEls.forEach((el) => {
      if (el.closest('#myinfo-v131-root')) return;
      const t = (el.textContent || '').trim();
      if (!t.includes('공유 소음') || !t.includes('활동 변호사')) return;
      if (t.includes('마이페이지') || t.includes('내 정보') || t.includes('서비스 이용 및 안내') || t.includes('내가 기록한 소음 제보')) return;
      setImp(el, 'display', 'none');
    });

    // 4) '내가 기록한 소음 제보' 중복 섹션 완전 숨김
    const myPostHead = allEls.find((el) => !el.closest('#myinfo-v131-root') && el.children.length === 0 && (el.textContent || '').trim() === '내가 기록한 소음 제보');
    if (myPostHead) {
      let sec = myPostHead.parentElement;
      for (let i = 0; i < 4 && sec && sec.parentElement && sec.parentElement !== modalRoot; i++) {
        const pt = sec.parentElement.textContent || '';
        if (pt.includes('마이페이지') || pt.includes('내 정보') || pt.includes('서비스 이용 및 안내') || pt.includes('실거주 회원')) break;
        sec = sec.parentElement;
      }
      if (sec && sec !== modalRoot && !sec.textContent.includes('서비스 이용 및 안내')) {
        setImp(sec, 'display', 'none');
      } else {
        setImp(myPostHead, 'display', 'none');
      }
    }

    // 5) 기존 개발용 상단 프로필 블록('실거주 회원' / 'UID:' 포함) 숨김
    const oldProfLeaf = allEls.find((el) => {
      if (el.closest('#myinfo-v131-root')) return false;
      if (el.children.length > 0) return false;
      const t = (el.textContent || '').trim();
      return t.includes('실거주 회원') || /^UID\s*:/.test(t);
    });
    if (oldProfLeaf) {
      let profBlock = oldProfLeaf.parentElement;
      for (let i = 0; i < 5 && profBlock && profBlock.parentElement && profBlock.parentElement !== modalRoot; i++) {
        const pt = profBlock.parentElement.textContent || '';
        if (pt.includes('마이페이지') || pt.includes('내 정보') || pt.includes('서비스 이용 및 안내') || pt.includes('로그아웃')) break;
        profBlock = profBlock.parentElement;
      }
      if (profBlock && profBlock !== modalRoot && !profBlock.textContent.includes('마이페이지') && !profBlock.textContent.includes('내 정보') && !profBlock.textContent.includes('서비스 이용 및 안내')) {
        setImp(profBlock, 'display', 'none');
      }
    }
  }

  function injectSettingsGearInHeaderV132(modalRoot, titleEl, acc) {
    if ((titleEl.textContent || '').trim() === '내 정보') {
      titleEl.textContent = '마이페이지';
    }

    const headerRow = titleEl.parentElement;
    if (!headerRow) return;

    let gearBtn = document.getElementById('mp132-gear-btn');
    if (!gearBtn || !headerRow.contains(gearBtn)) {
      if (gearBtn) gearBtn.remove();
      gearBtn = document.createElement('button');
      gearBtn.id = 'mp132-gear-btn';
      gearBtn.type = 'button';
      gearBtn.setAttribute('aria-label', '설정');
      gearBtn.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>';

      const closeBtn = Array.from(headerRow.querySelectorAll('button')).find((b) => b.id !== 'mp132-gear-btn');
      if (closeBtn) {
        let rightGroup = document.getElementById('mp132-header-right');
        if (!rightGroup || !headerRow.contains(rightGroup)) {
          rightGroup = document.createElement('div');
          rightGroup.id = 'mp132-header-right';
          rightGroup.style.cssText = 'display:inline-flex; align-items:center; gap:2px;';
          closeBtn.parentElement.insertBefore(rightGroup, closeBtn);
          rightGroup.appendChild(gearBtn);
          rightGroup.appendChild(closeBtn);
        }
      } else {
        headerRow.appendChild(gearBtn);
      }
    }

    gearBtn.onclick = (e) => {
      e.stopPropagation();
      openSettingsSubpageV132(acc);
    };
  }

  function renderMyPageHubV132(container, acc, profile) {
    const isLawyer = lawyerAuthCache.isApprovedLawyer;
    const displayName = (profile && profile.autoLabel) || buildAutoDisplayNameB134((profile && profile.dong) || (getAppState() && getAppState().viewportDong) || '', (profile && profile.residentSeq) || (getAppState() && getAppState().user && getAppState().user.residentSeq) || '');
    const emailDisp = (profile && profile.email) || acc.email || acc.providerLabel;

    const provMap = {
      naver: { cls: 'naver', txt: 'N' },
      kakao: { cls: 'kakao', txt: 'K' },
      google: { cls: 'google', txt: 'G' },
      email: { cls: 'email', txt: '@' }
    };
    const pv = provMap[acc.providerType] || provMap.email;

    const myConsentsCnt = (acc.uid ? getValidConsentsForUserB173(acc.uid).length : 0);

    if (!acc.isLoggedIn) {
      container.innerHTML = [
        '<div class="mp132-profile-row" style="cursor:default;">',
        '  <div class="mp132-prof-left">',
        '    <div class="mp132-name-row"><span class="mp132-name">로그인이 필요합니다</span></div>',
        '    <div class="mp132-acct-row">로그인 후 내 정보 관리와 알림 설정을 이용하세요.</div>',
        '  </div>',
        '</div>'
      ].join('');
      return;
    }

    const bannerHtml = isLawyer
      ? [
        '<button type="button" class="mp132-sub-banner" id="mp132-go-billing-banner">',
        '  <div>',
        '    <div class="mp132-sub-banner-title">⚖️ 변호사 파트너 구독 · 베타 무료 이용 중</div>',
        '    <div class="mp132-sub-banner-sub">현재 구독 상태 및 전용 맵 이용 권한 확인</div>',
        '  </div>',
        '  <span class="mp132-sub-cta">구독관리 ›</span>',
        '</button>'
      ].join('')
      : '';

    const menuItemsHtml = isLawyer
      ? [
        '<button type="button" class="mp132-menu-item" id="mp132-act-prof">',
        '  <div><div class="mp132-menu-title">내 정보 · 변호사 프로필 수정</div><div class="mp132-menu-sub">관심 동네, 담당 분야, 변호사 소개, 대표·상담전화 관리</div></div>',
        '  <span class="mp132-chev">›</span>',
        '</button>',
        '<button type="button" class="mp132-menu-item" id="mp132-act-billing">',
        '  <div><div class="mp132-menu-title">구독 및 결제 관리</div><div class="mp132-menu-sub">구독 및 권한 상태 / 파트너 구독 상태 및 전용 맵 권한 확인</div></div>',
        '  <div class="mp132-menu-right"><span>무료 베타</span><span class="mp132-chev">›</span></div>',
        '</button>',
        '<button type="button" class="mp132-menu-item" id="mp132-act-settings">',
        '  <div><div class="mp132-menu-title">알림 및 앱 설정</div><div class="mp132-menu-sub">임계치 달성 푸시 알림, 로그인 유지, 마케팅 수신 설정</div></div>',
        '  <span class="mp132-chev">›</span>',
        '</button>'
      ].join('')
      : [
        '<button type="button" class="mp132-menu-item" id="mp132-act-prof">',
        '  <div><div class="mp132-menu-title">내 정보 수정</div><div class="mp132-menu-sub">관심 동네, 연락처 확인 및 변경</div></div>',
        '  <span class="mp132-chev">›</span>',
        '</button>',
        '<button type="button" class="mp132-menu-item" id="mp132-act-consents">',
        '  <div><div class="mp132-menu-title">법적 대응 · 매칭 동의 내역</div><div class="mp132-menu-sub">변호사 매칭을 위해 연락처를 등록한 사건 확인</div></div>',
        `  <div class="mp132-menu-right">${myConsentsCnt > 0 ? `<span>${myConsentsCnt}건</span>` : ''}<span class="mp132-chev">›</span></div>`,
        '</button>',
        '<button type="button" class="mp132-menu-item" id="mp132-act-billing">',
        '  <div><div class="mp132-menu-title">변호사 파트너 구독 안내</div><div class="mp132-menu-sub">소음 해결 변호사 입점 및 정기 구독 안내</div></div>',
        '  <span class="mp132-chev">›</span>',
        '</button>',
        '<button type="button" class="mp132-menu-item" id="mp132-act-settings">',
        '  <div><div class="mp132-menu-title">알림 및 앱 설정</div><div class="mp132-menu-sub">푸시 알림, 로그인 상태 유지, 광고성 수신 동의</div></div>',
        '  <span class="mp132-chev">›</span>',
        '</button>'
      ].join('');

    container.innerHTML = [
      '<button type="button" class="mp132-profile-row" id="mp132-prof-row">',
      '  <div class="mp132-prof-left">',
      '    <div class="mp132-name-row">',
      `      <span class="mp132-name">${escapeHtmlV121(displayName)}</span>`,
      `      <span class="mp132-role-chip ${isLawyer ? 'lawyer' : ''}">${isLawyer ? '입점 변호사' : '일반 회원'}</span>`,
      '    </div>',
      '    <div class="mp132-acct-row">',
      `      <span class="mp132-prov-icon ${pv.cls}">${pv.txt}</span>`,
      `      <span>${escapeHtmlV121(emailDisp)}</span>`,
      '    </div>',
      '  </div>',
      '  <span class="mp132-chev">›</span>',
      '</button>',
      bannerHtml,
      '<div class="mp132-menu-sec">',
      '  <div class="mp132-menu-sec-lbl">내 활동 및 구독 관리</div>',
      menuItemsHtml,
      '</div>'
    ].join('');

    const openEdit = () => openProfileEditSubpageV132(acc, myInfoCache.profile || profile, () => {
      renderMyPageHubV132(container, acc, myInfoCache.profile);
    });

    container.querySelector('#mp132-prof-row').onclick = openEdit;
    const actProf = container.querySelector('#mp132-act-prof');
    if (actProf) actProf.onclick = openEdit;

    const actBilling = container.querySelector('#mp132-act-billing');
    if (actBilling) actBilling.onclick = () => openBillingSubpageV132(acc);
    const billingBanner = container.querySelector('#mp132-go-billing-banner');
    if (billingBanner) billingBanner.onclick = () => openBillingSubpageV132(acc);

    const actSettings = container.querySelector('#mp132-act-settings');
    if (actSettings) actSettings.onclick = () => openSettingsSubpageV132(acc);

    const actConsents = container.querySelector('#mp132-act-consents');
    if (actConsents) actConsents.onclick = () => openCleanConsentsSubpageB173(acc.uid);
  }

  function patchMyInfoModalV131() {
    const found = findMyInfoModalRootV131();
    if (!found) return;

    ensureMyInfoV132Styles();
    const { root: modalRoot, titleEl } = found;
    const acc = getActiveAuthAccountV131();

    // 1) 상단 타이틀('마이페이지') + 우측 톱니바퀴(⚙️ 설정) 버튼 부착
    injectSettingsGearInHeaderV132(modalRoot, titleEl, acc);

    // 2) 개발용/불필요 요소 즉시 숨김
    hidePrototypeMyInfoBlocksV131(modalRoot);

    // 3) '서비스 이용 및 안내' 바로 위에 새 마이페이지 허브 삽입
    const profNick = (myInfoCache.uid === acc.uid && myInfoCache.profile && myInfoCache.profile.nickname) || '';
    const mountSig = `${acc.uid || 'guest'}_${lawyerAuthCache.isApprovedLawyer ? 1 : 0}_${profNick}`;

    let container = document.getElementById('myinfo-v131-root');
    if (container && modalRoot.contains(container) && container.dataset.mountSig === mountSig) {
      return;
    }

    if (!container) {
      container = document.createElement('div');
      container.id = 'myinfo-v131-root';
    }
    container.dataset.mountSig = mountSig;

    const serviceHead = Array.from(modalRoot.querySelectorAll('div, span, h3, h4, p')).find((el) => {
      if (el.closest('#myinfo-v131-root')) return false;
      if (el.children.length > 0) return false;
      return (el.textContent || '').trim() === '서비스 이용 및 안내';
    });

    let serviceSec = serviceHead ? serviceHead.parentElement : null;
    if (serviceSec) {
      for (let i = 0; i < 4 && serviceSec.parentElement && serviceSec.parentElement !== modalRoot; i++) {
        const pt = serviceSec.parentElement.textContent || '';
        if (pt.includes('마이페이지') || pt.includes('내 정보') || pt.includes('로그아웃') || pt.includes('실거주 회원')) break;
        serviceSec = serviceSec.parentElement;
      }
    }

    if (serviceSec && serviceSec !== modalRoot && serviceSec.parentElement) {
      serviceSec.insertAdjacentElement('beforebegin', container);
    } else {
      let headerRow = titleEl.parentElement;
      while (headerRow && headerRow.parentElement && headerRow.parentElement !== modalRoot) {
        headerRow = headerRow.parentElement;
      }
      if (headerRow && headerRow.parentElement) {
        headerRow.insertAdjacentElement('afterend', container);
      } else {
        modalRoot.insertBefore(container, modalRoot.firstChild);
      }
    }

    const cachedProf = (myInfoCache.uid === acc.uid && myInfoCache.profile) ? myInfoCache.profile : loadLocalMyInfo(acc.uid);
    renderMyPageHubV132(container, acc, cachedProf);

    if (acc.isLoggedIn && acc.uid && (!myInfoCache.loaded || myInfoCache.uid !== acc.uid)) {
      fetchMyInfoProfileV131(acc).then((prof) => {
        const liveContainer = document.getElementById('myinfo-v131-root');
        if (liveContainer && isVisibleEl(liveContainer)) {
          liveContainer.dataset.mountSig = `${acc.uid || 'guest'}_${lawyerAuthCache.isApprovedLawyer ? 1 : 0}_${(prof && prof.nickname) || ''}`;
          renderMyPageHubV132(liveContainer, acc, prof);
        }
      });
    }
  }



  /* =========================================================================
     0-10. 빈 지도 안내 배너 (현재 동네 제보 0건 시 노출 · DOMScheduler 연동)
     ========================================================================= */
  function renderEmptyMapBannerV110() {
    const mainScr = document.getElementById('screen-main');
    const isMainVisible = !!(mainScr && !mainScr.hidden && isVisibleEl(mainScr));
    const st = getAppState();
    const isMapTab = !st || !st.activeTab || st.activeTab === 'map';
    const isLobbyOpen = document.body.classList.contains('hl60-lobby-open');

    let banner = document.getElementById('empty-map-banner-b156');

    if (!isMainVisible || !isMapTab || isLobbyOpen || sessionStorage.getItem('53db_empty_banner_closed') === '1') {
      if (banner) banner.style.display = 'none';
      return;
    }

    const posts = (st && Array.isArray(st.posts)) ? st.posts : [];
    const curDong = (st && st.viewportDong) ? String(st.viewportDong).trim() : '';

    const hasPostInDong = curDong
      ? posts.some((p) => p && p.adminDong && String(p.adminDong).includes(curDong))
      : posts.length > 0;

    if (hasPostInDong) {
      if (banner) banner.style.display = 'none';
      return;
    }

    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'empty-map-banner-b156';
      banner.style.cssText = [
        'position:fixed', 'left:50%', 'transform:translateX(-50%)',
        'bottom:92px', 'z-index:900', 'width:calc(100% - 32px)', 'max-width:420px',
        'background:rgba(255, 255, 255, 0.96)', 'border:1.5px solid #BFDBFE',
        'border-radius:16px', 'padding:14px 16px',
        'box-shadow:0 8px 24px rgba(15, 23, 42, 0.14)',
        'box-sizing:border-box', 'font-family:inherit'
      ].join(';');
      banner.innerHTML = [
        '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">',
        '  <div>',
        '    <div style="font-size:14px; font-weight:800; color:#1E3A8A; margin-bottom:4px;">📍 아직 이 동네에 등록된 소음 기록이 없습니다</div>',
        '    <div style="font-size:12.5px; font-weight:600; color:#475569; line-height:1.45; word-break:keep-all;">소음 피해를 겪으실 때마다 첫 기록을 남겨 우리 동네 소음 지도를 시작해 주세요.</div>',
        '  </div>',
        '  <button type="button" id="btn-close-empty-banner-b156" style="border:none; background:transparent; color:#94A3B8; font-size:18px; font-weight:700; cursor:pointer; padding:0 4px; line-height:1;">✕</button>',
        '</div>'
      ].join('');
      document.body.appendChild(banner);

      const closeBtn = banner.querySelector('#btn-close-empty-banner-b156');
      if (closeBtn) {
        closeBtn.onclick = () => {
          sessionStorage.setItem('53db_empty_banner_closed', '1');
          banner.style.display = 'none';
        };
      }
    }

    banner.style.display = 'block';
  }

  /* =========================================================================
   0-12. 로그인 화면 '최근 로그인' 배지 + 버그 없는 계정 전환 가드 (b158)
   ========================================================================= */
const LAST_LOGIN_PROV_KEY_B158 = '53db_last_login_provider_v1';

function detectAuthProviderB158(user) {
  if (!user) return '';
  const uid = String(user.uid || '');
  if (uid.startsWith('naver_')) return 'naver';
  if (uid.startsWith('kakao_')) return 'kakao';
  const pids = (user.providerData || []).map((p) => p && p.providerId);
  if (pids.includes('google.com')) return 'google';
  if (pids.includes('password')) return 'email';
  return '';
}

function ensureRecentLoginBadgeB158Styles() {
  if (document.getElementById('recent-login-b158-styles')) return;
  const style = document.createElement('style');
  style.id = 'recent-login-b158-styles';
  style.textContent = [
    '.rl58-badge {',
    '  position: absolute; right: 12px; top: 50%; transform: translateY(-50%);',
    '  background: #1D4ED8; color: #FFFFFF; font-size: 11px; font-weight: 800;',
    '  padding: 3px 8px; border-radius: 999px; letter-spacing: -0.02em;',
    '  pointer-events: none; white-space: nowrap; box-shadow: 0 2px 6px rgba(29,78,216,0.28);',
    '}',
    '.rl58-highlight {',
    '  outline: 2px solid #1D4ED8 !important; outline-offset: 2px !important;',
    '}'
  ].join('\n');
  document.head.appendChild(style);
}

function renderRecentLoginBadgeB158(forceProvider) {
  const authScr = document.getElementById('screen-auth');
  if (!authScr || authScr.hidden) return;
  const prov = forceProvider || localStorage.getItem(LAST_LOGIN_PROV_KEY_B158) || '';
  if (!prov) return;

  const keywords = {
    kakao: ['카카오'],
    naver: ['네이버'],
    google: ['구글', 'google'],
    email: ['이메일']
  }[prov];
  if (!keywords) return;

  authScr.querySelectorAll('.rl58-badge').forEach((b) => b.remove());
  authScr.querySelectorAll('.rl58-highlight').forEach((b) => b.classList.remove('rl58-highlight'));

  const btns = Array.from(authScr.querySelectorAll('button'));
  const target = btns.find((b) => {
    const t = (b.textContent || '').toLowerCase();
    return keywords.some((k) => t.includes(k));
  });
  if (!target) return;

  if (window.getComputedStyle(target).position === 'static') {
    target.style.position = 'relative';
  }
  const badge = document.createElement('span');
  badge.className = 'rl58-badge';
  badge.textContent = forceProvider ? '기존 인증 계정' : '최근 로그인';
  target.appendChild(badge);
  if (forceProvider) target.classList.add('rl58-highlight');
}

/* 중복 계정 감지 시 호출: 모든 오버레이 정리 → 안전 로그아웃 → 로그인 화면 즉시 전환 */
async function switchAccountCleanlyB158(targetProvider) {
  // 1) 열린 모든 패치 오버레이/모달 즉시 제거 (잔상·겹침 방지)
  ['home-lobby-b157', 'hl58-bottom-nav', 'modal-area-pattern-b174', 'modal-recent-views-b158', 'b166-cat-feed']
    .forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
  document.body.classList.remove('hl60-lobby-open');

  // 2) 로그아웃 완료 대기
  try {
    if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
      await firebase.auth().signOut();
    }
  } catch (e) {}

  // 3) 로그인 화면으로 단독 전환 후 기존 인증 수단 강조
  try {
    if (typeof window.goScreen === 'function') {
      window.goScreen('screen-auth');
    }
  } catch (e) {}

  setTimeout(() => renderRecentLoginBadgeB158(targetProvider || ''), 120);
}
window.switchAccountCleanlyB158 = switchAccountCleanlyB158;


  /* =========================================================================
     0-11A. 전국 최신순 소음카드 피드 (b166 + b175 통합 · 3단계 행정구역 & dB 배지 1회 렌더)
     ========================================================================= */
  const escB166 = escapeHtmlV121;

  const CAT_LIST_B166 = [
    {
      id: 'all',
      label: '전체',
      shortLabel: '전체',
      icon: '📋',
      bg: '#F2F4F6',
      keywords: []
    },
    {
      id: 'floor',
      label: '층간·충격음',
      shortLabel: '층간·충격음',
      icon: '👣',
      bg: '#EEF2FF',
      keywords: ['발망치', '뛰는', '물건', '충격', '가구', '끄는', '층간']
    },
    {
      id: 'pet',
      label: '반려동물 짖음',
      shortLabel: '반려동물 짖음',
      icon: '🐶',
      bg: '#FEF9C3',
      keywords: ['반려', '동물', '짖음', '강아지', '애완']
    },
    {
      id: 'voice',
      label: '고성·음악소란',
      shortLabel: '고성·음악소란',
      icon: '📢',
      bg: '#FFEDD5',
      keywords: ['고성', '싸움', '노래', '욕설', '음악', '소란']
    },
    {
      id: 'bike',
      label: '바이크·차량',
      shortLabel: '바이크·차량',
      icon: '🏍️',
      bg: '#F3F4F6',
      keywords: ['바이크', '차량', '굉음', '오토바이', '자동차', '경적']
    },
    {
      id: 'work',
      label: '공사·기계음',
      shortLabel: '공사·기계음',
      icon: '🚧',
      bg: '#FEE2E2',
      keywords: ['공사', '기계', '진동', '기타 실외', '실외소음']
    },
    {
      id: 'pipe',
      label: '생활·배관음',
      shortLabel: '생활·배관음',
      icon: '🚿',
      bg: '#E0F2FE',
      keywords: ['화장실', '배관', '가전', '세탁', '생활']
    }
  ];
  function getPostTimestampB166(p) {
    if (!p) return 0;
    const raw = p.createdAt || p.timestamp || p.updatedAt || p.time || p.date;
    if (!raw) return 0;
    if (typeof raw === 'number') return raw < 1e12 ? raw * 1000 : raw;
    if (typeof raw === 'object') {
      if (typeof raw.toMillis === 'function') return raw.toMillis();
      if (typeof raw.seconds === 'number') return raw.seconds * 1000;
    }
    const parsed = Date.parse(raw);
    return isNaN(parsed) ? 0 : parsed;
  }

  function formatRelativeTimeB166(ts) {
    if (!ts) return '방금 전';
    const diff = Math.max(0, Date.now() - ts);
    const min = Math.floor(diff / 60000);
    if (min < 1) return '방금 전';
    if (min < 60) return min + '분 전';
    const hr = Math.floor(min / 60);
    if (hr < 24) return hr + '시간 전';
    const day = Math.floor(hr / 24);
    if (day < 30) return day + '일 전';
    const d = new Date(ts);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }
  function getPostNoiseLabelB166(p) {
    return String((p && (p.noiseType || p.subCategory || p.typeLabel || p.categoryLabel || p.type || p.title || p.category)) || '생활소음').trim();
  }

  function getIndoorOutdoorB166(p) {
    const rawSpace = String((p && (p.spaceType || p.placeType || p.locationType || p.envType || p.scope || p.mode || p.areaType || '')) || '').toLowerCase();
    if (rawSpace.includes('out') || rawSpace.includes('실외') || rawSpace.includes('도로')) return '실외';
    if (rawSpace.includes('in') || rawSpace.includes('실내') || rawSpace.includes('건물')) return '실내';
    if (p && typeof p.isOutdoor === 'boolean') return p.isOutdoor ? '실외' : '실내';
    if (p && typeof p.isIndoor === 'boolean') return p.isIndoor ? '실내' : '실외';

    const txt = (getPostNoiseLabelB166(p) + ' ' + String((p && p.category) || '')).toLowerCase();
    if (/(바이크|차량|굉음|공사|기계|욕설|기타 실외|실외|도로)/.test(txt)) return '실외';
    return '실내';
  }

  function matchCategoryB166(p, catId) {
    if (!catId || catId === 'all') return true;
    const cat = CAT_LIST_B166.find((c) => c.id === catId);
    if (!cat || !cat.keywords.length) return true;
    const haystack = [
      getPostNoiseLabelB166(p),
      p && p.category,
      p && p.subCategory,
      p && p.tag,
      p && p.title
    ].filter(Boolean).join(' ');
    return cat.keywords.some((kw) => haystack.includes(kw));
  }

function getPostCountsB166(p) {
    const heard = Array.isArray(p && p.empathyRecords) ? p.empathyRecords.length
      : Array.isArray(p && p.empathies) ? p.empathies.length
      : Array.isArray(p && p.heardUsers) ? p.heardUsers.length
      : Number((p && (p.empathyCount || p.heardCount || p.likes || p.meTooCount)) || 0);
    const legal = Array.isArray(p && p.lawyerVoteUids) ? p.lawyerVoteUids.length
      : Array.isArray(p && p.legalVotes) ? p.legalVotes.length
      : Array.isArray(p && p.agreeUsers) ? p.agreeUsers.length
      : Number((p && (p.lawyerVotes || p.legalCount || p.agreeCount || p.lawsuitAgreeCount)) || 0);
    const comments = (typeof getTotalCommentCount === 'function')
      ? getTotalCommentCount(p)
      : (Array.isArray(p && p.comments) ? p.comments.length : Number((p && p.commentCount) || 0));
    return { heard: heard, legal: legal, comments: comments };
  }

  function getStatusMetaB166(p) {
    const s = String((p && p.status) || '').toLowerCase();
    if (s.includes('resolv') || s.includes('해결') || s.includes('done')) {
      return { text: '해결됨', cls: 'solved' };
    }
    if (s.includes('chron') || s.includes('만성') || s.includes('재발')) {
      return { text: '만성·재발', cls: 'chronic' };
    }
    return { text: '발생 중', cls: 'active' };
  }

  function ensureStylesB166() {
    if (document.getElementById('b166-styles')) return;
    const style = document.createElement('style');
    style.id = 'b166-styles';
    style.textContent = [
      /* 1줄 주소 고시인성 스타일 (기존 카드 규격 유지) */
      '.b166-addr-inline { display: inline-flex !important; align-items: baseline; flex-wrap: nowrap; min-width: 0; max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; letter-spacing: -0.02em; }',
      '.b166-reg-up { font-size: 12.5px; font-weight: 500; color: #6B7684; }',
      '.b166-reg-dong { font-size: 13px; font-weight: 700; color: #191F28; }',
      '.b166-reg-user { font-size: 12px; font-weight: 500; color: #8B95A1; margin-left: 5px; flex-shrink: 0; }',

      /* 전국 최신순 카테고리 피드 오버레이 */
      '#b166-cat-feed {',
      '  position: fixed; inset: 0; left: 50%; transform: translateX(-50%);',
      '  width: 100%; max-width: 480px; z-index: 960; background: #F2F4F6;',
      '  display: flex; flex-direction: column; box-sizing: border-box;',
      '  font-family: "Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, sans-serif;',
      '  color: #191F28;',
      '}',
      '.b166-f-head { background: #FFFFFF; padding: 13px 16px 10px 12px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #F2F4F6; flex-shrink: 0; }',
      '.b166-f-head-l { display: flex; align-items: center; gap: 6px; min-width: 0; }',
      '.b166-f-back { border: none; background: transparent; font-size: 24px; color: #191F28; cursor: pointer; padding: 2px 6px; line-height: 1; }',
      '.b166-f-title { font-size: 16.5px; font-weight: 700; color: #191F28; letter-spacing: -0.03em; }',
      '.b166-f-write { border: none; background: #1D4ED8; color: #FFFFFF; font-size: 12px; font-weight: 600; padding: 7px 11px; border-radius: 999px; cursor: pointer; white-space: nowrap; }',

      '.b166-f-tabs { background: #FFFFFF; display: flex; gap: 6px; padding: 10px 14px 12px 14px; overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid #E5E8EB; flex-shrink: 0; }',
      '.b166-f-tabs::-webkit-scrollbar { display: none; }',
      '.b166-f-tab { flex: 0 0 auto; border: 1px solid #E5E8EB; background: #FFFFFF; color: #4E5968; font-size: 12.5px; font-weight: 500; padding: 6px 12px; border-radius: 999px; cursor: pointer; white-space: nowrap; letter-spacing: -0.02em; }',
      '.b166-f-tab.active { background: #191F28; border-color: #191F28; color: #FFFFFF; font-weight: 600; }',

      '.b166-f-meta-bar { padding: 11px 16px 2px 16px; display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #6B7684; flex-shrink: 0; }',
      '.b166-f-meta-cnt strong { color: #1D4ED8; font-weight: 700; }',
      '.b166-f-list { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 10px 16px 28px 16px; display: flex; flex-direction: column; gap: 11px; }',

      '.b166-card { background: #FFFFFF; border-radius: 16px; padding: 15px 16px; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04); cursor: pointer; transition: transform 0.12s ease; }',
      '.b166-card:active { transform: scale(0.985); }',
      '.b166-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 7px; }',
      '.b166-card-badges { display: flex; align-items: center; gap: 5px; min-width: 0; flex-wrap: wrap; }',
      '.b166-io-badge { font-size: 10.5px; font-weight: 700; padding: 2px 6px; border-radius: 6px; line-height: 1.3; flex-shrink: 0; }',
      '.b166-io-badge.in { background: #EFF6FF; color: #1D4ED8; }',
      '.b166-io-badge.out { background: #FFF7ED; color: #C2410C; }',
      '.b166-type-txt { font-size: 14px; font-weight: 700; color: #191F28; letter-spacing: -0.02em; }',
      '.b166-db-badge { font-size: 11px; font-weight: 700; color: #DC2626; background: #FEF2F2; padding: 2px 7px; border-radius: 999px; flex-shrink: 0; }',
      '.b166-st-badge { font-size: 11.5px; font-weight: 600; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px; }',
      '.b166-st-badge.active { color: #DC2626; }',
      '.b166-st-badge.solved { color: #059669; }',
      '.b166-st-badge.chronic { color: #333D4B; }',
      '.b166-st-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }',

      '.b166-card-region { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid #F2F4F6; }',
      '.b166-card-region-l { display: inline-flex; align-items: baseline; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }',
      '.b166-card-time { font-size: 11.5px; color: #8B95A1; flex-shrink: 0; }',
      '.b166-card-body { font-size: 13.5px; font-weight: 400; color: #333D4B; line-height: 1.48; margin-bottom: 10px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: keep-all; }',
      '.b166-card-foot { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: #6B7684; }',
      '.b166-card-stats { display: flex; align-items: center; gap: 11px; }',
      '.b166-card-stats b { color: #191F28; font-weight: 600; }',

      '.b166-empty { background: #FFFFFF; border-radius: 16px; padding: 34px 20px; text-align: center; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04); margin-top: 8px; }',
      '.b166-empty-ico { font-size: 32px; margin-bottom: 10px; }',
      '.b166-empty-t { font-size: 15px; font-weight: 700; color: #191F28; margin-bottom: 5px; }',
      '.b166-empty-s { font-size: 12.5px; color: #6B7684; line-height: 1.45; margin-bottom: 16px; word-break: keep-all; }',
      '.b166-empty-btns { display: flex; justify-content: center; gap: 8px; }',
      '.b166-ebtn { border: none; border-radius: 10px; padding: 9px 14px; font-size: 12.5px; font-weight: 600; cursor: pointer; }',
      '.b166-ebtn.sub { background: #F2F4F6; color: #333D4B; }',
      '.b166-ebtn.pri { background: #1D4ED8; color: #FFFFFF; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function triggerNoiseWriteB166() {
    const feed = document.getElementById('b166-cat-feed');
    if (feed) feed.remove();
    const lobby = document.getElementById('home-lobby-b157');
    if (lobby) {
      const writeCard = Array.from(lobby.querySelectorAll('.hl60-hero-card')).find((b) => (b.textContent || '').includes('소음기록'));
      if (writeCard) {
        writeCard.click();
        return;
      }
    }
    const origWrite = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('소음 올리기'));
    if (origWrite) origWrite.click();
  }


  let currentFeedCatId = 'all';

  function openCategoryFeedB166(initialCatId) {
    ensureStylesB166();
    currentFeedCatId = initialCatId || 'all';
    const old = document.getElementById('b166-cat-feed');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'b166-cat-feed';

    function renderFeedBody() {
      const allPosts = getSortedPostsV110();
      const filtered = allPosts.filter((p) => matchCategoryB166(p, currentFeedCatId));
      const activeCat = CAT_LIST_B166.find((c) => c.id === currentFeedCatId) || CAT_LIST_B166[0];

      const tabsHtml = CAT_LIST_B166.map((c) => (
        '<button type="button" class="b166-f-tab' + (c.id === currentFeedCatId ? ' active' : '') + '" data-cat="' + c.id + '">' + escB166(c.label) + '</button>'
      )).join('');

      let listHtml = '';
      if (filtered.length === 0) {
        listHtml = [
          '<div class="b166-empty">',
          '  <div class="b166-empty-ico">' + activeCat.icon + '</div>',
          '  <div class="b166-empty-t">' + escB166(activeCat.label) + ' 제보가 아직 없습니다</div>',
          '  <div class="b166-empty-s">전국에서 새로운 제보가 등록되면 최신순으로 이곳에 바로 표시됩니다.<br>첫 소음 기록을 남겨 이웃과 공감을 모아보세요.</div>',
          '  <div class="b166-empty-btns">',
          (currentFeedCatId !== 'all' ? '    <button type="button" class="b166-ebtn sub" id="b166-show-all">전체 소음 보기</button>' : ''),
          '    <button type="button" class="b166-ebtn pri" id="b166-first-write">+ 소음 제보하기</button>',
          '  </div>',
          '</div>'
        ].join('');
      } else {
        listHtml = filtered.map((p, idx) => {
          const io = getIndoorOutdoorB166(p);
          const ioCls = io === '실외' ? 'out' : 'in';
          const typeTxt = getPostNoiseLabelB166(p);
          const dbInfo = getDbBadgeInfoV110(p);
          const stMeta = getStatusMetaB166(p);
          const reg = parseRegionV110(p, () => {
            if (document.getElementById('b166-cat-feed')) renderFeedBody();
          });
          const bodyTxt = p.content || p.memo || p.description || p.text || p.message || '소음 제보 상세 내용을 확인해 주세요.';
          const counts = getPostCountsB166(p);
          const relTimeStr = formatRelativeTimeB166(getPostTimestampB166(p));

          return [
            '<div class="b166-card" data-pidx="' + idx + '" data-post-id="' + escB166(p.id || '') + '">',
            '  <div class="b166-card-top">',
            '    <div class="b166-card-badges">',
            '      <span class="b166-io-badge ' + ioCls + '">' + io + '</span>',
            '      <span class="b166-type-txt">' + escB166(typeTxt) + '</span>',
            '      <span class="b174-db-chip" style="background:' + dbInfo.bg + ';color:' + dbInfo.fg + ';">' + dbInfo.db + '</span>',
            '    </div>',
            '    <span class="b166-st-badge ' + stMeta.cls + '"><span class="b166-st-dot"></span>' + stMeta.text + '</span>',
            '  </div>',
            '  <div class="b166-card-region">',
            '    <div class="b166-card-region-l"><span class="b174-reg-line">' + reg.html + '</span></div>',
            '    <span class="b166-card-time">' + escB166(relTimeStr) + '</span>',
            '  </div>',
            '  <div class="b166-card-body">' + escB166(bodyTxt) + '</div>',
            '  <div class="b166-card-foot">',
            '    <div class="b166-card-stats">',
            '      <span>공감 <b>' + counts.heard + '</b></span>',
            '      <span>법적대응 <b>' + counts.legal + '</b></span>',
            '      <span>댓글 <b>' + counts.comments + '</b></span>',
            '    </div>',
            '    <span style="color:#1D4ED8;font-weight:600;">현장 보기 ›</span>',
            '  </div>',
            '</div>'
          ].join('');
        }).join('');
      }

      overlay.innerHTML = [
        '<div class="b166-f-head">',
        '  <div class="b166-f-head-l">',
        '    <button type="button" class="b166-f-back" id="b166-f-close">‹</button>',
        '    <div class="b166-f-title">전국 소음 제보</div>',
        '  </div>',
        '  <button type="button" class="b166-f-write" id="b166-f-write-btn">+ 소음 기록</button>',
        '</div>',
        '<div class="b166-f-tabs">' + tabsHtml + '</div>',
        '<div class="b166-f-meta-bar">',
        '  <span class="b166-f-meta-cnt">' + escB166(activeCat.label) + ' <strong>' + filtered.length + '건</strong></span>',
        '  <span>최신순 · 전국</span>',
        '</div>',
        '<div class="b166-f-list">' + listHtml + '</div>'
      ].join('');

      const closeBtn = overlay.querySelector('#b166-f-close');
      if (closeBtn) closeBtn.onclick = () => overlay.remove();

      const writeBtn = overlay.querySelector('#b166-f-write-btn');
      if (writeBtn) writeBtn.onclick = triggerNoiseWriteB166;

      const firstWrite = overlay.querySelector('#b166-first-write');
      if (firstWrite) firstWrite.onclick = triggerNoiseWriteB166;

      const showAll = overlay.querySelector('#b166-show-all');
      if (showAll) {
        showAll.onclick = () => {
          currentFeedCatId = 'all';
          renderFeedBody();
        };
      }

      overlay.querySelectorAll('.b166-f-tab').forEach((tab) => {
        tab.onclick = () => {
          currentFeedCatId = tab.dataset.cat || 'all';
          renderFeedBody();
        };
      });

      overlay.querySelectorAll('.b166-card').forEach((card) => {
        card.onclick = (e) => {
          const idx = Number(card.dataset.pidx);
          const p = (!isNaN(idx) && filtered[idx]) ? filtered[idx] : null;
          const pid = card.dataset.postId || (p && (p.id || p.docId));
          if (!pid) return;
          e.preventDefault();
          e.stopPropagation();
          overlay.remove();
          document.body.classList.add('b175-detail-open');
          if (typeof openDetailV2 === 'function') {
            openDetailV2(pid);
          }
        };
      });

      const activeTabEl = overlay.querySelector('.b166-f-tab.active');
      if (activeTabEl && typeof activeTabEl.scrollIntoView === 'function') {
        try { activeTabEl.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {}
      }
    }

    renderFeedBody();
    document.body.appendChild(overlay);
  }

/* =========================================================================
   0-11. 로비 정돈 + 하단바 깨짐/전환 잔상 수정 + 우리동네 소음패턴(실제맵+7일x24시간)
   ========================================================================= */
const RECENT_VIEWS_KEY_B157 = '53db_recent_views_v1';

function saveRecentViewB157(item) {
  if (!item || !item.title) return;
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_VIEWS_KEY_B157) || '[]');
    const filtered = list.filter((x) => !(x.type === item.type && x.title === item.title));
    filtered.unshift(Object.assign({ ts: Date.now() }, item));
    localStorage.setItem(RECENT_VIEWS_KEY_B157, JSON.stringify(filtered.slice(0, 20)));
  } catch (e) {}
}

function loadRecentViewsB157() {
  try { return JSON.parse(localStorage.getItem(RECENT_VIEWS_KEY_B157) || '[]'); }
  catch (e) { return []; }
}

function ensureHomeLobbyB157Styles() {

  const old = document.getElementById('home-lobby-b157-styles');
  if (old) old.remove();
  const style = document.createElement('style');
  style.id = 'home-lobby-b157-styles';
  style.textContent = [
    /* 전역 폰트 선명도(안티앨리어싱) 및 Pretendard 적용 */
    'body, button, input, textarea, #home-lobby-b157 {',
    '  font-family: "Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif !important;',
    '  -webkit-font-smoothing: antialiased;',
    '  -moz-osx-font-smoothing: grayscale;',
    '  text-rendering: optimizeLegibility;',
    '}',

    /* 원앱 하단 네비게이션 1줄 5등분 */
    'nav:not(#hl58-bottom-nav), .bottom-nav:not(#hl58-bottom-nav), #bottom-nav:not(#hl58-bottom-nav) {',
    '  display: flex !important; flex-direction: row !important; flex-wrap: nowrap !important;',
    '  align-items: center !important; justify-content: space-between !important;',
    '  overflow: hidden !important; height: 62px !important; box-sizing: border-box !important;',
    '}',
    'nav:not(#hl58-bottom-nav) > button, nav:not(#hl58-bottom-nav) > a,',
    '.bottom-nav:not(#hl58-bottom-nav) > button, #bottom-nav:not(#hl58-bottom-nav) > button {',
    '  flex: 1 1 0 !important; min-width: 0 !important; width: auto !important; max-width: none !important;',
    '  height: 100% !important; white-space: nowrap !important;',
    '}',
    'body.hl60-lobby-open #empty-map-banner-b156 { display: none !important; }',

    /* 홈(로비) 기본 컨테이너 */
    '#home-lobby-b157 {',
    '  position: fixed; top: 0; left: 50%; transform: translateX(-50%);',
    '  width: 100%; max-width: 480px; bottom: 62px; z-index: 880;',
    '  background: #F2F4F6; overflow-y: auto; -webkit-overflow-scrolling: touch;',
    '  box-sizing: border-box; color: #191F28; display: none; flex-direction: column;',
    '}',
    '.hl60-header { background: #FFFFFF; position: sticky; top: 0; z-index: 30; border-bottom: 1px solid #F2F4F6; }',
    '.hl60-top { padding: 13px 16px 6px 16px; display: flex; align-items: center; justify-content: space-between; }',
    '.hl60-brand { display: flex; align-items: center; gap: 7px; }',
    '.hl60-brand img { width: 24px; height: 24px; border-radius: 7px; object-fit: cover; }',
    '.hl60-brand-txt { font-size: 18px; font-weight: 800; color: #1D4ED8; letter-spacing: -0.03em; }',
    '.hl60-top-actions { display: flex; align-items: center; gap: 10px; }',
    '.hl60-top-btn { border: none; background: transparent; font-size: 13px; font-weight: 500; color: #4E5968; cursor: pointer; padding: 4px 2px; }',
    '.hl60-top-btn.blue { background: #EFF6FF; color: #1D4ED8; font-weight: 600; padding: 5px 10px; border-radius: 999px; font-size: 12px; }',
    '.hl60-tabs { display: flex; align-items: center; justify-content: space-between; padding: 2px 16px 0 16px; overflow-x: auto; scrollbar-width: none; }',
    '.hl60-tabs::-webkit-scrollbar { display: none; }',
    '.hl60-tab { flex: 0 0 auto; border: none; background: transparent; padding: 9px 4px 10px 4px; font-size: 14px; font-weight: 500; color: #8B95A1; cursor: pointer; position: relative; white-space: nowrap; letter-spacing: -0.02em; }',
    '.hl60-tab.active { color: #191F28; font-weight: 700; }',
    '.hl60-tab.active::after { content: ""; position: absolute; left: 2px; right: 2px; bottom: 0; height: 2px; background: #191F28; border-radius: 2px; }',

    /* 본문 & 검색창 */
    '.hl60-body { flex: 1 0 auto; padding: 14px 16px 24px 16px; display: flex; flex-direction: column; gap: 14px; box-sizing: border-box; }',
    '.hl60-search { display: flex; align-items: center; gap: 9px; height: 46px; padding: 0 15px; border: 1.5px solid #2563EB; border-radius: 999px; background: #FFFFFF; box-sizing: border-box; }',
    '.hl60-search input { flex: 1; border: none !important; outline: none !important; background: transparent !important; box-shadow: none !important; font-size: 14px; font-weight: 400; color: #191F28; letter-spacing: -0.02em; padding: 0; margin: 0; }',
    '.hl60-search input::placeholder { color: #8B95A1; font-weight: 400; }',

    /* 상단 2단 핵심 액션 카드 (로톡 스타일: 테두리 빼고 깔끔한 그림자 + 700/400 위계) */
    '.hl60-hero-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }',
    '.hl60-hero-card {',
    '  background: #FFFFFF; border: none; border-radius: 16px; padding: 16px 14px;',
    '  display: flex; flex-direction: column; justify-content: space-between; min-height: 92px;',
    '  text-align: left; cursor: pointer; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);',
    '  transition: transform 0.12s ease; box-sizing: border-box;',
    '}',
    '.hl60-hero-card:active { transform: scale(0.98); }',
    '.hl60-hero-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; }',
    '.hl60-hero-t { font-size: 15.5px; font-weight: 700; color: #191F28; letter-spacing: -0.03em; line-height: 1.3; }',
    '.hl60-hero-ico { width: 32px; height: 32px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; }',
    '.hl60-hero-sub { font-size: 12px; font-weight: 400; color: #6B7684; margin-top: 8px; line-height: 1.35; letter-spacing: -0.02em; }',

    /* 4x2 컬러 퀵 메뉴 (라벨 500 Medium으로 선명하게) */
    '.hl60-quick-box { background: #FFFFFF; border: none; border-radius: 16px; padding: 16px 10px 14px 10px; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04); }',
    '.hl60-quick-grid { display: grid; grid-template-columns: repeat(4, 1fr); row-gap: 15px; column-gap: 4px; }',
    '.hl60-qbtn { border: none; background: transparent; display: flex; flex-direction: column; align-items: center; gap: 6px; cursor: pointer; padding: 0; position: relative; }',
    '.hl60-qbtn:active { transform: scale(0.95); }',
    '.hl60-qico { width: 44px; height: 44px; border-radius: 14px; display: flex; align-items: center; justify-content: center; font-size: 20px; }',
    '.hl60-qlbl { font-size: 12px; font-weight: 500; color: #333D4B; letter-spacing: -0.02em; white-space: nowrap; }',
    '.hl60-qbadge { position: absolute; top: -5px; right: 6px; font-size: 9.5px; font-weight: 700; padding: 2px 5px; border-radius: 999px; color: #FFFFFF; line-height: 1; }',

    /* 딥블루 강조 띠 배너 */
    '.hl60-banner {',
    '  position: relative; overflow: hidden; width: 100%; min-height: 102px; border: none; border-radius: 15px;',
    '  padding: 15px 118px 15px 16px; text-align: left; cursor: pointer;',
    '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%); color: #FFFFFF;',
    '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
    '  box-shadow: 0 4px 14px rgba(30, 58, 138, 0.18); box-sizing: border-box;',
    '}',
    '.hl60-banner-txt { position: relative; z-index: 2; }',
    '.hl60-banner-tag { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700; background: rgba(255,255,255,0.22); padding: 3px 9px; border-radius: 999px; margin-bottom: 6px; }',
    '.hl60-banner-t { font-size: 14.5px; font-weight: 700; line-height: 1.42; letter-spacing: -0.02em; word-break: keep-all; }',
    '.hl60-banner-lawyer-img {',
    '  position: absolute; right: 8px; bottom: 0; height: 98px; width: auto;',
    '  object-fit: contain; pointer-events: none; z-index: 1;',
    '  filter: drop-shadow(0 4px 8px rgba(15, 23, 42, 0.22));',
    '}',

    /* 하단 실시간 소음기록 & 수임사례 섹션 */
    '.hl60-sec-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }',
    '.hl60-sec-title-wrap { display: flex; align-items: center; gap: 6px; }',
    '.hl60-sec-title { font-size: 16px; font-weight: 700; color: #191F28; letter-spacing: -0.03em; }',
    '.hl60-live-badge { display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 700; color: #DC2626; background: #FEF2F2; padding: 2px 7px; border-radius: 999px; }',
    '.hl60-live-dot { width: 5px; height: 5px; border-radius: 50%; background: #DC2626; }',
    '.hl60-solve-badge { font-size: 10px; font-weight: 700; color: #1D4ED8; background: #EFF6FF; padding: 2px 7px; border-radius: 999px; }',
    '.hl60-more { border: none; background: transparent; font-size: 12.5px; font-weight: 500; color: #6B7684; cursor: pointer; }',
    '.hl60-empty-space { background: #FFFFFF; border: none; border-radius: 14px; padding: 16px 14px; display: flex; align-items: center; gap: 12px; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03); box-sizing: border-box; }',
    '.hl60-empty-ico { width: 38px; height: 38px; border-radius: 11px; background: #F2F4F6; display: flex; align-items: center; justify-content: center; font-size: 17px; flex-shrink: 0; }',
    '.hl60-empty-t { font-size: 13.5px; font-weight: 600; color: #333D4B; margin-bottom: 2px; letter-spacing: -0.02em; }',
    '.hl60-empty-s { font-size: 12px; font-weight: 400; color: #8B95A1; line-height: 1.4; letter-spacing: -0.01em; }',
    '.hl60-post-card { background: #FFFFFF; border: none; border-radius: 16px; overflow: hidden; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04); cursor: pointer; }',
    '.hl60-card-map { width: 100%; height: 140px; background: #E5E8EB; }',
    '.hl60-card-info { padding: 12px 14px; }',
    '.hl60-post-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }',
    '.hl60-dong-tag { font-size: 12px; font-weight: 600; color: #1D4ED8; }',
    '.hl60-meta { font-size: 11.5px; font-weight: 400; color: #8B95A1; }',
    '.hl60-post-txt { font-size: 14px; font-weight: 600; color: #191F28; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',

    /* 하단 5탭 고정 바 & 서브오버레이 */
    '#hl58-bottom-nav {',
    '  position: fixed; left: 50%; transform: translateX(-50%); bottom: 0;',
    '  width: 100%; max-width: 480px; height: 62px; z-index: 890;',
    '  background: #FFFFFF; border-top: 1px solid #F2F4F6;',
    '  display: none; grid-template-columns: repeat(5, 1fr); align-items: center;',
    '  padding-bottom: env(safe-area-inset-bottom); box-sizing: border-box;',
    '}',
    '.hl58-bnav-btn { border: none; background: transparent; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: #8B95A1; font-size: 11px; font-weight: 500; cursor: pointer; padding: 6px 0; }',
    '.hl58-bnav-btn.active { color: #1D4ED8; font-weight: 700; }',
    '.hl60-sub-overlay { position: fixed; inset: 0; left: 50%; transform: translateX(-50%); width: 100%; max-width: 480px; z-index: 950; background: #FFFFFF; display: flex; flex-direction: column; font-family: inherit; }',
    '.hl60-sub-head { display: flex; align-items: center; gap: 8px; padding: 13px 16px; border-bottom: 1px solid #F2F4F6; flex-shrink: 0; }',
    '.hl60-sub-back { border: none; background: transparent; font-size: 24px; color: #191F28; cursor: pointer; padding: 0 6px; line-height: 1; }',
    '.hl60-sub-title { font-size: 16.5px; font-weight: 700; color: #191F28; letter-spacing: -0.02em; }',
    '.hl60-sub-body { flex: 1; overflow-y: auto; padding: 14px 16px 32px 16px; display: flex; flex-direction: column; gap: 14px; }',
    '.hl60-addr-bar { display: flex; align-items: center; gap: 8px; width: 100%; max-width: 100%; box-sizing: border-box; overflow: hidden; background: #F2F4F6; border: none; border-radius: 11px; padding: 9px 12px; }',
    '.hl60-addr-bar svg { flex: 0 0 16px; width: 16px; height: 16px; }',
    '.hl60-addr-inp { flex: 1 1 0%; min-width: 0 !important; width: 0; max-width: 100%; border: none; background: transparent; outline: none; font-size: 13.5px; font-weight: 600; color: #191F28; box-sizing: border-box; }',
    '.hl60-addr-go { flex: 0 0 auto; border: none; background: #1D4ED8; color: #FFFFFF; font-size: 12.5px; font-weight: 600; padding: 7px 13px; border-radius: 8px; cursor: pointer; white-space: nowrap; flex-shrink: 0; }',
    '#modal-112 { z-index: 9999 !important; }',
    '.hl60-pat-map { width: 100%; height: 175px; border-radius: 13px; border: 1px solid #E5E8EB; overflow: hidden; background: #F2F4F6; }',
    '.hl60-hm-wrap { background: #FFFFFF; border: 1px solid #E5E8EB; border-radius: 14px; padding: 13px 11px 11px 11px; }',
    '.hl60-hm-row { display: grid; grid-template-columns: 20px repeat(24, 1fr); gap: 2px; align-items: center; margin-bottom: 3px; }',
    '.hl60-hm-day { font-size: 11px; font-weight: 600; color: #4E5968; text-align: center; }',
    '.hl60-hm-cell { height: 18px; border-radius: 3px; background: #F2F4F6; cursor: default; transition: transform 0.1s; }',
    '.hl60-hm-cell.lv1 { background: #3B82F6; cursor: pointer; }',
    '.hl60-hm-cell.lv2 { background: #F59E0B; cursor: pointer; }',
    '.hl60-hm-cell.lv3 { background: #DC2626; cursor: pointer; }',
    '.hl60-hm-cell.selected { outline: 2px solid #191F28; transform: scale(1.12); z-index: 2; }',
    '.hl60-hm-axis { display: flex; justify-content: space-between; padding-left: 22px; font-size: 10.5px; font-weight: 500; color: #8B95A1; margin-top: 4px; }',
    '.hl60-hm-legend { display: flex; justify-content: flex-end; gap: 10px; font-size: 11px; font-weight: 500; color: #6B7684; margin-top: 8px; }',
    '.hl60-hm-dot { width: 8px; height: 8px; border-radius: 2px; display: inline-block; margin-right: 4px; vertical-align: middle; }',
    '.hl60-hm-detail { background: #F2F4F6; border-radius: 12px; padding: 13px 14px; font-size: 13px; color: #333D4B; line-height: 1.5; }'
  ].join('\n');
  document.head.appendChild(style);
}

function replacePartnerTermsB157() {
  const mapPairs = [
    ['[+ 입점]', '[+ 파트너 신청]'],
    ['+ 입점 신청', '+ 파트너 신청'],
    ['+ 입점', '+ 파트너 신청'],
    ['입점 계정', '파트너 변호사'],
    ['신규 변호사 입점 대기 중', '지역 파트너 변호사 등록 대기 중'],
    ['입점 승인 후 프로필이 표시됩니다.', '파트너 승인 후 프로필이 표시됩니다.'],
    ['입점 신청', '파트너 신청']
  ];
  document.querySelectorAll('button, span, div, p').forEach((el) => {
    if (el.children.length > 0) return;
    if (el.closest('#home-lobby-b157') || el.closest('#hl58-bottom-nav')) return;
    const txt = (el.textContent || '').trim();
    if (!txt || !txt.includes('입점')) return;
    let next = txt;
    for (let i = 0; i < mapPairs.length; i++) {
      if (next.includes(mapPairs[i][0])) next = next.replaceAll(mapPairs[i][0], mapPairs[i][1]);
    }
    if (next !== txt) el.textContent = next;
  });
}

function openRecentViewsB157(onSelectAction) {
  const existing = document.getElementById('modal-recent-views-b158');
  if (existing) existing.remove();
  const list = loadRecentViewsB157();
  const overlay = document.createElement('div');
  overlay.id = 'modal-recent-views-b158';
  overlay.className = 'hl60-sub-overlay';
  const typeLabel = { pattern: '소음패턴', map: '소음지도', lawyer: '변호사', post: '소음기록' };
  const listHtml = list.length
    ? list.map((item, idx) => `<div class="hl60-post-card" data-rv-idx="${idx}"><div class="hl60-post-top"><span class="hl60-dong-tag">${escapeHtmlV121(typeLabel[item.type] || '조회')}</span><span class="hl60-meta">바로 이동 ›</span></div><div class="hl60-post-txt" style="margin-bottom:2px;">${escapeHtmlV121(item.title)}</div><div class="hl60-meta">${escapeHtmlV121(item.sub || '')}</div></div>`).join('')
    : '<div class="hl60-empty-space"><div class="hl60-empty-t">최근 조회한 기록이 없습니다</div><div class="hl60-empty-s">소음지도, 소음패턴, 변호사를 확인하면 자동으로 저장됩니다.</div></div>';
  overlay.innerHTML = `<div class="hl60-sub-head"><button type="button" class="hl60-sub-back" id="hl60-rv-back">‹</button><div class="hl60-sub-title">최근 조회</div></div><div class="hl60-sub-body">${listHtml}</div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#hl60-rv-back').onclick = () => overlay.remove();
  overlay.querySelectorAll('[data-rv-idx]').forEach((el) => {
    el.onclick = () => {
      const item = list[Number(el.dataset.rvIdx)];
      overlay.remove();
      if (item && typeof onSelectAction === 'function') onSelectAction(item);
    };
  });
}
  const B169_ADMIN_EMAILS = ['53decibel.official@gmail.com'];
  const B169_STYLE_ID = 'b169-lobby-ux-styles';
  const B169_NOTIF_ID = 'modal-b168-notif';
  const B169_DRAWER_ID = 'modal-b168-drawer';
  const B169_MYPOSTS_ID = 'mp169-subpage-myposts';
  const B169_SEEN_KEY = '53db_notif_seen_ts_b168';
  const B169_CONSENT_KEY = '53db_lawyer_consents_v1';

  const HERO_ICONS_B169 = {
    map:
      '<svg data-b169-hero="1" width="38" height="38" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<linearGradient id="b169g_mp" x1="6" y1="14" x2="42" y2="40" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#60A5FA"/><stop offset="100%" stop-color="#2563EB"/></linearGradient>' +
      '<linearGradient id="b169g_pn" x1="24" y1="5" x2="24" y2="29" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#FB7185"/><stop offset="100%" stop-color="#E11D48"/></linearGradient>' +
      '</defs>' +
      '<path d="M6 17.5L17.5 13.5V37.5L6 41.5V17.5Z" fill="#93C5FD"/>' +
      '<path d="M17.5 13.5L30.5 18V42L17.5 37.5V13.5Z" fill="url(#b169g_mp)"/>' +
      '<path d="M30.5 18L42 14V38L30.5 42V18Z" fill="#BFDBFE"/>' +
      '<path d="M24 5.5C18.5 5.5 14 9.9 14 15.3C14 21.8 22.1 29.2 23.4 30.3C23.75 30.6 24.25 30.6 24.6 30.3C25.9 29.2 34 21.8 34 15.3C34 9.9 29.5 5.5 24 5.5Z" fill="url(#b169g_pn)" stroke="#FFFFFF" stroke-width="2"/>' +
      '<circle cx="24" cy="15.2" r="4.2" fill="#FFFFFF"/>' +
      '</svg>',

    record:
      '<svg data-b169-hero="1" width="38" height="38" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<linearGradient id="b169g_pc" x1="12" y1="12" x2="36" y2="36" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#FBBF24"/><stop offset="100%" stop-color="#EA580C"/></linearGradient>' +
      '</defs>' +
      '<path d="M9 39.5H39" stroke="#FED7AA" stroke-width="3" stroke-linecap="round"/>' +
      '<g transform="rotate(42 24 23)">' +
      '<rect x="19" y="7" width="10" height="6.5" rx="2.5" fill="#FB7185"/>' +
      '<rect x="19" y="12.2" width="10" height="3.2" fill="#CBD5E1"/>' +
      '<rect x="19" y="15.2" width="10" height="17" fill="url(#b169g_pc)"/>' +
      '<path d="M19 32.2H29L25.4 39.8C24.8 41 23.2 41 22.6 39.8L19 32.2Z" fill="#FDE68A"/>' +
      '<path d="M22.2 38.2H25.8L24.7 40.3C24.4 40.9 23.6 40.9 23.3 40.3L22.2 38.2Z" fill="#1E293B"/>' +
      '</g></svg>'
  };

  const ICONS_B168 = {
    floor:
      '<svg data-b168-svg="1" width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="b168g_fl" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#1D4ED8"/></linearGradient></defs>' +
      '<ellipse cx="24" cy="40.5" rx="15" ry="3.2" fill="none" stroke="#93C5FD" stroke-width="2" opacity="0.85"/>' +
      '<g transform="rotate(-10 15 21)">' +
      '<path d="M11.2 21.5C10.5 16.5 12.2 12.5 15.8 12.5C19.2 12.5 20.5 16.2 19.8 20.8C19.4 23.2 18.2 24.5 18.1 26.8C18 29.3 16.8 31 14.8 31C12.7 31 11.4 29.2 11.5 26.7C11.5 24.7 11.4 23.2 11.2 21.5Z" fill="url(#b168g_fl)"/>' +
      '<circle cx="11.2" cy="10.2" r="2.0" fill="#60A5FA"/><circle cx="14.5" cy="8.2" r="2.1" fill="#3B82F6"/>' +
      '<circle cx="18.0" cy="8.5" r="2.2" fill="#2563EB"/><circle cx="20.7" cy="10.8" r="1.7" fill="#60A5FA"/></g>' +
      '<g transform="rotate(10 33 25)">' +
      '<path d="M28.2 25.5C27.5 20.5 29.2 16.5 32.8 16.5C36.2 16.5 37.5 20.2 36.8 24.8C36.4 27.2 35.2 28.5 35.1 30.8C35 33.3 33.8 35 31.8 35C29.7 35 28.4 33.2 28.5 30.7C28.5 28.7 28.4 27.2 28.2 25.5Z" fill="url(#b168g_fl)"/>' +
      '<circle cx="27.3" cy="14.8" r="1.7" fill="#60A5FA"/><circle cx="30.0" cy="12.5" r="2.2" fill="#2563EB"/>' +
      '<circle cx="33.5" cy="12.2" r="2.1" fill="#3B82F6"/><circle cx="36.8" cy="14.2" r="2.0" fill="#60A5FA"/></g></svg>',

    pet:
      '<svg data-b168-svg="1" width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="b168g_dg" x1="12" y1="10" x2="36" y2="40" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#FCD34D"/><stop offset="100%" stop-color="#F59E0B"/></linearGradient>' +
      '<linearGradient id="b168g_ear" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#B45309"/><stop offset="100%" stop-color="#92400E"/></linearGradient></defs>' +
      '<path d="M13 13C7.5 14 5.5 21 7.2 27.2C8.2 30.8 12.2 30.5 14 26.8L16 18L13 13Z" fill="url(#b168g_ear)"/>' +
      '<path d="M35 13C40.5 14 42.5 21 40.8 27.2C39.8 30.8 35.8 30.5 34 26.8L32 18L35 13Z" fill="url(#b168g_ear)"/>' +
      '<path d="M11 23C11 14.5 16.5 9.5 24 9.5C31.5 9.5 37 14.5 37 23C37 32.5 31.8 39 24 39C16.2 39 11 32.5 11 23Z" fill="url(#b168g_dg)"/>' +
      '<ellipse cx="24" cy="30.5" rx="9" ry="7" fill="#FEF3C7"/>' +
      '<circle cx="18.2" cy="21.8" r="2.3" fill="#451A03"/><circle cx="29.8" cy="21.8" r="2.3" fill="#451A03"/>' +
      '<circle cx="19" cy="21" r="0.8" fill="#FFFFFF"/><circle cx="30.6" cy="21" r="0.8" fill="#FFFFFF"/>' +
      '<ellipse cx="24" cy="27.2" rx="3.4" ry="2.4" fill="#451A03"/>' +
      '<path d="M24 29.6V32M21.2 32C22 33.4 23.2 33.6 24 32.2C24.8 33.6 26 33.4 26.8 32" stroke="#78350F" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',

    loud:
      '<svg data-b168-svg="1" width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="b168g_mg" x1="8" y1="14" x2="32" y2="30" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#FB7185"/><stop offset="100%" stop-color="#E11D48"/></linearGradient></defs>' +
      '<g transform="rotate(-14 23 23)">' +
      '<rect x="11.8" y="25" width="5.2" height="12.5" rx="2.6" fill="#334155"/>' +
      '<path d="M9.3 19L28.8 11.5V32.5L9.3 25V19Z" fill="url(#b168g_mg)"/>' +
      '<rect x="4.8" y="18.2" width="5.5" height="7.6" rx="2.75" fill="#475569"/>' +
      '<ellipse cx="28.8" cy="22" rx="3.2" ry="10.5" fill="#FFE4E6" stroke="#BE123C" stroke-width="1.6"/>' +
      '<path d="M34.6 17C36.8 19 36.8 25 34.6 27" stroke="#F43F5E" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M38.6 13.5C42.2 17.2 42.2 26.8 38.6 30.5" stroke="#FB7185" stroke-width="2.6" stroke-linecap="round"/></g></svg>',

    bike:
      '<svg data-b168-svg="1" width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="b168g_sc" x1="10" y1="16" x2="36" y2="34" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#2DD4BF"/><stop offset="100%" stop-color="#0D9488"/></linearGradient></defs>' +
      '<line x1="4.5" y1="29" x2="9.5" y2="29" stroke="#5EEAD4" stroke-width="2.4" stroke-linecap="round"/>' +
      '<line x1="6.5" y1="33.5" x2="10.2" y2="33.5" stroke="#99F6E4" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="15" cy="34.5" r="5.6" fill="#1E293B"/><circle cx="15" cy="34.5" r="2.3" fill="#E2E8F0"/>' +
      '<circle cx="35.5" cy="34.5" r="5.6" fill="#1E293B"/><circle cx="35.5" cy="34.5" r="2.3" fill="#E2E8F0"/>' +
      '<path d="M10.5 31C10.5 25.5 14 23 19.5 23H26.5L29 14.5H32.2L31 18.5C35.2 20 38.5 24 39.5 31H29.5C28.5 33.2 26.8 34.2 23 34.2H18.5C14.5 34.2 10.5 33.2 10.5 31Z" fill="url(#b168g_sc)"/>' +
      '<path d="M13 22.8H22.2C23.5 22.8 24.2 21.8 23.8 20.6C23.4 19.5 22.3 19 21 19H14.5C13.1 19 12.2 20 12.2 21.2C12.2 22.1 12.5 22.8 13 22.8Z" fill="#1E293B"/>' +
      '<rect x="27.5" y="12.5" width="7.5" height="3.2" rx="1.6" fill="#1E293B"/>' +
      '<circle cx="34.8" cy="20.2" r="2.3" fill="#FEF08A"/>' +
      '<path d="M21 28.5H27" stroke="#CCFBF1" stroke-width="2" stroke-linecap="round" opacity="0.85"/></svg>',

    const:
      '<svg data-b168-svg="1" width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="b168g_br" x1="6" y1="14" x2="42" y2="29" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#FDE047"/><stop offset="100%" stop-color="#EAB308"/></linearGradient>' +
      '<clipPath id="b168c_br"><rect x="6" y="14" width="36" height="14.5" rx="4"/></clipPath></defs>' +
      '<rect x="11.5" y="27" width="4.4" height="13.5" rx="2" fill="#64748B"/>' +
      '<rect x="32.1" y="27" width="4.4" height="13.5" rx="2" fill="#64748B"/>' +
      '<rect x="9.5" y="38.2" width="8.4" height="3" rx="1.5" fill="#475569"/>' +
      '<rect x="30.1" y="38.2" width="8.4" height="3" rx="1.5" fill="#475569"/>' +
      '<circle cx="14.5" cy="13.2" r="3.4" fill="#F97316"/><circle cx="33.5" cy="13.2" r="3.4" fill="#F97316"/>' +
      '<circle cx="13.6" cy="12.3" r="1.1" fill="#FEF3C7"/><circle cx="32.6" cy="12.3" r="1.1" fill="#FEF3C7"/>' +
      '<rect x="6" y="14" width="36" height="14.5" rx="4" fill="url(#b168g_br)"/>' +
      '<g clip-path="url(#b168c_br)">' +
      '<polygon points="8,29 14,13 19.5,13 13.5,29" fill="#1E293B"/>' +
      '<polygon points="19.5,29 25.5,13 31,13 25,29" fill="#1E293B"/>' +
      '<polygon points="31,29 37,13 42.5,13 36.5,29" fill="#1E293B"/></g></svg>',

    life:
      '<svg data-b168-svg="1" width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="b168g_sh" x1="12" y1="8" x2="34" y2="28" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#0284C7"/></linearGradient></defs>' +
      '<path d="M9 12.5H15C18.5 12.5 21 14.5 22.8 17.5" stroke="#64748B" stroke-width="4.2" stroke-linecap="round"/>' +
      '<path d="M16 25C19 18 24.5 14 29.8 17.2C35 20.4 33.8 27 28 32L16 25Z" fill="url(#b168g_sh)"/>' +
      '<path d="M14.2 24.2L29 32.8" stroke="#0369A1" stroke-width="3.6" stroke-linecap="round"/>' +
      '<line x1="13.5" y1="29.5" x2="10.2" y2="35" stroke="#38BDF8" stroke-width="3" stroke-linecap="round"/>' +
      '<line x1="18.8" y1="32.5" x2="15" y2="39.2" stroke="#0EA5E9" stroke-width="3" stroke-linecap="round"/>' +
      '<line x1="24.2" y1="35.6" x2="21.5" y2="40.5" stroke="#7DD3FC" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="8.2" cy="39" r="1.8" fill="#7DD3FC"/></svg>',

    pattern:
      '<svg data-b168-svg="1" width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="6.5" y="11" width="7.2" height="7.2" rx="2.2" fill="#E2E8F0"/>' +
      '<rect x="6.5" y="20.4" width="7.2" height="7.2" rx="2.2" fill="#3B82F6"/>' +
      '<rect x="6.5" y="29.8" width="7.2" height="7.2" rx="2.2" fill="#60A5FA"/>' +
      '<rect x="15.8" y="11" width="7.2" height="7.2" rx="2.2" fill="#F59E0B"/>' +
      '<rect x="15.8" y="20.4" width="7.2" height="7.2" rx="2.2" fill="#10B981"/>' +
      '<rect x="15.8" y="29.8" width="7.2" height="7.2" rx="2.2" fill="#34D399"/>' +
      '<rect x="25.1" y="11" width="7.2" height="7.2" rx="2.2" fill="#EF4444"/>' +
      '<rect x="25.1" y="20.4" width="7.2" height="7.2" rx="2.2" fill="#F59E0B"/>' +
      '<rect x="25.1" y="29.8" width="7.2" height="7.2" rx="2.2" fill="#10B981"/>' +
      '<rect x="34.4" y="11" width="7.2" height="7.2" rx="2.2" fill="#E2E8F0"/>' +
      '<rect x="34.4" y="20.4" width="7.2" height="7.2" rx="2.2" fill="#EF4444"/>' +
      '<rect x="34.4" y="29.8" width="7.2" height="7.2" rx="2.2" fill="#3B82F6"/></svg>',

    siren:
      '<svg data-b168-svg="1" width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="b168g_sr" x1="14" y1="16" x2="34" y2="34" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#F87171"/><stop offset="100%" stop-color="#DC2626"/></linearGradient></defs>' +
      '<line x1="24" y1="8.5" x2="24" y2="12.8" stroke="#EF4444" stroke-width="2.8" stroke-linecap="round"/>' +
      '<line x1="13" y1="13" x2="16.2" y2="16.2" stroke="#F87171" stroke-width="2.8" stroke-linecap="round"/>' +
      '<line x1="35" y1="13" x2="31.8" y2="16.2" stroke="#F87171" stroke-width="2.8" stroke-linecap="round"/>' +
      '<path d="M12.5 33.5L15 22C16 17.5 19.6 15 24 15C28.4 15 32 17.5 33 22L35.5 33.5H12.5Z" fill="url(#b168g_sr)"/>' +
      '<path d="M18.2 26.5C18.6 23 20 20.2 22.3 19" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity="0.72"/>' +
      '<rect x="8.5" y="33" width="31" height="7" rx="3.5" fill="#1E293B"/>' +
      '<rect x="13" y="35.2" width="22" height="1.8" rx="0.9" fill="#475569"/></svg>'
  };

  const escB169 = escapeHtmlV121;

  function getAuthUserB169() {
    let uid = '', email = '', loggedIn = false;
    try {
      if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
        const u = firebase.auth().currentUser;
        uid = String(u.uid || '');
        email = String(u.email || '').toLowerCase().trim();
        loggedIn = true;
      }
    } catch (e) {}
    try {
      if (!loggedIn && typeof state !== 'undefined' && state.user && state.user.loggedIn) {
        uid = String(state.user.uid || '');
        email = String(state.user.email || '').toLowerCase().trim();
        loggedIn = true;
      }
    } catch (e) {}
    const isAdmin = !!(email && B169_ADMIN_EMAILS.includes(email));
    return { uid, email, loggedIn, isAdmin };
  }



  function injectStylesB169() {
    const old168 = document.getElementById('b168-lobby-ux-styles');
    if (old168) old168.remove();
    if (document.getElementById(B169_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = B169_STYLE_ID;
    style.textContent = [
      '#home-lobby-b157 .hl60-top-actions > :not(#b168-top-actions) { display: none !important; }',
      '#b168-top-actions { display: inline-flex; align-items: center; gap: 2px; flex-shrink: 0; }',
      '.b168-hdr-icon-btn {',
      '  position: relative; width: 38px; height: 38px; border: none; border-radius: 10px;',
      '  background: transparent; color: #191F28; cursor: pointer;',
      '  display: inline-flex; align-items: center; justify-content: center; padding: 0;',
      '  -webkit-tap-highlight-color: transparent;',
      '}',
      '.b168-hdr-icon-btn:active { background: #F2F4F6; }',
      '.b168-notif-dot {',
      '  position: absolute; top: 7px; right: 7px; width: 7px; height: 7px;',
      '  border-radius: 50%; background: #EF4444; border: 1.5px solid #FFFFFF; display: none;',
      '}',
      '.b168-notif-dot.show { display: block; }',
      '.b168-notif-dot.has-count {',
      '  top: 2px; right: 2px; width: auto; min-width: 17px; height: 17px; padding: 0 4px;',
      '  border-radius: 999px; font-size: 10px; font-weight: 800; color: #FFFFFF;',
      '  display: inline-flex; align-items: center; justify-content: center; line-height: 1;',
      '}',
      '.b168-notif-tabs { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 10px 16px; background: #FFFFFF; border-bottom: 1px solid #EEF1F4; flex-shrink: 0; }',
      '.b168-notif-tab-row { display: flex; gap: 6px; }',
      '.b168-notif-tab { border: 1px solid #E2E8F0; background: #FFFFFF; color: #4E5968; font-size: 12.5px; font-weight: 600; padding: 5px 11px; border-radius: 999px; cursor: pointer; }',
      '.b168-notif-tab.active { background: #191F28; border-color: #191F28; color: #FFFFFF; font-weight: 700; }',
      '.b168-notif-readall { border: none; background: transparent; color: #1D4ED8; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; }',
      '.b168-notif-sec-lbl { font-size: 12px; font-weight: 800; color: #64748B; padding: 4px 2px 0; }',
      '.b168-notif-card.unread { background: #EFF6FF; border: 1px solid #DBEAFE; }',
      '.b168-notif-tag.act { background: #DBEAFE; color: #1E40AF; }',
      '.b168-notif-tag.sup { background: #E0F2FE; color: #0369A1; }',
      '.b168-notif-tag.law { background: #FFE4E6; color: #BE123C; }',
      '.b168-notif-tag.rem { background: #FEF3C7; color: #B45309; }',
      '#home-lobby-b157 .hl60-hero-ico {',
      '  width: 40px !important; height: 40px !important;',
      '  background: transparent !important; background-color: transparent !important;',
      '  background-image: none !important; border: none !important;',
      '  border-radius: 0 !important; box-shadow: none !important;',
      '  padding: 0 !important; overflow: visible !important;',
      '  display: flex !important; align-items: center !important; justify-content: center !important;',
      '}',
      '#home-lobby-b157 .hl60-hero-ico svg { width: 38px !important; height: 38px !important; display: block !important; }',
      '#home-lobby-b157 .hl60-quick-box { padding: 18px 10px 16px 10px !important; }',
      '#home-lobby-b157 .hl60-quick-grid { row-gap: 18px !important; }',
      '#home-lobby-b157 .hl60-qbtn { gap: 7px !important; }',
      '#home-lobby-b157 .hl60-qico {',
      '  width: 48px !important; height: 48px !important;',
      '  background: transparent !important; background-color: transparent !important;',
      '  background-image: none !important; border: none !important;',
      '  border-radius: 0 !important; box-shadow: none !important;',
      '  padding: 0 !important; overflow: visible !important;',
      '  display: flex !important; align-items: center !important; justify-content: center !important;',
      '}',
      '#home-lobby-b157 .hl60-qico svg { width: 42px !important; height: 42px !important; display: block !important; }',
      '#home-lobby-b157 .hl60-qlbl { font-size: 12px !important; font-weight: 600 !important; color: #333D4B !important; }',
      '#home-lobby-b157 .hl60-qbadge {',
      '  position: absolute !important; top: -6px !important; left: 50% !important;',
      '  margin-left: 5px !important; right: auto !important; z-index: 3 !important;',
      '  box-shadow: 0 2px 5px rgba(15, 23, 42, 0.16) !important;',
      '}',
      '#home-lobby-b157 #hl60-latest-map, #home-lobby-b157 #hl60-solved-map { display: none !important; }',
      '.b169-live-badges { display: flex; align-items: center; gap: 5px; margin-bottom: 6px; flex-wrap: wrap; }',
      '.b169-pill { font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 6px; }',
      '.b169-pill.in { background: #EFF6FF; color: #1D4ED8; }',
      '.b169-pill.out { background: #FFF7ED; color: #C2410C; }',
      '.b169-pill.db { background: #FEF2F2; color: #DC2626; }',
      '.b169-pill.ok { background: #ECFDF5; color: #047857; }',
      '.mp132-role-chip.admin { background: #1E3A8A !important; color: #FFFFFF !important; }',
      '#modal-b168-notif[hidden], #modal-b168-drawer[hidden] { display: none !important; }',
      '#modal-b168-notif {',
      '  position: fixed; inset: 0; left: 50%; transform: translateX(-50%);',
      '  width: 100%; max-width: 480px; z-index: 9985;',
      '  background: #FFFFFF; display: flex; flex-direction: column; box-sizing: border-box;',
      '  font-family: "Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, sans-serif;',
      '}',
      '.b168-sheet-head {',
      '  height: 54px; flex-shrink: 0; padding: 0 16px; border-bottom: 1px solid #EEF1F4;',
      '  display: flex; align-items: center; justify-content: space-between; background: #FFFFFF;',
      '}',
      '.b168-sheet-title { font-size: 17px; font-weight: 700; color: #191F28; letter-spacing: -0.02em; }',
      '.b168-close-btn {',
      '  width: 36px; height: 36px; border: none; border-radius: 999px; background: transparent;',
      '  color: #4E5968; font-size: 20px; font-weight: 500; cursor: pointer;',
      '  display: inline-flex; align-items: center; justify-content: center;',
      '}',
      '.b168-close-btn:active { background: #F2F4F6; }',
      '.b168-notif-body { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; background: #F2F4F6; padding: 14px 16px 32px; display: flex; flex-direction: column; gap: 10px; }',
      '.b168-notif-card { background: #FFFFFF; border-radius: 14px; padding: 14px 15px; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04); text-align: left; border: none; width: 100%; cursor: pointer; box-sizing: border-box; }',
      '.b168-notif-card.static { cursor: default; }',
      '.b168-notif-tag { display: inline-block; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; margin-bottom: 6px; background: #EFF6FF; color: #1D4ED8; }',
      '.b168-notif-tag.live { background: #FEF2F2; color: #DC2626; }',
      '.b168-notif-t { font-size: 14.5px; font-weight: 700; color: #191F28; margin-bottom: 3px; line-height: 1.38; }',
      '.b168-notif-s { font-size: 13px; font-weight: 400; color: #6B7684; line-height: 1.48; word-break: keep-all; }',
      '.b168-notif-time { font-size: 11.5px; color: #8B95A1; margin-top: 6px; }',
      '#modal-b168-drawer {',
      '  position: fixed; inset: 0; left: 50%; transform: translateX(-50%);',
      '  width: 100%; max-width: 480px; z-index: 9980;',
      '  background: rgba(15, 23, 42, 0.45); display: flex; justify-content: flex-end;',
      '  font-family: "Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, sans-serif;',
      '}',
      '.b168-drawer-panel {',
      '  width: min(82vw, 312px); height: 100%; background: #FFFFFF;',
      '  display: flex; flex-direction: column; box-shadow: -8px 0 28px rgba(15, 23, 42, 0.16);',
      '  box-sizing: border-box;',
      '}',
      '.b168-drawer-head {',
      '  height: 56px; flex-shrink: 0; padding: 0 14px 0 18px; border-bottom: 1px solid #F2F4F6;',
      '  display: flex; align-items: center; justify-content: space-between;',
      '}',
      '.b168-drawer-brand { display: flex; align-items: center; gap: 7px; font-size: 17px; font-weight: 800; color: #1D4ED8; letter-spacing: -0.03em; }',
      '.b168-drawer-brand img { width: 22px; height: 22px; border-radius: 6px; object-fit: cover; }',
      '.b168-drawer-scroll { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px 0 24px; }',
      '.b168-drawer-user {',
      '  margin: 0 16px 14px; padding: 13px 14px; border-radius: 13px; background: #F2F4F6;',
      '  display: flex; align-items: center; justify-content: space-between; gap: 8px;',
      '  border: none; width: calc(100% - 32px); cursor: pointer; text-align: left; box-sizing: border-box;',
      '}',
      '.b168-drawer-user strong { display: block; font-size: 14.5px; font-weight: 700; color: #191F28; }',
      '.b168-drawer-user span { display: block; font-size: 12px; color: #6B7684; margin-top: 2px; }',
      '.b168-menu-sec { padding: 8px 0 6px; border-top: 1px solid #F2F4F6; }',
      '.b168-menu-sec:first-of-type { border-top: none; }',
      '.b168-menu-lbl { padding: 6px 18px 4px; font-size: 11.5px; font-weight: 700; color: #8B95A1; }',
      '.b168-menu-item {',
      '  width: 100%; border: none; background: #FFFFFF; padding: 12px 18px;',
      '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
      '  font-size: 14.5px; font-weight: 500; color: #191F28; cursor: pointer; text-align: left; box-sizing: border-box;',
      '}',
      '.b168-menu-item:active { background: #F2F4F6; }',
      '.b168-menu-item .chev { color: #B0B8C1; font-size: 16px; }',
      '.b168-menu-item .pill-em { font-size: 10.5px; font-weight: 700; color: #DC2626; background: #FEF2F2; padding: 2px 6px; border-radius: 999px; margin-left: 6px; }',
      '.b168-menu-item .pill-ai { font-size: 10.5px; font-weight: 700; color: #1D4ED8; background: #EFF6FF; padding: 2px 6px; border-radius: 999px; margin-left: 6px; }',
      '.b168-drawer-foot { flex-shrink: 0; padding: 12px 18px max(16px, env(safe-area-inset-bottom)); border-top: 1px solid #F2F4F6; font-size: 11.5px; color: #8B95A1; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  /* ---- [v1.1.4] 스레드형 앱 내 활동 알림 (6종 + 숫자 배지 + 필터 + 즉시 이동) ---- */
  let activityNotifsV113 = [];
  let activityNotifUnsubV113 = null;
  let activityNotifUidV113 = '';
  let activityNotifLoadedV114 = false;
  let lastReminderCheckAtV114 = 0;
  let notifActiveFilterV113 = 'all';

  /* [v1.2.2] 운영 공지 · 패치 완료 자동 알림 피드 (신규 패치 시 배열 맨 위에 1건만 추가하면 자동 노출) */
  const SYS_NOTICE_READ_KEY_V115 = '53db_sys_notices_read_v115';
  const SYSTEM_NOTICES_V115 = [
    {
      id: 'notice-domain-53db-v122',
      tag: '안내',
      tagCls: 'act',
      title: '[안내] 53데시벨 주소가 더 짧고 쉬워졌습니다',
      lines: [
        '이제 https://53db.kr 로 편하게 들어오실 수 있습니다.',
        '지금 보시는 화면 그대로 계속 쓰셔도 공감·댓글·지도 모두 잘 됩니다.',
        '바탕화면 아이콘을 새로 설치하시려면, 기존 아이콘을 지우신 뒤 아래 주소를 눌러 바로 설치해 주세요.'
      ],
      linkUrl: 'https://53db.kr/app.html?install=1',
      linkLabel: '👉 https://53db.kr (누르면 바로 설치)',
      isInstallLink: true,
      timeLabel: '2026.12.30 공지'
    },
    {
      id: 'patch-done-' + DISPLAY_APP_VERSION,
      tag: '패치 완료',
      tagCls: 'sup',
      title: '[패치 완료 · ' + DISPLAY_APP_VERSION + '] 수정패치 작업을 마쳤습니다',
      lines: [
        '01/02 11:45경 진입 화면 흔들림 제거, 특별 문서 닫기 시 알림함 복귀, 변호사 전용맵 배너 이미지 적용 및 열림 속도 최적화 패치를 완료했습니다.',
        '작업 중 잠시 이용에 불편을 드렸다면 죄송합니다. 늘 함께해 주셔서 감사합니다.'
      ],
      linkUrl: '',
      linkLabel: '',
      timeLabel: '2027.01.02 11:45'
    }
  ];

  function getReadSysNoticesV115() {
    try {
      const arr = JSON.parse(localStorage.getItem(SYS_NOTICE_READ_KEY_V115) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }
  function isSysNoticeReadV115(id) {
    return getReadSysNoticesV115().includes(id);
  }
  function markSysNoticeReadV115(id) {
    if (!id) return;
    try {
      const list = getReadSysNoticesV115();
      if (!list.includes(id)) {
        list.push(id);
        localStorage.setItem(SYS_NOTICE_READ_KEY_V115, JSON.stringify(list));
      }
    } catch (e) {}
    updateNotifDotB169();
  }
  function markAllSysNoticesReadV115() {
    try {
      const ids = SYSTEM_NOTICES_V115.map((n) => n.id);
      localStorage.setItem(SYS_NOTICE_READ_KEY_V115, JSON.stringify(ids));
    } catch (e) {}
  }
  function getUnreadSysNoticeCountV115() {
    const read = getReadSysNoticesV115();
    return SYSTEM_NOTICES_V115.filter((n) => n && !read.includes(n.id)).length;
  }

  function sendActivityNotifV113(payload) {
    try {
      if (!payload || !payload.recipientUid || !payload.postId) return;
      const acc = getActiveAuthAccountV131();
      const myUid = (acc && acc.uid) || '';
      if (!myUid || myUid === String(payload.recipientUid)) return;
      if (String(payload.recipientUid).startsWith('qa-') || String(payload.recipientUid).startsWith('anon_')) return;
      if (typeof firebase === 'undefined' || !firebase.firestore) return;

      const nid = 'ntf-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      firebase.firestore().collection('notifications').doc(nid).set({
        id: nid,
        recipientUid: String(payload.recipientUid),
        actorUid: String(myUid),
        actorName: String(payload.actorName || '이웃 주민'),
        type: String(payload.type || 'comment'),
        postId: String(payload.postId),
        postTitle: String(payload.postTitle || '소음 제보'),
        snippet: String(payload.snippet || '').slice(0, 90),
        read: false,
        createdAt: Date.now()
      }).catch((err) => {
        console.warn('[53dB v1.1.4] notif write warn:', err);
      });
    } catch (e) {}
  }
  window.sendActivityNotifV113 = sendActivityNotifV113;

  function stopActivityNotifListenerV113() {
    if (activityNotifUnsubV113) {
      try { activityNotifUnsubV113(); } catch (e) {}
      activityNotifUnsubV113 = null;
    }
    activityNotifUidV113 = '';
    activityNotifLoadedV114 = false;
    lastReminderCheckAtV114 = 0;
    activityNotifsV113 = [];
    updateNotifDotB169();
  }

  function startActivityNotifListenerV113(uid) {
    if (!uid) {
      stopActivityNotifListenerV113();
      return;
    }
    if (activityNotifUidV113 === uid && activityNotifUnsubV113) return;
    stopActivityNotifListenerV113();
    activityNotifUidV113 = uid;
    try {
      if (typeof firebase !== 'undefined' && firebase.firestore) {
        activityNotifUnsubV113 = firebase.firestore()
          .collection('notifications')
          .where('recipientUid', '==', uid)
          .limit(60)
          .onSnapshot((snap) => {
            const list = [];
            snap.forEach((d) => {
              const data = d.data();
              if (data) list.push(Object.assign({ id: d.id }, data));
            });
            list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
            activityNotifsV113 = list;
            activityNotifLoadedV114 = true;
            updateNotifDotB169();
            const sheet = document.getElementById(B169_NOTIF_ID);
            if (sheet && !sheet.hidden) renderNotifSheetBodyV113();
            setTimeout(() => checkAndEmit2DayReminderV114(false), 700);
          }, (err) => {
            console.warn('[53dB v1.1.4] notif listen warn:', err);
          });
      }
    } catch (e) {}
  }

  function getUnreadActivityCountV113() {
    return activityNotifsV113.filter((n) => n && !n.read).length + getUnreadSysNoticeCountV115();
  }

  function getLatestPostTsB169() {
    const posts = getSortedPostsB169();
    return posts.length ? Number(posts[0].timestamp || posts[0].createdAt || 0) : 0;
  }

  function hasUnreadNotifB169() {
    if (getUnreadActivityCountV113() > 0) return true;
    try {
      const seen = localStorage.getItem(B169_SEEN_KEY);
      if (seen === null) return getLatestPostTsB169() > 0;
      return getLatestPostTsB169() > (Number(seen) || 0);
    } catch (e) {
      return false;
    }
  }

  function updateNotifDotB169() {
    const dot = document.getElementById('b168-notif-dot');
    if (!dot) return;
    const specialList = (typeof window.getSpecialDocAlertsV120 === 'function') ? window.getSpecialDocAlertsV120() : [];
    const unreadSpecial = specialList.filter((x) => !x.seen).length;
    const unreadAct = getUnreadActivityCountV113() + unreadSpecial;
    if (unreadAct > 0) {
      dot.textContent = unreadAct > 9 ? '9+' : String(unreadAct);
      dot.classList.add('show', 'has-count');
    } else {
      dot.textContent = '';
      dot.classList.remove('has-count');
      dot.classList.toggle('show', hasUnreadNotifB169());
    }
    const bellBtn = dot.closest('button') || dot.parentElement;
    if (bellBtn) {
      bellBtn.classList.toggle('b180-bell-special-pulse', unreadSpecial > 0);
    }
  }

  function boostModalZB169(id) {
    const el = document.getElementById(id);
    if (el && !el.hidden) {
      el.style.setProperty('z-index', '9995', 'important');
    }
  }

  function openMyPageFromB169() {
    const bnavBtns = Array.from(document.querySelectorAll('#hl58-bottom-nav button'));
    const bnavMy = bnavBtns.find((b) => /마이|내정보/.test((b.textContent || '').replace(/\s+/g, '')));
    if (bnavMy) { bnavMy.click(); return; }
    const origMy = document.querySelector('#home-lobby-b157 [data-b168-orig="mypage"]');
    if (origMy) { origMy.click(); return; }
    const fallback = document.getElementById('btn-open-qa');
    if (fallback) {
      fallback.click();
      setTimeout(() => boostModalZB169('modal-qa'), 40);
    }
  }

  /* ---- 1) 알림 시트 (스레드형 필터 + 내 제보/댓글 활동 알림 우선) ---- */
  function ensureNotifSheetB169() {
    let el = document.getElementById(B169_NOTIF_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = B169_NOTIF_ID;
      el.hidden = true;
      el.innerHTML =
        '<div class="b168-sheet-head">' +
        '  <div class="b168-sheet-title">활동 알림</div>' +
        '  <button type="button" class="b168-close-btn" id="btn-b168-notif-close" aria-label="닫기">×</button>' +
        '</div>' +
        '<div class="b168-notif-tabs">' +
        '  <div class="b168-notif-tab-row">' +
        '    <button type="button" class="b168-notif-tab active" data-ntf-flt="all">전체</button>' +
        '    <button type="button" class="b168-notif-tab" data-ntf-flt="cmt">댓글</button>' +
        '    <button type="button" class="b168-notif-tab" data-ntf-flt="react">공감·함께합니다</button>' +
        '  </div>' +
        '  <button type="button" class="b168-notif-readall" id="btn-b168-notif-readall">모두 읽음</button>' +
        '</div>' +
        '<div class="b168-notif-body" id="b168-notif-body"></div>';
      document.body.appendChild(el);
      el.querySelector('#btn-b168-notif-close').onclick = () => { el.hidden = true; };
      el.querySelectorAll('[data-ntf-flt]').forEach((tb) => {
        tb.onclick = () => {
          notifActiveFilterV113 = tb.dataset.ntfFlt || 'all';
          el.querySelectorAll('[data-ntf-flt]').forEach((x) => x.classList.toggle('active', x === tb));
          renderNotifSheetBodyV113();
        };
      });
      el.querySelector('#btn-b168-notif-readall').onclick = () => {
        markAllActivityNotifsReadV113();
      };
    }
    return el;
  }

  function markNotifReadV113(notifId) {
    const item = activityNotifsV113.find((x) => x && x.id === notifId);
    if (item && !item.read) {
      item.read = true;
      updateNotifDotB169();
      try {
        if (typeof firebase !== 'undefined' && firebase.firestore) {
          firebase.firestore().collection('notifications').doc(notifId).update({ read: true, readAt: Date.now() }).catch(() => {});
        }
      } catch (e) {}
    }
  }

  function markAllActivityNotifsReadV113() {
    const unread = activityNotifsV113.filter((x) => x && !x.read);
    const unreadSys = getUnreadSysNoticeCountV115();
    unread.forEach((x) => {
      x.read = true;
      try {
        if (typeof firebase !== 'undefined' && firebase.firestore) {
          firebase.firestore().collection('notifications').doc(x.id).update({ read: true, readAt: Date.now() }).catch(() => {});
        }
      } catch (e) {}
    });
    markAllSysNoticesReadV115();
    updateNotifDotB169();
    renderNotifSheetBodyV113();
    const remSp = (typeof window.getSpecialDocAlertsV120 === 'function')
      ? window.getSpecialDocAlertsV120().filter((x) => x && !x.seen).length
      : 0;
    if (unread.length > 0 || unreadSys > 0) {
      safeToast(remSp > 0
        ? `일반 알림을 읽음 처리했습니다. (미확인 특별 문서 ${remSp}건 남음)`
        : '모든 알림을 읽음 처리했습니다.');
    } else if (remSp > 0) {
      safeToast(`미확인 특별 문서 ${remSp}건이 남아 있습니다. 빨간 점이 표시된 카드를 눌러 확인해 주세요.`);
    }
  }

  /* [v1.1.4] 2일(48시간) 이상 추가 기록 없는 본인 '발생 중' 제보 리마인더 자동 생성 */
  function checkAndEmit2DayReminderV114(throttle) {
    try {
      const uid = activityNotifUidV113;
      if (!uid || !activityNotifLoadedV114) return;
      if (String(uid).startsWith('qa-') || String(uid).startsWith('anon_')) return;
      const now = Date.now();
      if (throttle && now - lastReminderCheckAtV114 < 60000) return;
      const st = getAppState();
      if (!st || !Array.isArray(st.posts) || !st.posts.length) return;
      if (typeof firebase === 'undefined' || !firebase.firestore) return;
      lastReminderCheckAtV114 = now;

      const REM_MS = 48 * 3600 * 1000;
      const myActivePosts = st.posts.filter((p) =>
        p && p.id && !p.retainedBy && p.status !== 'resolved' &&
        p.authorAccountId && String(p.authorAccountId) === String(uid)
      );

      myActivePosts.forEach((p) => {
        const stats = (typeof window.getAuthorFollowupStatsV114 === 'function')
          ? window.getAuthorFollowupStatsV114(p)
          : { latestAuthorLogAt: Number(p.timestamp || p.createdAt || 0) };
        const lastLogTs = Number(stats.latestAuthorLogAt || p.timestamp || p.createdAt || 0);
        if (!lastLogTs || (now - lastLogTs) < REM_MS) return;

        const alreadyInServer = activityNotifsV113.some((n) =>
          n && n.type === 'reminder' && String(n.postId) === String(p.id) &&
          (now - (Number(n.createdAt) || 0)) < REM_MS
        );
        if (alreadyInServer) return;

        const lsKey = '53db_rem_v114_' + uid + '_' + p.id;
        let lastSentLocal = 0;
        try { lastSentLocal = Number(localStorage.getItem(lsKey) || 0); } catch (e) {}
        if (lastSentLocal && (now - lastSentLocal) < REM_MS) return;

        try { localStorage.setItem(lsKey, String(now)); } catch (e) {}
        const nid = 'ntf-rem-' + now + '-' + Math.random().toString(36).slice(2, 6);
        const postTitle = ((p.adminDong || p.dong || '우리동네') + ' · ' + (p.category || '소음 제보'));
        firebase.firestore().collection('notifications').doc(nid).set({
          id: nid,
          recipientUid: String(uid),
          actorUid: String(uid),
          actorName: '53데시벨 기록 리마인더',
          type: 'reminder',
          postId: String(p.id),
          postTitle: postTitle,
          snippet: '아직도 반복된다면 기록해 주세요. 변호사 수임 가능성이 더욱 높아집니다.',
          read: false,
          createdAt: now
        }).catch((err) => {
          console.warn('[53dB v1.1.4] reminder write warn:', err);
        });
      });
    } catch (e) {}
  }

  function getNotifMetaV113(n) {
    const t = String(n.type || '');
    const actor = n.actorName || '이웃 주민';
    if (t === 'reminder') return { tag: '기록 리마인더', cls: 'rem', title: '반복되는 소음, 추가 기록을 남겨보세요' };
    if (t === 'empathy') return { tag: '저도 들었어요', cls: 'act', title: `${actor}님이 [저도 들었어요]를 눌렀어요` };
    if (t === 'support') return { tag: '함께합니다', cls: 'sup', title: `${actor}님이 [함께합니다]로 응원했어요` };
    if (t === 'lawyer') return { tag: '법적 대응 찬성', cls: 'law', title: `${actor}님이 [법적 대응 찬성]에 참여했어요` };
    if (t === 'comment') return { tag: '새 댓글', cls: 'act', title: `${actor}님이 회원님의 제보에 댓글을 남겼어요` };
    if (t === 'reply') return { tag: '새 댓글', cls: 'act', title: `${actor}님이 회원님에게 댓글을 남겼어요` };
    if (t === 'like') return { tag: '댓글 공감', cls: 'sup', title: `${actor}님이 회원님의 댓글에 공감했어요` };
    return { tag: '활동 알림', cls: 'act', title: `${actor}님의 새 활동이 도착했어요` };
  }

  function renderNotifSheetBodyV113() {
    const el = document.getElementById(B169_NOTIF_ID);
    if (!el) return;
    const body = el.querySelector('#b168-notif-body');
    const cards = [];

    if (notifActiveFilterV113 === 'all' && typeof window.buildSpecialDocNotifCardsV120 === 'function') {
      const spHtml = window.buildSpecialDocNotifCardsV120();
      if (spHtml) cards.push(spHtml);
    }

    if (notifActiveFilterV113 === 'all' && SYSTEM_NOTICES_V115.length > 0) {
      cards.push('<div class="b168-notif-sec-lbl">운영 안내 · 패치 소식</div>');
      SYSTEM_NOTICES_V115.forEach((sn) => {
        const read = isSysNoticeReadV115(sn.id);
        const bodyHtml = (sn.lines || []).map((ln) => escB169(ln)).join('<br>');
        const linkHtml = sn.linkUrl
          ? '<div style="margin-top:8px;"><a href="' + escB169(sn.linkUrl) + '" target="_blank" rel="noopener noreferrer" data-sys-ntf-link="' + escB169(sn.id) + '" style="display:inline-flex;align-items:center;gap:4px;font-size:13.5px;font-weight:800;color:#1D4ED8;text-decoration:underline;word-break:break-all;">' + escB169(sn.linkLabel || sn.linkUrl) + '</a></div>'
          : '';
        cards.push(
          '<div class="b168-notif-card' + (read ? ' static' : ' unread') + '" data-sys-ntf-id="' + escB169(sn.id) + '" style="cursor:pointer;">' +
          '  <span class="b168-notif-tag ' + escB169(sn.tagCls || 'act') + '">' + escB169(sn.tag || '안내') + '</span>' +
          '  <div class="b168-notif-t">' + escB169(sn.title) + '</div>' +
          '  <div class="b168-notif-s" style="line-height:1.58;">' + bodyHtml + linkHtml + '</div>' +
          (sn.timeLabel ? '  <div class="b168-notif-time">' + escB169(sn.timeLabel) + '</div>' : '') +
          '</div>'
        );
      });
    }

    const filteredActs = activityNotifsV113.filter((n) => {
      if (!n) return false;
      if (notifActiveFilterV113 === 'cmt') return n.type === 'comment' || n.type === 'reply';
      if (notifActiveFilterV113 === 'react') return n.type === 'empathy' || n.type === 'support' || n.type === 'lawyer' || n.type === 'like';
      return true;
    });

    if (filteredActs.length > 0) {
      cards.push('<div class="b168-notif-sec-lbl">내 활동 알림 (' + filteredActs.length + ')</div>');
      filteredActs.slice(0, 30).forEach((n) => {
        const meta = getNotifMetaV113(n);
        const timeStr = (typeof relTime === 'function' && n.createdAt) ? relTime(Number(n.createdAt)) : '';
        cards.push(
          '<button type="button" class="b168-notif-card' + (n.read ? '' : ' unread') + '" data-b168-post-id="' + escB169(n.postId) + '" data-ntf-id="' + escB169(n.id) + '" data-ntf-type="' + escB169(n.type || '') + '">' +
          '  <span class="b168-notif-tag ' + meta.cls + '">' + escB169(meta.tag) + '</span>' +
          '  <div class="b168-notif-t">' + escB169(meta.title) + '</div>' +
          (n.snippet ? '  <div class="b168-notif-s">' + escB169(n.snippet) + '</div>' : '') +
          '  <div class="b168-notif-time">' + escB169((n.postTitle ? n.postTitle + (timeStr ? ' · ' : '') : '') + timeStr) + '</div>' +
          '</button>'
        );
      });
    } else {
      cards.push(
        '<div class="b168-notif-card static">' +
        '  <div class="b168-notif-t">도착한 내 활동 알림이 없습니다</div>' +
        '  <div class="b168-notif-s">내 제보에 [저도 들었어요]·[함께합니다]·[법적 대응 찬성]·댓글이 달리거나 내 댓글에 새 댓글·공감이 달리면 이곳에 바로 표시됩니다.</div>' +
        '</div>'
      );
    }

    if (notifActiveFilterV113 === 'all') {
      const posts = getSortedPostsB169().slice(0, 5);
      if (posts.length > 0) {
        cards.push('<div class="b168-notif-sec-lbl" style="margin-top:6px;">전국 실시간 제보</div>');
        posts.forEach((p) => {
          if (!p || !p.id) return;
          const dong = p.adminDong || p.dong || '우리동네';
          const cat = p.category || '소음 제보';
          const snippet = String(p.content || '소음 기록이 등록되었습니다.').slice(0, 52);
          const ts = Number(p.timestamp || p.createdAt || 0);
          const timeStr = (typeof relTime === 'function' && ts) ? relTime(ts) : '';
          cards.push(
            '<button type="button" class="b168-notif-card" data-b168-post-id="' + escB169(p.id) + '">' +
            '  <span class="b168-notif-tag live">실시간 제보</span>' +
            '  <div class="b168-notif-t">' + escB169(dong + ' · ' + cat) + '</div>' +
            '  <div class="b168-notif-s">' + escB169(snippet) + '</div>' +
            (timeStr ? '  <div class="b168-notif-time">' + escB169(timeStr) + '</div>' : '') +
            '</button>'
          );
        });
      }

      cards.push(
        '<div class="b168-notif-card static">' +
        '  <span class="b168-notif-tag">공지</span>' +
        '  <div class="b168-notif-t">53데시벨 이용 안내</div>' +
        '  <div class="b168-notif-s">53dB 이상 반복 소음을 기록해 두시면 이웃 참여와 법적 대응 찬성이 모인 사건에 담당 변호사가 연결됩니다.</div>' +
        '</div>'
      );
    }

    body.innerHTML = cards.join('');
    body.querySelectorAll('[data-sys-ntf-id]').forEach((cardEl) => {
      cardEl.onclick = () => {
        const sid = cardEl.dataset.sysNtfId;
        if (sid && !isSysNoticeReadV115(sid)) {
          markSysNoticeReadV115(sid);
          cardEl.classList.remove('unread');
          cardEl.classList.add('static');
        }
      };
    });
    body.querySelectorAll('[data-sys-ntf-link]').forEach((aEl) => {
      aEl.onclick = (ev) => {
        ev.stopPropagation();
        const sid = aEl.dataset.sysNtfLink;
        if (sid) markSysNoticeReadV115(sid);
        const href = aEl.getAttribute('href') || '';
        if (href.includes('install=1')) {
          if (isStandaloneAppV116() && location.hostname === '53db.kr') {
            ev.preventDefault();
            safeToast('✓ 이미 새 53데시벨 앱으로 이용 중이십니다!');
            return;
          }
          if (window.__db53DeferredInstallPrompt) {
            ev.preventDefault();
            triggerNativeInstallV116();
            return;
          }
          if (location.hostname === '53db.kr' && location.pathname.endsWith('/app.html')) {
            ev.preventDefault();
            el.hidden = true;
            openAndroidInstallModalV116();
            return;
          }
        }
      };
    });
    body.querySelectorAll('[data-b168-post-id]').forEach((btn) => {
      btn.onclick = () => {
        const pid = btn.dataset.b168PostId;
        const nid = btn.dataset.ntfId;
        const nType = btn.dataset.ntfType || '';
        if (nid) markNotifReadV113(nid);
        el.hidden = true;
        if (typeof openDetailV2 === 'function') {
          openDetailV2(pid, nType === 'reminder');
          if (nType === 'reminder') {
            setTimeout(() => {
              try {
                const st = getAppState();
                const post = st && Array.isArray(st.posts) ? st.posts.find((x) => x && x.id === pid) : null;
                if (post && typeof setReplyTarget === 'function') {
                  setReplyTarget('origin', post.author || '제보자', 'origin', 1, post.authorAccountId || '');
                }
              } catch (e) {}
            }, 130);
          }
        }
      };
    });
  }

  function openNotifSheetB169() {
    const el = ensureNotifSheetB169();
    renderNotifSheetBodyV113();
    try { localStorage.setItem(B169_SEEN_KEY, String(getLatestPostTsB169() || 0)); } catch (e) {}
    updateNotifDotB169();
    el.hidden = false;
  }

  /* ---- 3) 우측 슬라이드 전체메뉴 드로어 ---- */
  function ensureDrawerB169() {
    let el = document.getElementById(B169_DRAWER_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = B169_DRAWER_ID;
      el.hidden = true;
      el.innerHTML =
        '<div class="b168-drawer-panel">' +
        '  <div class="b168-drawer-head">' +
        '    <div class="b168-drawer-brand"><img src="./icon-192.png" alt="53데시벨"/><span>53데시벨</span></div>' +
        '    <button type="button" class="b168-close-btn" id="btn-b168-drawer-close" aria-label="닫기">×</button>' +
        '  </div>' +
        '  <div class="b168-drawer-scroll">' +
        '    <button type="button" class="b168-drawer-user" id="b168-dr-mypage">' +
        '      <div><strong id="b168-dr-uname">마이페이지</strong><span id="b168-dr-usub">내 동네·연락처·알림 설정</span></div>' +
        '      <span style="color:#8B95A1; font-size:18px;">›</span>' +
        '    </button>' +
        '    <div class="b168-menu-sec" id="b169-dr-admin-sec" hidden>' +
        '      <div class="b168-menu-lbl">운영자 전용</div>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="admin"><span>PC 통합 관리자 센터 열기</span><span class="chev">›</span></button>' +
        '    </div>' +
        '    <div class="b168-menu-sec">' +
        '      <div class="b168-menu-lbl">주요 서비스</div>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="map"><span>우리동네 소음지도</span><span class="chev">›</span></button>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="pattern"><span>우리동네 소음패턴<span class="pill-ai">AI</span></span><span class="chev">›</span></button>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="112"><span>112 문자신고<span class="pill-em">긴급</span></span><span class="chev">›</span></button>' +
        '    </div>' +
        '    <div class="b168-menu-sec">' +
        '      <div class="b168-menu-lbl">변호사 · 법률 대응</div>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="partner"><span>변호사 파트너 신청</span><span class="chev">›</span></button>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="lmap"><span>변호사 전용맵 둘러보기</span><span class="chev">›</span></button>' +
        '    </div>' +
        '    <div class="b168-menu-sec">' +
        '      <div class="b168-menu-lbl">안내 · 고객지원</div>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="notif"><span>알림 · 공지사항</span><span class="chev">›</span></button>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="guide"><span>53데시벨 이용 안내 다시 보기</span><span class="chev">›</span></button>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="inquiry"><span>1:1 문의하기</span><span class="chev">›</span></button>' +
        '      <button type="button" class="b168-menu-item" data-b168-act="policy"><span>개인정보처리방침 · 위치기반 약관</span><span class="chev">›</span></button>' +
        '    </div>' +
        '  </div>' +
        '  <div class="b168-drawer-foot">53데시벨 ' + DISPLAY_APP_VERSION + '</div>' +
        '</div>';
      document.body.appendChild(el);

      el.addEventListener('click', (e) => { if (e.target === el) el.hidden = true; });
      el.querySelector('#btn-b168-drawer-close').onclick = () => { el.hidden = true; };
      el.querySelector('#b168-dr-mypage').onclick = () => { el.hidden = true; openMyPageFromB169(); };

      el.querySelectorAll('[data-b168-act]').forEach((btn) => {
        btn.onclick = () => {
          const act = btn.dataset.b168Act;
          el.hidden = true;
          if (act === 'admin') {
            window.open('./admin.html', '_blank');
          } else if (act === 'map') {
            const tab = Array.from(document.querySelectorAll('#home-lobby-b157 .hl60-tab')).find((t) => (t.textContent || '').includes('소음지도'));
            if (tab) tab.click();
            else if (typeof switchTab === 'function') switchTab('map');
          } else if (act === 'pattern') {
            openAreaNoisePatternB175();
          } else if (act === '112') {
            const g112 = document.getElementById('btn-global-112');
            if (g112) g112.click();
            setTimeout(() => boostModalZB169('modal-112'), 40);
          } else if (act === 'partner') {
            const origP = document.querySelector('#home-lobby-b157 [data-b168-orig="partner"]');
            if (origP) origP.click();
            else {
              const ejBtn = document.getElementById('btn-legal-expert-join');
              if (ejBtn) ejBtn.click();
            }
            setTimeout(() => boostModalZB169('modal-expert-join'), 50);
          } else if (act === 'lmap') {
            const tab = Array.from(document.querySelectorAll('#home-lobby-b157 .hl60-tab')).find((t) => (t.textContent || '').trim() === '변호사');
            if (tab) {
              tab.click();
              setTimeout(() => {
                const lBtn = document.getElementById('btn-open-lawyer-cases');
                if (lBtn) lBtn.click();
              }, 260);
            } else {
              const lBtn = document.getElementById('btn-open-lawyer-cases');
              if (lBtn) lBtn.click();
            }
          } else if (act === 'notif') {
            openNotifSheetB169();
          } else if (act === 'guide') {
            const rp = document.getElementById('btn-replay-splash');
            if (rp) rp.click();
            else if (typeof goScreen === 'function') goScreen('screen-splash');
          } else if (act === 'inquiry') {
            const iqBtn = document.getElementById('btn-open-inquiry');
            if (iqBtn) iqBtn.click();
            setTimeout(() => {
              const mq = document.getElementById('modal-inquiry');
              if (mq && mq.hidden) mq.hidden = false;
              boostModalZB169('modal-inquiry');
            }, 50);
          } else if (act === 'policy') {
            const plBtn = document.getElementById('btn-open-policy-from-acc');
            if (plBtn) plBtn.click();
            setTimeout(() => {
              const mp = document.getElementById('modal-policy');
              if (mp && mp.hidden) mp.hidden = false;
              boostModalZB169('modal-policy');
            }, 50);
          }
        };
      });
    }
    return el;
  }

  function openDrawerB169() {
    const el = ensureDrawerB169();
    const auth = getAuthUserB169();
    const uNameEl = el.querySelector('#b168-dr-uname');
    const uSubEl = el.querySelector('#b168-dr-usub');
    const adminSec = el.querySelector('#b169-dr-admin-sec');
    if (adminSec) adminSec.hidden = !auth.isAdmin;
    if (uNameEl) {
      if (auth.isAdmin) {
        uNameEl.textContent = '53데시벨 관리자';
        if (uSubEl) uSubEl.textContent = '운영 관리자 계정 · 마이페이지';
      } else if (auth.loggedIn) {
        uNameEl.textContent = auth.email || '내 계정';
        if (uSubEl) uSubEl.textContent = '내 동네·내 제보·알림 설정';
      } else {
        uNameEl.textContent = '로그인 · 마이페이지';
        if (uSubEl) uSubEl.textContent = '로그인 후 소음 제보와 공감을 이용하세요';
      }
    }
    el.hidden = false;
  }

  /* ---- 4) 마이페이지: 관리자 분리 + '내가 기록한 소음 제보' 서브화면 + 동의 내역 Firestore 동기화 ---- */
  function openMyPostsSubpageB169(uid) {
    const existing = document.getElementById(B169_MYPOSTS_ID);
    if (existing) existing.remove();

    const myPosts = getSortedPostsB169().filter((p) => {
      if (!p || !uid) return false;
      return String(p.authorAccountId || p.uid || p.authorUid || '') === String(uid);
    });

    const mergeGroups = (typeof window.findMyMergeableGroupsV114 === 'function')
      ? window.findMyMergeableGroupsV114(uid)
      : [];

    const mergeBannerHtml = mergeGroups.map((grp, gIdx) => {
      const first = grp[0] || {};
      const gLoc = first.bldgName || first.adminDong || '같은 위치';
      return (
        '<div class="mi131-form-card" style="background:linear-gradient(135deg,#EFF6FF 0%,#F8FAFC 100%); border:1.5px solid #93C5FD; gap:8px;">' +
        '  <div style="font-size:13.5px; font-weight:800; color:#1E3A8A;">🔁 같은 위치 내 기록 ' + grp.length + '건이 나뉘어 있어요</div>' +
        '  <div style="font-size:12px; color:#475569; line-height:1.45;">' + escB169(gLoc + ' · ' + (first.category || '생활소음')) + '<br>하나로 합치면 모든 내용·공감·댓글이 최초 글 아래 시간순으로 통합되어 반복성 신뢰도와 변호사 수임 가능성이 높아집니다.</div>' +
        '  <button type="button" data-v114-mypost-merge="' + gIdx + '" style="height:38px; border:none; border-radius:10px; background:linear-gradient(135deg,#1E3A8A 0%,#2563EB 100%); color:#FFFFFF; font-size:13px; font-weight:800; cursor:pointer;">내 기록 ' + grp.length + '건 하나로 합치기</button>' +
        '</div>'
      );
    }).join('');

    const listHtml = myPosts.length === 0
      ? '<div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:16px; padding:34px 16px; text-align:center; color:#94A3B8; font-size:13.5px;">아직 등록한 소음 제보가 없습니다.<br><span style="font-size:12px;">로비의 [1분 초간단 소음기록]에서 첫 제보를 남겨보세요.</span></div>'
      : myPosts.map((p) => {
          const dong = p.adminDong || p.dong || '위치 기록';
          const fStats = (typeof window.getAuthorFollowupStatsV114 === 'function')
            ? window.getAuthorFollowupStatsV114(p)
            : { totalRecords: 1, latestActivityAt: Number(p.timestamp || p.createdAt || 0), isAddedToday: false };
          const ts = Number(fStats.latestActivityAt || p.timestamp || p.createdAt || 0);
          const timeStr = (typeof relTime === 'function' && ts) ? relTime(ts) : '';
          const emp = Number(p.empathyCount || 0);
          const law = Array.isArray(p.lawyerVoteUids) ? p.lawyerVoteUids.length : Number(p.lawyerVotes || 0);
          const logTag = fStats.totalRecords >= 2
            ? ' <span style="display:inline-block; padding:1px 6px; border-radius:999px; background:#EFF6FF; color:#1D4ED8; font-size:11px; font-weight:800; margin-left:4px;">누적 ' + fStats.totalRecords + '회</span>'
            : '';
          return (
            '<button type="button" class="mi131-form-card" data-b169-mypost="' + escB169(p.id) + '" style="gap:6px; text-align:left; cursor:pointer; width:100%;">' +
            '  <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">' +
            '    <span style="font-size:12.5px; font-weight:700; color:#1D4ED8;">' + escB169(dong + ' · ' + (p.category || '생활소음')) + logTag + '</span>' +
            '    <span style="font-size:11.5px; color:#8B95A1;">' + escB169(timeStr) + '</span>' +
            '  </div>' +
            '  <div style="font-size:14.5px; font-weight:700; color:#191F28; line-height:1.45;">' + escB169(String(p.content || '소음 제보').slice(0, 70)) + '</div>' +
            '  <div style="font-size:12px; color:#64748B;">공감 ' + emp + '명 · 법적대응 찬성 ' + law + '명</div>' +
            '</button>'
          );
        }).join('');

    const page = document.createElement('div');
    page.id = B169_MYPOSTS_ID;
    page.className = 'mp132-subpage-overlay';
    page.innerHTML =
      '<div class="mp132-sub-header">' +
      '  <button type="button" class="mp132-sub-back" id="mp169-myposts-back" aria-label="뒤로">‹</button>' +
      '  <div class="mp132-sub-title">내가 기록한 소음 제보</div>' +
      '</div>' +
      '<div class="mp132-sub-scroll"><div class="mi132-form-wrap">' + mergeBannerHtml + listHtml + '</div></div>';
    document.body.appendChild(page);

    page.querySelector('#mp169-myposts-back').onclick = () => page.remove();
    page.querySelectorAll('[data-v114-mypost-merge]').forEach((mBtn) => {
      mBtn.onclick = async () => {
        const gIdx = Number(mBtn.dataset.v114MypostMerge);
        const grp = mergeGroups[gIdx];
        if (!grp || typeof window.executeSafeMergePostsV114 !== 'function') return;
        mBtn.disabled = true;
        mBtn.textContent = '안전 통합 중...';
        const ok = await window.executeSafeMergePostsV114(grp.map((x) => x.id));
        if (ok) {
          openMyPostsSubpageB169(uid);
        } else {
          mBtn.disabled = false;
          mBtn.textContent = '내 기록 ' + grp.length + '건 하나로 합치기';
        }
      };
    });
    page.querySelectorAll('[data-b169-mypost]').forEach((btn) => {
      btn.onclick = () => {
        const pid = btn.dataset.b169Mypost;
        page.remove();
        const mq = document.getElementById('modal-qa');
        if (mq) mq.hidden = true;
        if (typeof openDetailV2 === 'function') openDetailV2(pid);
      };
    });
  }

  let syncedConsentUidB169 = '';
  function syncConsentsFromFirestoreB169(uid) {
    if (!uid || syncedConsentUidB169 === uid) return;
    if (typeof firebase === 'undefined' || !firebase.firestore) return;
    syncedConsentUidB169 = uid;
    firebase.firestore().collection('lawyer_match_consents').where('uid', '==', uid).get()
      .then((snap) => {
        if (!snap || !snap.docs || !snap.docs.length) return;
        let map = {};
        try { map = JSON.parse(localStorage.getItem(B169_CONSENT_KEY) || '{}'); } catch (e) {}
        let changed = false;
        snap.docs.forEach((d) => {
          const data = d.data();
          if (!data || !data.postId) return;
          const k = data.postId + '__' + uid;
          if (!map[k]) {
            map[k] = data;
            changed = true;
          }
        });
        if (changed) {
          try { localStorage.setItem(B169_CONSENT_KEY, JSON.stringify(map)); } catch (e) {}
        }
      })
      .catch(() => {});
  }

  function patchMyPageB169() {
    const root = document.getElementById('myinfo-v131-root');
    if (!root) return;
    const auth = getAuthUserB169();
    if (!auth.loggedIn) return;

    syncConsentsFromFirestoreB169(auth.uid);

    if (auth.isAdmin) {
      const nameEl = root.querySelector('.mp132-name');
      if (nameEl && nameEl.textContent !== '53데시벨 관리자') {
        nameEl.textContent = '53데시벨 관리자';
      }
      const chipEl = root.querySelector('.mp132-role-chip');
      if (chipEl) {
        if (chipEl.textContent !== '운영 관리자') chipEl.textContent = '운영 관리자';
        chipEl.classList.add('admin');
      }
      const menuSec = root.querySelector('.mp132-menu-sec');
      if (menuSec && !menuSec.querySelector('#mp169-act-admin')) {
        const adminBtn = document.createElement('button');
        adminBtn.type = 'button';
        adminBtn.className = 'mp132-menu-item';
        adminBtn.id = 'mp169-act-admin';
        adminBtn.innerHTML =
          '<div><div class="mp132-menu-title">PC 통합 관리자 센터 열기</div>' +
          '<div class="mp132-menu-sub">변호사 승인 · 제보 관제 · 1:1 문의 답변</div></div>' +
          '<span class="mp132-chev">›</span>';
        adminBtn.onclick = () => window.open('./admin.html', '_blank');
        const firstItem = menuSec.querySelector('.mp132-menu-item');
        if (firstItem) menuSec.insertBefore(adminBtn, firstItem);
        else menuSec.appendChild(adminBtn);
      }
    } else {
      const menuSec = root.querySelector('.mp132-menu-sec');
      if (menuSec) {
        const myCnt = getSortedPostsB169().filter((p) => p && String(p.authorAccountId || p.uid || '') === String(auth.uid)).length;
        let myBtn = menuSec.querySelector('#mp169-act-myposts');
        if (!myBtn) {
          myBtn = document.createElement('button');
          myBtn.type = 'button';
          myBtn.className = 'mp132-menu-item';
          myBtn.id = 'mp169-act-myposts';
          myBtn.onclick = () => openMyPostsSubpageB169(auth.uid);
          const profBtn = menuSec.querySelector('#mp132-act-prof');
          if (profBtn && profBtn.nextSibling) menuSec.insertBefore(myBtn, profBtn.nextSibling);
          else menuSec.appendChild(myBtn);
        }
        const cntSig = String(myCnt);
        if (myBtn.dataset.cntSig !== cntSig) {
          myBtn.dataset.cntSig = cntSig;
          myBtn.innerHTML =
            '<div><div class="mp132-menu-title">내가 기록한 소음 제보</div>' +
            '<div class="mp132-menu-sub">내가 등록한 소음 기록과 이웃 반응 확인</div></div>' +
            '<div class="mp132-menu-right">' + (myCnt > 0 ? '<span>' + myCnt + '건</span>' : '') + '<span class="mp132-chev">›</span></div>';
        }
      }
    }
  }

  /* =========================================================================
     0-11B. 로비 통합 1회 렌더링 엔진 (b157 + b166 + b169 + b175 단일화)
            - 사후 DOM 덮어쓰기 완전 제거 → 로비 버튼 클릭 시 최신 소음카드 흔들림 원천 해결
     ========================================================================= */
  let lobbyActiveV110 = true;
  let lastLobbySigV110 = '';
  let lobbyGeoAskedV110 = false;

  const CAT_ICON_KEY_MAP_V110 = {
    floor: 'floor',
    pet: 'pet',
    voice: 'loud',
    bike: 'bike',
    work: 'const',
    pipe: 'life'
  };

  function findOrigNavV110() {
    return Array.from(document.querySelectorAll('nav, .bottom-nav, #bottom-nav')).find((n) => n.id !== 'hl58-bottom-nav');
  }

  function clickOrigTabV110(keywords) {
    const nav = findOrigNavV110();
    if (!nav) return;
    const btns = Array.from(nav.querySelectorAll('button, a')).filter((b) => b.id !== 'btn-nav-home-b157');
    const target = btns.find((b) => keywords.some((k) => (b.textContent || '').includes(k)));
    if (target) target.click();
  }

  function openLobbyV110() {
    lobbyActiveV110 = true;
    document.body.classList.add('hl60-lobby-open');
    lastLobbySigV110 = '';
    renderLobbyV110(true);
  }

  function closeLobbyV110() {
    lobbyActiveV110 = false;
    document.body.classList.remove('hl60-lobby-open');
    const el = document.getElementById('home-lobby-b157');
    const bnav = document.getElementById('hl58-bottom-nav');
    if (el) el.style.display = 'none';
    if (bnav) bnav.style.display = 'none';
  }

  function goTabCleanlyV110(keywords, afterFn) {
    clickOrigTabV110(keywords);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        closeLobbyV110();
        if (typeof afterFn === 'function') setTimeout(afterFn, 180);
      });
    });
  }

  function openMyPageV110() {
    let myBtn = document.querySelector(
      '#btn-account, #btn-account-header, #btn-header-account, #btn-my, #btn-my-info, #btn-user, button[id*="account"], button[id*="profile"], button[id*="user"], button[aria-label*="정보"], button[aria-label*="계정"], button[aria-label*="마이"]'
    );
    if (!myBtn) {
      const btn112 = Array.from(document.querySelectorAll('#screen-main button')).find((b) => (b.textContent || '').includes('112'));
      if (btn112 && btn112.previousElementSibling && btn112.previousElementSibling.tagName === 'BUTTON') {
        myBtn = btn112.previousElementSibling;
      }
    }
    if (myBtn) {
      myBtn.click();
      setTimeout(() => {
        document.querySelectorAll('.sheet-backdrop:not([hidden]), [id*="modal"]:not([hidden]), [id*="account"]:not([hidden])').forEach((el) => {
          if (el.id !== 'home-lobby-b157' && el.id !== 'hl58-bottom-nav') {
            el.style.setProperty('z-index', '9990', 'important');
          }
        });
      }, 30);
    }
  }

  function ensureLobbyDomsV110() {
    const origNav = findOrigNavV110();
    if (origNav && !document.getElementById('btn-nav-home-b157')) {
      const homeBtn = document.createElement('button');
      homeBtn.type = 'button';
      homeBtn.id = 'btn-nav-home-b157';
      homeBtn.style.cssText = 'display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; background:transparent; border:none; color:#6B7280; font-size:11px; font-weight:700; cursor:pointer; padding:6px 0;';
      homeBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M3 10.5L12 3l9 7.5"></path><path d="M5 10v10h14V10"></path></svg><span>홈</span>';
      homeBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); openLobbyV110(); };
      origNav.insertBefore(homeBtn, origNav.firstChild);
    }

    let overlay = document.getElementById('home-lobby-b157');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'home-lobby-b157';
      document.body.appendChild(overlay);
    }

    let bnav = document.getElementById('hl58-bottom-nav');
    if (!bnav) {
      bnav = document.createElement('div');
      bnav.id = 'hl58-bottom-nav';
      bnav.innerHTML = [
        '<button type="button" class="hl58-bnav-btn active" data-bnav="home"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5L12 3z"></path></svg><span>홈</span></button>',
        '<button type="button" class="hl58-bnav-btn" data-bnav="search"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path></svg><span>검색</span></button>',
        '<button type="button" class="hl58-bnav-btn" data-bnav="empathy"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg><span>소음공감</span></button>',
        '<button type="button" class="hl58-bnav-btn" data-bnav="recent"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg><span>최근 조회</span></button>',
        '<button type="button" class="hl58-bnav-btn" data-bnav="my"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="8" r="4"></circle><path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6"></path></svg><span>마이페이지</span></button>'
      ].join('');
      document.body.appendChild(bnav);

      bnav.querySelector('[data-bnav="home"]').onclick = () => openLobbyV110();
      bnav.querySelector('[data-bnav="search"]').onclick = () => { const inp = document.getElementById('hl58-main-search'); if (inp) inp.focus(); };
      bnav.querySelector('[data-bnav="empathy"]').onclick = () => goTabCleanlyV110(['소음공감', '공감', '커뮤니티']);
      bnav.querySelector('[data-bnav="recent"]').onclick = () => {
        openRecentViewsB157((item) => {
          if (item.type === 'pattern') openAreaNoisePatternB175(item.targetDong);
          else if (item.type === 'lawyer') goTabCleanlyV110(['변호사']);
          else goTabCleanlyV110(['지도', '소음지도']);
        });
      };
      bnav.querySelector('[data-bnav="my"]').onclick = () => openMyPageV110();
    }
    return { overlay, bnav };
  }

  function renderLobbyV110(force) {
    const mainScr = document.getElementById('screen-main');
    const isMainVisible = !!(mainScr && !mainScr.hidden && isVisibleEl(mainScr));
    const { overlay, bnav } = ensureLobbyDomsV110();

    if (!isMainVisible || !lobbyActiveV110) {
      document.body.classList.remove('hl60-lobby-open');
      overlay.style.display = 'none';
      bnav.style.display = 'none';
      return;
    }

    document.body.classList.add('hl60-lobby-open');
    if (!lobbyGeoAskedV110 && navigator.geolocation) {
      lobbyGeoAskedV110 = true;
      try { navigator.geolocation.getCurrentPosition(() => {}, () => {}, { timeout: 5000 }); } catch (e) {}
    }

    const posts = getSortedPostsV110();
    const latestPost = posts[0] || null;
    const solvedPost = posts.find((p) => p && (p.retainedBy || p.claimedBy)) || null;

    let isLoggedIn = false;
    try { isLoggedIn = !!(typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser); } catch (e) {}

    const latestReg = latestPost ? parseRegionV110(latestPost, () => renderLobbyV110(true)) : null;
    const latestRegionLabel = latestReg ? (latestReg.regionText || latestPost.adminDong || latestPost.dong || '위치 기록') : '';
    const latestEmp = latestPost ? Number(latestPost.empathyCount || 0) : 0;
    const latestCmt = latestPost && Array.isArray(latestPost.comments) ? latestPost.comments.length : 0;
    const latestFStats = (latestPost && typeof window.getAuthorFollowupStatsV114 === 'function')
      ? window.getAuthorFollowupStatsV114(latestPost)
      : { totalRecords: 1, latestActivityAt: Number(latestPost ? (latestPost.timestamp || latestPost.createdAt || 0) : 0), isAddedToday: false };

    const sig = `v114|${isLoggedIn}|${posts.length}|${latestPost ? latestPost.id : ''}|${latestEmp}|${latestCmt}|${latestFStats.totalRecords}|${latestFStats.latestActivityAt}|${latestRegionLabel}|${solvedPost ? solvedPost.id : ''}`;
    overlay.style.display = 'flex';
    bnav.style.display = 'grid';
    if (!force && sig === lastLobbySigV110) {
      updateNotifDotB169();
      return;
    }
    lastLobbySigV110 = sig;

    let latestHtml = '<div class="hl60-empty-space"><div class="hl60-empty-ico">📍</div><div><div class="hl60-empty-t">아직 등록된 최신 소음 기록이 없습니다</div><div class="hl60-empty-s">첫 기록이 등록되면 이곳에 바로 표시됩니다.</div></div></div>';
    if (latestPost) {
      const isOut = latestPost.space === 'outdoor';
      const dbInfo = getDbBadgeInfoV110(latestPost);
      const ts = Number(latestFStats.latestActivityAt || latestPost.timestamp || latestPost.createdAt || 0);
      const timeStr = (typeof relTime === 'function' && ts) ? relTime(ts) : '';
      const logBadgeHtml = latestFStats.totalRecords >= 2
        ? `<span class="b169-pill" style="background:${latestFStats.isAddedToday ? '#FEF2F2' : '#EFF6FF'}; color:${latestFStats.isAddedToday ? '#DC2626' : '#1D4ED8'};">${latestFStats.isAddedToday ? '오늘 추가 · ' : ''}누적 ${latestFStats.totalRecords}회</span>`
        : '';
      latestHtml = [
        '<div class="hl60-post-card" data-open-post="1">',
        '  <div class="hl60-card-info">',
        '    <div class="b169-live-badges">',
        `      <span class="b169-pill ${isOut ? 'out' : 'in'}">${isOut ? '실외' : '실내'}</span>`,
        `      <span class="b169-pill db">${dbInfo.db}</span>`,
        logBadgeHtml,
        `      <span class="hl60-dong-tag">${escapeHtmlV121(latestRegionLabel)}</span>`,
        (timeStr ? `      <span class="hl60-meta" style="margin-left:auto;">${escapeHtmlV121(timeStr)}</span>` : ''),
        '    </div>',
        `    <div class="hl60-post-txt" style="margin-bottom:5px;">${escapeHtmlV121(latestPost.content || latestPost.category || '생활소음 제보')}</div>`,
        `    <div class="hl60-meta">${escapeHtmlV121(latestPost.category || '생활소음')} · 공감 ${latestEmp}명</div>`,
        '  </div>',
        '</div>'
      ].join('');
    }

    const solvedHtml = solvedPost
      ? [
          '<div class="hl60-post-card" data-go-lawyer="1">',
          '  <div class="hl60-card-info">',
          `    <div class="hl60-post-top"><span class="hl60-dong-tag" style="color:#047857;">⚖️ 수임 진행 · ${escapeHtmlV121(solvedPost.adminDong || solvedPost.dong || '')}</span><span class="hl60-meta">자세히 ›</span></div>`,
          `    <div class="hl60-post-txt">${escapeHtmlV121(solvedPost.content || solvedPost.title || '소음 해결 진행 사례')}</div>`,
          '  </div>',
          '</div>'
        ].join('')
      : '<div class="hl60-empty-space"><div class="hl60-empty-ico">⚖️</div><div><div class="hl60-empty-t">진행 중인 수임 사례가 없습니다</div><div class="hl60-empty-s">임계치에 도달해 변호사가 수임한 사례가 게시됩니다.</div></div></div>';

    // 6+2 퀵메뉴 (SVG 아이콘 1회 완성 렌더)
    const sixCatBtnsHtml = CAT_LIST_B166.slice(1).map((c) => {
      const icoKey = CAT_ICON_KEY_MAP_V110[c.id] || 'life';
      const svg = ICONS_B168[icoKey] || c.icon;
      return `<button type="button" class="hl60-qbtn" data-qact="b166cat:${c.id}"><div class="hl60-qico" data-b168-icon="${icoKey}">${svg}</div><span class="hl60-qlbl">${escapeHtmlV121(c.shortLabel)}</span></button>`;
    }).join('');

    overlay.innerHTML = [
      '<div class="hl60-header">',
      '  <div class="hl60-top">',
      '    <div class="hl60-brand"><img src="./icon-192.png" alt="53데시벨" /><span class="hl60-brand-txt">53데시벨</span></div>',
      '    <div class="hl60-top-actions">',
      '      <button type="button" class="hl60-top-btn blue" id="hl60-partner-btn" data-b168-orig="partner">파트너 신청</button>',
      `      <button type="button" class="hl60-top-btn" id="hl60-auth-btn" data-b168-orig="mypage">${isLoggedIn ? '내 정보' : '로그인'}</button>`,
      '      <div id="b168-top-actions">',
      '        <button type="button" class="b168-hdr-icon-btn" id="b168-btn-notif" aria-label="알림">',
      '          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
      '          <span class="b168-notif-dot" id="b168-notif-dot"></span>',
      '        </button>',
      '        <button type="button" class="b168-hdr-icon-btn" id="b168-btn-menu" aria-label="전체메뉴">',
      '          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.0" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>',
      '        </button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '  <div class="hl60-tabs">',
      '    <button type="button" class="hl60-tab active" data-htab="home">홈</button>',
      '    <button type="button" class="hl60-tab" data-htab="map">소음지도</button>',
      '    <button type="button" class="hl60-tab" data-htab="comm">소음커뮤니티</button>',
      '    <button type="button" class="hl60-tab" data-htab="lawyer">변호사</button>',
      '    <button type="button" class="hl60-tab" data-htab="case">소음해결사례</button>',
      '  </div>',
      '</div>',
      '<div class="hl60-body">',
      '  <div class="hl60-search">',
      '    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2.4"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path></svg>',
      '    <input type="text" id="hl58-main-search" placeholder="궁금한 동네나 소음 종류를 검색해보세요" />',
      '  </div>',
      '  <div class="hl60-hero-grid">',
      '    <button type="button" class="hl60-hero-card primary" id="hl60-act-map">',
      `      <div class="hl60-hero-top"><div class="hl60-hero-t">우리동네<br>소음지도</div><div class="hl60-hero-ico" data-b169-hero="map">${HERO_ICONS_B169.map}</div></div>`,
      '      <div class="hl60-hero-sub">내 주변 소음 위치 확인</div>',
      '    </button>',
      '    <button type="button" class="hl60-hero-card" id="hl60-act-rec" style="background:linear-gradient(135deg,#FFF7ED 0%,#FFFFFF 100%); border-color:#FED7AA;">',
      `      <div class="hl60-hero-top"><div class="hl60-hero-t">1분 초간단<br>소음기록</div><div class="hl60-hero-ico" data-b169-hero="record">${HERO_ICONS_B169.record}</div></div>`,
      '      <div class="hl60-hero-sub">지금 들리는 소음 제보</div>',
      '    </button>',
      '  </div>',
      '  <div class="hl60-quick-box">',
      '    <div class="hl60-quick-grid" data-b166-grid-ready="1">',
      sixCatBtnsHtml,
      `      <button type="button" class="hl60-qbtn" data-qact="pattern"><span class="hl60-qbadge" style="background:#2563EB;">AI</span><div class="hl60-qico" data-b168-icon="pattern">${ICONS_B168.pattern}</div><span class="hl60-qlbl">소음패턴</span></button>`,
      `      <button type="button" class="hl60-qbtn" data-qact="112"><span class="hl60-qbadge" style="background:#DC2626;">긴급</span><div class="hl60-qico" data-b168-icon="siren">${ICONS_B168.siren}</div><span class="hl60-qlbl">112 문자신고</span></button>`,
      '    </div>',
      '  </div>',
      '  <button type="button" class="hl60-banner" id="hl60-preview-banner">',
      '    <div class="hl60-banner-txt">',
      '      <span class="hl60-banner-tag">변호사 전용맵 안내 ›</span>',
      '      <div class="hl60-banner-t">53dB 이상 반복 소음, 기록이 모이면<br>담당 변호사가 직접 수임합니다</div>',
      '    </div>',
      '    <img class="hl60-banner-lawyer-img" src="data:image/webp;base64,UklGRqA2AABXRUJQVlA4WAoAAAAQAAAAzAAA2wAAQUxQSBANAAAB8IZtnyFJ/v/dr4joMVYza9u2bVtve23btm3btm17d9wz656uiHjdD3a6KjMyMt9PI2ICUN9WHqdnu8qfuqksOv7MjpU/TqSSvco//hJJssYMVmwFbSePNQaLc+n/fxA79EuGvGidwWDloKoavPc+RNXqsTLGOWutdc4ZqQ4cLoxsOwYfolZHOaEaYgVtO1sZMW7elVdcZdN9Djru6ju/HxM5Ze+jVoLsqYQBMPeOJ9/w0EMPXXTo9os4QGxFOhw4dP5Vdj74vs/H848+aBVYBYuuXR/vYZsfn7cyYExFxFhrrXPOWUzZTb3Ebpd88AvJELQGLFZ6k2TwPoTgfSDJ5zcCXDXaFjHWOYspzvrvhyeQ9DF3FptNpg/KvjV6Je+YF0Yq1qeIcQ4AZvz3Az1kDPkyzvWTVVsa2HGM/HkvwGZhysYZAPMe/xHJmCcrAGC+ZGCRgbxpOJxkA4A4A/Tf7hEyxgxZYKkDL77oTiqLVc+PVgNsRgAYB2CVp8mgmRHBGo/wj8rCPcPJQ2AkJ4BYA1n7NTJkRYBTSfXeB5YYyU+3R36twP7pG8aYDzED7mcMLF09eU0/I5kBLDDiOtLnQqw8wBaTjC2eD5sdwAEbfcOgebA4ji0mqi2uBJsfiMW0F5AhBxYr02sq9LwxS4AFdvqJoXpi3OsMTFY5aRpIjiAOi7zGUDmHf9Iz4cCdxGUJcOj3BL1WS2TglxrTuh82U7CCU8lYQm8CDtszMOnoV4LNFETwn26G4noSMHhOEwt8HCZXEIPZPqIvjOVZLB4iE49cBiZXQBeW/4S+KC3P4Wz61DwPg8sXLGZ8n6EglifyLmNqgQ/DZAwOc7/FUIRyfGmCWX6jpqb8rAtZt5hxImMBZKs0gyWYvrJ7OCRnsFj6e8bOlN0JLFaJ0UMyB4sFJsXYEdmbwKKaXuALMMh8F9YmtTOWJhjeTU3N80C43MFh296gycHiNobElBNHQrKHLvyVPj2HXekTi3wHtdiFc9mqwNYVeF9qQSxupE/NYhlqYp4PwdQBxAx8gT4xwcy/UVM7HK4WYDHbt4xpAeZjxrQ0LAlTD7BY+tsQ07K4jSGpyFEDIDUBhzUYNSmHA+iT8rwFFrXpsJ96TcnKChqSCtwCrj5gcQhbKRnsG2NKyonDITUiXbiBrXQs1mFkyp5Xw6JOxQ54mD6he9QnFfXDGcXUCQz6P06fiGDwWGpS9DwKrlZgMdPXDH/QBKablFrQ+2HrBRZzjKdXkgnM8FNyfLB2YLHEODL6sQkM707vofqBxQJPjCNZGsS+z5iW52VwtQMDTLXOfkeXZ3GF+tT2rCMYASzKd9iYIS3VpWFrCCJdg1x5kAGfakwp8vMukTpK1WJn+pQ8T4dDiWKLN8VL0RWBxf306aj6+WCKMxYZNdZJFYzMMo4hGc/bYFG4BaZbadVVVyt40VmLnnk6V6wBAFsBWKzq2fKJBC4GU5jFPFdMYImTi/590pfFfvrEtTsNhakALDbvZqKBl8OiaIv1fiRj8azil3+FVAAWM+9/ZiuFyHeHGynKYrkeemWJWnwsOHhPXmKspAcD4APG8oKuCouijXmDnpmNLR4DWwHIAHspfWnKb/sJirbYjIHZ1dAzO0wF4PAnhtKC3gFbmMP16vNDz4PgqmCxNmNpnn+CK0zMmwwZCnoLbBUMFg2qJalOnAZSlGDQKMYc8Z6qzNZiWZ5nw6Fog9lb1CzdW5U5S9P428xiCrNYgcoMe14BV405SvM8GRaFO+zEkKfDqjJ3WYHvDbRSxiH0edq5KtOWpLF3CRiUcUmelKvBVkCcO1Mjy/T8MxxKNHiYIUPK1jwwFeiHPzGwzBZPgEOJIvIeY5YmTgNJz2CRd3wsI/BWOJSCoeOyFPmpVMDh4MlUlhh5V5eVUgzm89QsvS6SnMP/qJElqv4+EhalWqzLyAwH3geLxC1W6PGRZQa+DINyHf5NnyPPC+ESs5j1B0aWqnHCYsaUdXquDk3NmOGvMrDkwKfRVY7FnQx5+lNixuBRepYeuCW6yhDBK4w5ilwLNiUH3EzP8jX+ti66ysCg0VlShvlh0rEWQ2+nZ4rKnnXRZUqYrYeapZ9GpGMssPk79EwzsmczwJqCLFamMsORXzhIGuKA1e8nA1ON5HmLANYW4rATfY4CXxSDFMUBc1xDxsh0VelvWAoQK0UcmifPm2ATEAeMOPMnamDagQz3rA3ASmdXMeTpTLjSxAEjDh9FBiavgeRL2w8GrG3P4PFc7VmaOGDE4aNIr6xkUPKLI2YEYKUNmI8YcxS4OWwp4oARh48ivbKyMZATr1gNgDVTEkzdTc1R1OVLEQeMOHwU6ZWVjoHka/+dERArAAzm88yx0s8JU5g4YMQRo0mvrLwGJSdeuSIAJ7BYkzFHkWOHQgoSB4w8cjTplXmMgeRzfxoM2C78mT5Pn3VJQRYYeuQY0ivzqUHJrw4eCcjReQp8CgZFGouBu31GemVmQyDHXzwzbs6T53VwRThg03dJr8xwDOQX0z7FmKeTihCDOa4nfWSmtcUnPqXmafcCBPj7BMbIjEdmOnAz2E7EDL6LDMx71Dwpl4TpxOIatpTNfPKsHTlsw142c+X3gyAdGPeehoYW+IYIOl2FkQ3d827Yjs5R39wuguvEvMvY3A7sbP7JbOyBO3a2HWNjU64O28nRDI2NcQGYTm5mbGrKSdNCOnmiuUV+YgWdfk5taoFPwnT0RXPzvBq2owlN7hi4jtjcPf9SgDa3wE1tv47Y3JVLAeb/BeWPs260IKSD76iNbfybnLSwmPa+aWx/7OV1cO290eRiiHfDtvcwY3Oj5wFw7V3f5DT0zgnT3gkMzS3wJFi0/68GF/noQCMdbERtbnFjdKHDhVts7Bp/WgOug5Hd1KbGyF8Xgvm/gYHfzCumrdl/bnL0fLKDldnoNf42EtLO4r7ZcfJM7Q0bRW1wgW92mbbwCENz0/j7WrBoe2/6Bsfx04tpb+6WamOj56FwbRm8wNDg9NwOHC6gb3JndbRHkwvcpgOLNRkbW+CbA4y0ZTBPi9rQNP66CAzaFgz4nrGpae9i0gEMnmBoaPT8O2wHDufSN7XANQv4e2OLcfwwkQ4MlqZqQ+P/YNGhYNg4NrMYL4NFxxYPMDQx5YSBkM4cjqBvYqQuAdOZxarURhZ7Z4N0JhjWTW1gvbweFgVaPMzQuKLny9MYKcLhQPqmpeRdU8GgSIMlVRuW8tXtAIOCB3zF2KgCrwaMoGCLq+kbleeB6I/CHbZiaFSBfxJXnGDEz9QmFbk6bHEweIKhSWlrHpgSnOxG36CUE6eGlGAwv1dtTpGfWpQq8ipDcwp8DlKKw8H0zcnzFthSDBbwqg3qdLhSYORVhga1W1kOB9E3psCtyjJYIKg2JdVlYcuBkZcZGpKyZ1ZISQ7/pW9Mo4egbMH0P1GbUeS7KN/iTvXNKPBR2PJkM4Zm5HklXGnAoG8ZG9LJKTicSN+QdkvBYL5ebUSBW6UAi9vom5D6hWCSWJmxASl/nykJGDzC0HwivxsAScFipSYU+AoESVrcQ9+AHoRJw8hcvwZtOp6XwKUBh93om8/BycDiMYbG8/d0jMzUTW02kevDpgKLDXtio1HVJWCSgcNjDI2Gv0yfkjUNJ/LrfpBkBPIxY5MJfMUYJGswbBy12dwDm47FolGZW82K57lwKW3MkB0yBu99iKpZ2DclhwPoc9OaxDZj8N6HqFqdwK1hU7okN5Fj51x0vZ0PvfjWV94fr+w7Bu99iKrJRa6SkuBFxrwwcgX0OXy+Vbbc96wbnvtqomffGrz3Iaomopw8E0w6GDyamhnPPWx/55wV9N1vurlW3XS346958rMJk9m3Bu99iKrlhPiWFSRrML9nbgNvh8UUxVjrnDXo204924qb/+OE6x58f9xv7Fuj9z6EqIW0+F+4dBw2ZchN5Hf9IFPoW8RY65wzaHP4TMtu9Z8TbnjsndE/s83gvQ8hqvbV4mv9DVI6kj431LAkTAdtihhrnbMWbQ6ZfokNdj3ymnte+34S24zB/1H58RxIyeBBhux4/hOuqHZFrHXOGrQ5aLqFN/zLIZff+cr3PyqnHG6YDgYpd33JmKErUmhTxFjnnBX0PXDk/Ovsst+FF12496KAQcIGc7WY38h3jCTUpoixzjkraFcEKVusy5gf5Y/TQSrQpoixbooGaTvsTp8fKpeAqVJ1HS7PUeSrM4nUkZg3GfLjeRIMalgwaDQ1P4H3SC0ZzNzDDEe+DKkjizUYM6QcPQRSQw770meIqgvD1NJVeQrcGLaGjHmNIUeeB8DVj2DwWMY8XVlHBosE1RwFPg1TPxZb0zPHyi/7oX4dDs/WbzNBasfixkyRXAqmdkReZ8hT4JawdSMY3s2YJ8994erGYMGgmqtz6sdiEwbm6m7YunE4gD5Tga+L1M/V2VKOGgKpGYPnGbIV5oSpF4F8xpgr5XL1AFZQOCBqKQAAsIoAnQEqzQDcAD5RII1FI6GhFUr13DgFBKDcUFjp4BFLvM6vymuUfGrTT6zu8vr7zZ35f+b6xP6//q/YG/Xjpl+Yn9rP2A94z/o/tJ7sv7f6iv9D/w/rc+qR/hP+p7BH7T+nZ7HX9m/5n7lfAt+vv/i9gD/5+oB/+OJx/ov4c+73xn/GflH53/kP0f+N/Lr2Rci/Wn/a+jX8t+/H6b/E+i/fD8fP8L1Dvyv+j/5zxQfsP3eNnvQI9p/qf+q/wn5OelT/w/5D1W+v/+o+537Af5n/Rf9L9yvtO+FB+H/zP/D/xH43fYH/KP6f/qf8R/eP/D/r/pv/rv/Z/pvzL9x/6H/kP+5/kvgL/ln9U/2v+A/fT/Kf///6fev7I/3I9kD9Z/vobid9wfLP9ksgEqCfTZbLf/0gG6BeNqdR9gM51lzyOsIDJxeDXt2H1xDW3AwB3e8BuYfP9jCfowHmmRfzRz3TuuSawCVPJa3K7EPEBJIpUxh//s9X7DeS3WvVcKM5ULjQV532PiSJznJoIym8AufVCrc6KcjmAOOTS3yieVwCS/x69a7FKPzMsl29gIeLNojxRsU8PHSz+Qn8lsCzvuY20EcwT+yLVK9zvevMZECLq616LDEizDgLu+ZK5bFe3u/3YLZnrXVFmNz3UiS3jOun+7KcOjHW7J3ni1NilvllxznpLK9E99N5DvcQkrFbe0NRGuoa+96+C7BxHKb4F4GG/aYTPD80Tatg3qOqjlUq1DZ67HZIPfVt6HB8bzO/eyO0SJkmbfQgpC9fimR5tn7NQ4j3GpOHeO3CxdMc9JbdkJQ7EhT+ghn0VT071oAhPhlOg30GVbXxBHkek1AxN2xVUZTW1GW/8TeDebf64bPyBoxHRjaJEH1qRmF9oaWNWwMXPd6rRDzL2R/5LLdZIeJ9VUC2UGtsTdW8cnbYPC/WH4NP2ihe5YrO32PzvnyV3qxegEuw5kZihAS2oxuVoV2mO5WEiRLUxVfx4JllOCqD8ZM/Elp7tg/cwtggtp6hp2XzbiiQJ9vlANlFio6TV3H7lW6tTVqE42kJtEMw4OCjv6omVjgbtd/jAaFN2ZWX/sKt+YX9T6ezeWkm9e8BOb1TfuMU6KUFocBIeSXO4ErpFRBYZaj+q9N9z7tzBKfyRpA2KOb758tLGbBnnePnt2suYHBTIL1Yp+Mzu7gkyEUZMlk3tdasQuQinSJmOobvNE926UrO6Yr6ZuN4w4eAXFA5KRMn0h1cxOFW/+jOxdjv9iDxXNNt2Ny02lzTEHleKZP6BDMgXtMNlki06DHX95Q1TWwkoeZhrTFkonkv5m1Rzatd9pGRhbisvIxBab8Dky1X2LLHmloouHDqz5VTyGCYRasHBCWLuoNzfyPDokPmQoeLNLjrhMKwzt7a4ODLBuKpEHuDRtNRWmuR2xZ1u/Pml1Z9Ufv/ytwgvJiV6GpSnGMFm+s4uYkYwkMTprLH479Bk4p4+3SZHwt8TAAA/v7QHByOO/IkHP5HWzSzcU8YgT60r0TlT9WxBzDvrjv9lgKtGpRkTLL7tqohg5tYr+cBbL9nrBudJxi+CREq51LFsGrc69eeswXbM+3BFa3nRL3I3OB4K4RBbdpGaNNwcVgAcCqRQ3SOQF23+1l6LbQgNeDB1BzJaKXTAudSPa6GSAjuusiKmTQIRnN/whtKJOsC3HM7vU8aZmap4Dchm+tJ8W4OQrhg6Mj0UU+VLN+Bi7+L1MalvLZE9PHN2z3GyeglDK97QntpDnedjONtBIOuyD4SUrvPrf+bL7kC7ljuX27b7u7ov92mOHlostV2Zm/BWH7iRbxAJ+QgaTi7epjl47G37kd/A29zAfzP90gfdcLHwF+NVXgMBVGdey+cZqCQLX0zdvLOAbl0+M8Hlv/xO8ENEWEyle6wKDPC/nWuhFmvJEn8Laijx7y4u9zPCYwiZA1vAQoStrczjAbRjlI1uOG0NMyIwqr8o1InwICdQzlELY211Fm4c6CkHEA5f8ABV+33xv5ZTbWwnQ0P1olhnUQGj+BPY6K8xN4Gx6Dif4nmtNtkz3/WCWi+GXnrOpxHJS2cbYDDGhJbeOETEnvZIwnS6qJGmTF0FAD2W1oYUsqVhrG2cojbpzy+V4PZKzepxFRF/7vjLx9VN5TSzgIvMUHL3GPq2FvxQF0nLe5T4pek9d/rBVVppv9EPV6w82w2ZjpAyoBjGDezXvTRK6BNDz2QE8/JCLiWrp2aleVT7eTzigciTIsUcaUT2YcDJFsvsGkBd0WZK2Rhymqd7DUaV5gs9iqvbwYtHRIKSzPgV2JjTCfHWvaf4y9SK8oQ/YMl/tqregTxWqOxvbtsIUeeT378qIOSX+fJlx4dL+0yUF9O4bO/8/93cu0yV18aDAnSlU03AAARBImvUO9ysJ3nTmCDF1SL1XJOSpqLRgyWhHnvXAUjNsWYYx7pr2VSHW8ai3+JrAqAljqKWcoe5o26CXRcuEjTo6f0gWc24ahvfIYeqbZQr+xMMBozkirhI8Aq9Gng33/W5CHRM9yHkOGHwV6KyyWu7yF6zJrSXpWCaW3NpONajheznXLAXfMfDhbL/zRJLMGzvci7mBFxKJzvE3bbpo5Oz7OgrWl0gUn+nv6DmYKyEJR8yHGTCIsCeesI8nWPQRXEmLbqUGNMS6EGXg0yIwfFkVpzDXEVsUhB1yUS2kBL17A0JWQyACdPBmnfhRgzneR8q/f82xRLZh/DtC+xAWvjMCv30csRw7zWG9BXOkrRJwEcyuWOOIwvuPWoh8KgsckUOwVU002Gwu7R0F/XNz52kx+zq+md9Cu7UT6WQeQrfUql2Fqa/8Pn/q4SuXsBgEJHtvhOeJhu49+edoPw36SUfZ4aFLqAC8XbiNBgu7QKb4B636RxaMrOhAF7r/694x9ozFL57tCFwcZiU+w4o9ORsCnYi6NJkJfvJjazmp2/F2q0U9KHW1IFjp0zPiO/zbF7kOFV859anBvWSK+7585mGvP+3zPmDyz5azdZprLVJoIT00+20/5T766GA9AS4bavlbLDT8+Fs6WaWPRZaPwAK4m41efkApuXppT/Tgk5b357OWpQb2X65U+5ytXxucvdDG4pJmuBLGbvDFektAq8En+R/qDbOSBT8t8tp+Sq7Lt7GRtqNDhRSTSzkQYnFxnQcLmZG/Aydw38Kg29Y3Dr6uNmAqdQhW7KS0xgreFm89hQ1freqeFomKNve+Q4VutyEaAyfsvnQetJfdgVjOLvb28VivQygptugxHErWknkiA5yIZ4NNq7nE4NcHKBTUIVdxDvIkNOGAHH2cW3hxjF4DT7DVsZY6BXJO/xxqDUSUou8LoUrgl45DWqAQ0JxQsvvQh3b0PxYtyTKHrEHL6O6aMAoiQ6385r1ad39rqHBSadoNlUPUS5ZeFzlF4WHjS8e20T3ekKwakjzJkMZpP2ayb55t3Kh+w6gAKDV4ESTsc3T+a8mgn4xm+2tCiI298HeSCDfc+6fd9m8ohRedydsA1Wv+EPQ25HHllNY0omaPhseFSqDvfPTgJAox3OqfeqRIjR9KlS4rD6VemCM2UQEjgnUUJsh19MlYdhcMOZ+04xyWIQ9L0ba0t3j6YrFGr+usN8VctzRYiLjI9rDv3NEal/uVsCP3iENvl9ufu2oNQ4RBZoj8Yz8wknlgxnOc+ONn7VBt0toRNTmljl96A7zuNDhuXe6mwvEXF2XtXWtu404pNyaXXyCX05414Vr1TDV/P0Ybespx0WK2v9I6wbwMrAXALps6NfHY6zCx/sgqLvgEAlW0+DJZhRZ9AcGpMOlGNUWRwd1siKrTf//odG9ndp0eWdOCaDmUwyQdLMzs7G2yre6iLX6bYMf9tILnS9kfPiX6vlaO0Xq9CqGXBl5FnRFR5/1C1zXY0aqL1Lubeyy4cYAwEW/ZctC3RRf8ZTPGnS3H2NoyAkusz+hZ5xDg+nx0l1Zj4HJ1vUgAEP6HxKQerI7yH0pyU4zE2bgoWZBdnPMMNkWiXW3PS3kg77W6ZnSLpzUyqGCOB4xAolD3JrEQoqDuJjI7bIJa0y9SoItMnMy31NTa/k+XaJsSoZBfq0GyZEn/NHVCfwDUqoKgsC8MsoLIi51hPMU9rtKZa2ZpyEZh17Lyx4NNZly3ka6OnN4q9bCeZdzrOvcw9NzTQpJsbFMyXFTm2sZtmqhfqXxfyGoREyakt41pDnDi4G068upxo0G+Q4Jl6gSBuMgu1Rsnn4CSNBR4O1Y29pDH2fpE5Gv1uWO90AZ7fzFj0FDJKPxIu7fofD5kUflBcSQ58Uw4xVs/rPlWT4uvvnGd77rDfPIYozQtYATxJY7aQzkMFsUk9JARtuKe5CisDaIviJGZ/EgtbK2//ztjkjueOHA+JEfH+fyJ+KyDq2ghxgVLqYFVI4FnvBG7mauWmK5DnXQ5q2P0PeC05bBWaKGu6H3ZwnFm/d6B13aytgjzDa2480YBfAt2RrJnmJtGlh6MVZjqNBnsAoHPqPoifpEeqYdDNaEaSREiC3zmUHCeaajU5A7v8SY5Lj+W0G/k481n+d8cr5MF8pLEPbisiCuw1pUzo/eRCwKL8wyJgu4y3/TjS/gef2oUk0/C7INRvhgqYzVxMP0nIqf2+jco4/n612tS5Cwxewx0nMHp5gO23nIm38jqybl2PvnULyxYF0cJ5ga/t6r8a3yKklWZnWz+BA/KJbufcKO6RJVnvtNFYk6Zi2+e0tbDk50P8jBFN2v4nxXEMn7P/vSBpn1QW/fU5GndlJwjQZcOCNZ33CkgcLe2/orRs8fAkbq0EvSuBHFIdr0jrykPc/CDy/lvzpi4zImAM0aOBHbY86PYCsKjbPy7kFcNHWcoMftwosA0SCwkYwhHaxGerfPHFEIsuy2hUj3sIK375RuCoYBlNAPcgDXhPbmFoEI+rDD1aFGzYZcrKplTzX4XaC4vW5HSUC9PQEKqlwH6ZHx//n0W96YJ6lm/U32o9Y7wWuFcJ0wkY2ZIiE1RK2cL5J1SrzN5AN+cAPbQRkd/6+Z+ouj8c0d48mrUk5ibs43H87yPxTyoZBLGYz+ZMLqx2u/VYx0eEljMh0JI3JKo5FVfc82YNy+vvdvRgEPiXOlFj07RfMK7O1xdJe9JeuXyTl+PUvxTzEWSIUzsrwlImQNluD+9FmVgtk0Oz9U7C0e4P/jcquHVWhjPzyiXQH7r3JjIztPtUIjZB+rpuuzA2ckisJbaIFF/vm++x8LmmuEpLzDFo2HjMqt0bSrnzyqNaaq1BWMW9qVNzdHSbUmUV6wZcO/ohZgDfnKkEjVVm8w0iIeReC3zBGVJDqQBa+y8++OXwgsV1lqC6L/f4rFIl7izD5HE6ILO+l3VqoOgnm7hyEsTOccjO2pSlBBdfwA0r38sjGqYUubhEmdk80Mt2HcEyGltel403MUnEv//Ri6dV1rOaRhMbDunBAsD/8WAdo9pG8Ay1R6ITJ8rySq2vKOz/AnZmMRwTBuUw8m+RW8YVVgSJTm4T82jFhswoc+lXyliIIMrY0Vsw8Me+2IOP9W208Z9ecRnlOA9eP2n3g20GFy/xpbDxh1IS3pbQMTSTmOt0wikKfGDvt9M6n6daHvHJ/M1PzFQGtaYSJtUN/PPpgdOrBQ/gQvv46Snsdb18s/4ZhVS5qFFeWPB1xr6Va7vrimu5TifBnG1cTTtLLiupJ3uISwATdZjMcoqKG+QeQw9uW5se5Gk/SokEE/Vnwv9T0bqeXlJ5VUGtBNNWEknxIwtMeZOZpWcNP0Nio6DLuC+pKWFqCiILJ66WAiaCRXYK/gFOk7sDmLo7rCM9rRTHWwSsGVsVi66hVlFkFNGLriUZyxXbtk655obewmrgB0Y2wbqkrqD9Vp5JWNFs8XppvKrOPKC5Fj74O98/MBzCUK7dE5xxMQBo20ZiodEtPf8cUpIVMXXwqXH/JhFoa+S+6VfXvXagz0FuEm0v/UlQ8UvehNuMGATNVmURN8f9A+hD1FBB8pfoanIDNzWmbc8XCLYXbqeGwsNVfgd96RnhZMXalnOu2ZHIy88CE6eYQ4t1IkRU4jUz1J1/BfwZ9ZFJM+9Aa7rmZ08qbsqx2qyoGzq8Ar9J/7Gb1M0PVNDhIcaU0TXgR5Gyj+yd8SaC2k2hZZWhDnHv6C9EFxR55Zbns+NQOYDr3ors3v73yQSi9yPYGNY8bQIti5GmVZJbOIG8x5ceJCe11q07m8/ouhLrxebMDxDmtdOfFRGjpBhCwShbL+I3VdRaRm6OLWq8tk0qlKom/XnhKhBorEnTcQizaZQTn5+vTCrxKdr2kvYV5fVODL9yybJz0w6mClGAlIsrMtCrmoQbWjYVN2tvHOe0PegK9ech0WdYWjV0rr6wutDKSeEddhIsWAPlRzbHZOemairCJUceC3DwaiEgsYOOX5sOlD9267CHGQsEXpYj6ivz0l9iWvwQqM4QFeeBq53m3p7kDnmCZAk5IYWjHisCfRqKOcthSVT+Jknj3U29940vcE4790VEsSggzA1U5vJEWx8ybrfMrOSOKSnxy1RfDjgSDTZYpgDog20JaBQLJvwMYgz7PvXVPkdcd0sTPcVCsC96kw9lKO2KKwV7E+uR+mgBM2IdWSOF2gUMQrUVX7g4X6qJShAcxjYV03Th8FNeLe7uUZdvS67ejsZn+LuOVI4EfUKoi4VFKcmLA+TRwxW47VGT8QwH8QpzosVg56pwFXikKpwvTI62wsLIlg2NLvsYLCO/bqNLwqg9qS5IoEBAYrf/jogyGPD50CSVQMbTYGxDOZ8mnJSr/CKkYClYxXHIN1NLGaVRa3qq6liVylTJmlQBHFDeHR1VjDnyn+etPYZQY1bW5KwReZ5ukMwtlYPjJ6L/1xB2N93oAvgKVh38tzAcnNgY7+T894482CPnI6IW0ftRD18EDsdLgOBrv/4k0hKuyjnuDST3zGj80bC0Xy1RiOdBdn/SxPZAVEkmjpd4lTsL5JAeFZ27i0sveg8vBR+3bFOERR1QpbhTArLKPtNEcbS79n+o0Mgnxcx5kG3fa11rkJTA+KAZhockhZJoOkOlcsu2FLK++z7S02V8zVh8LzvQEFRbnPZoVlo7BXA/96aMF2SCxGA+sIfZ7tEM7dCo/A1M38H7qhh+ntEOSVpd9ZYPb7tm4lIFWmPGhpSbBBIJfLPz6fnhpuM+PZLSMoC4q0U9QVDP9AQUBNIYXVmdG93ZiXJfAWbqE4iFz8Uvsekthea4EIuUUoJ2xSj1G17cjKIm/gEkiybSq+3TFPhVFSZ334pWdDClMd5NPDxqVP9jaos4D72OQqOuzbXfU8c6HVr7KdK06wVjQvs5DCPI9UkjLuxmE8Yn0if9JNtnZDZ9QCwQgqt0F79f2cOtZ7bz8E3ISMFPbH1kQLUgRc/0gYxQVqKqrrZmxrNZbsv5ipFs2XqK64rx1EPjFCogZZV4Qae4CZleVbThvfz+QXtt4AIdOU1aPHxG95hdmnscVGkvs11O7cv6Bmv69hCOdz48GvbTTufEaR0O6Wd3Ab+m5ANIvjaHgVbC5TZXaniNt9+wqkBg/Qg7EPND2yno6qIE1LTjuAIVn4KTKb+WoQfzoMguqeAmDdb1WR7Y/1mgGlpD4cw4IgrWTqmUqVp5wQRzXoaHXK3GftAFKw9XKyUaULPT5LAHled5LlSq1btdrX2IHJzDIUNJ+zA9rABNSkPFvPMGyQlX9ajg5Ile+e1J/SKTkPHMlcVu9r2wtoieeNpQPsvW6RsUcHQfEM6D0e9UlYldr3U25mqcTNG4RW5ijAw99gmqZ81T0KDYzKUOddbOntJRODo8qwHw0nWHXJudrs5FB60RFE5MooYWdo1kVKQYZGcb/wVaSRX6fN1lRcY428IHi1DM6Thq8F59xh/QUzOciBfOxiNEbDgSBQlYBuvwKByDGdRhxzQPDbZGQelFd5IIR6zazgh/obFpCpBG6d4ELuHZCaYDo6nBvCXuANIjC2LlRCAKs4xVb5/6byIQPsBku3xG6MOAnYhVrNGJPePoPACVRbFwY4UuxkLBXMhYcpFEJ9sBCrH9pSFY+I+vK/FSRWT70tFZCDGqETZYjtOU3vQg1aFzm5UD2qFcHcXg+rwPo9rZGcEqgWtTjgB/KqrccxlxW5Y/diYkTxdAhLy9FrcRaJ948sz+WuKzsUYBF/OqYea/sVrU4S9nnBcTIYN8MetjZoLIt2MwILgm0wIpNq4kJLDSJBvZS2CBgHlbKA2LfEgHvafQnvc12F7cZgpFX/REDFXgjukmPijZ2YA9yIjVrvMIoaH3wt2kLx/I/7Pj3nAMytzqz3zsOnO076nuVwkQvf8+9qT4628qJSkDdbtkVE/uXBFMeJjJ6pOQFGzI4nzag4WlVTZZgQUoalAs39wEm6GfyGkrp74+DgD2Ty3s5lwVhWwQaTRtHeBOjqBGROs922BWYQhT/+W0MhUSELY9YpE4wXMix79QzN2HyFNRe5d+/5KDQK/jdiwLcDO5Vr6+SM68NyRTECrkEHjWEfTvviU7B4w4pCUS4eZsX09O/wzQLhWcrPUeGw4s5fGEZjgwjeJdJTsOp8Lv/7nbyLqrcSB9gjN4hfYB7t2s0P4P2vsJvD3nyV7n6sLwp5ht1oNSP05Ri4gbyp0ZrKI77vTD44MUdmLD8glBLhcl4C9Jv03ur0o6DrxVrE0oSzYknzzeOJt14PGs2weSNaJo41Mkhj9bbFqQchlUClKe4z0/67LnaAhvtq0VCjNP176UxdhqzqNm873KIKR5t0+SMKhDAm7b8yTc4UBZoyV4rvdEse7kA/MR96M5ziw2WuZUtbM1cBekh5UYTVYoxmBDpr/jrvdlql5dcuOT5G6AJYO2Q4DQ5HWkvi1tBjGStNEzUD1+CzNH+12vAFhSU34QXo8kSFnlJFBOWz9Xrt7XEzUnE1VPFY3o125sm2VoXzlk2fADhFDKYL6YNduuFLz0LRb6baAM1T3KQjobtAuVdEDdKF6npE+mG+80GiuPLn27bXtCaP3N/KjfB6l49oSP0DOIxyNnEqkxWRaCxvwJAkoi1xwqixf4EVtUX+NsyPZeNAYaDuG+JCNei1wlBY2B/FxiLatIuMc6LXcpHndOXX6RRGxnyhip2RNHTdMz5lXhmIuDTcjqYbCDejQ4uOoNYuLs+c4tq0cjDxJqE8E+o9uquE/VfdYUSQBBURC17G7gbM5Id2qQ7s1Y0lsF0furhmlN2leEQQGpqDW0vMR2xdqXhkhbF/dADFLImQdQa/9pMCqNa1qexqyjEru4DZf7dEqnyWDz0RRN/We7qM9nSfQc1zFbgMHqlEMc9MNm3xceEPyHEOdEj7IHlhH7rytbM4JXFyjkNg+s5vYxs30T3GzA8MygbkDYbE7HcMLLzk/TdZkRRcPsCop5qjkPZVEHs4N1nmUJL6o6R295rj4T15ak2OzPBZe/hM9TFR+UOkIh+QSm17iT8R9Gr8+FMfK4Te963xQFYdpbYQOjwSBLp5jxFnRercky9ygvXiNwmgc5xX6revRlCyy3+P2gROYW5tAR5SVnSl28OMz5D78DyB7d1VMaQd7o3vwuSAJd+iir1HetrzNJBakM9YZymDFsalNekV1lBMzQDpJDJEKKOzi58uzfoi1eFyYamqtasuzMSjEGqLussfEQiudJLjoqgtAhYLb+zbzivBqwdm24jUVDT/rJ9ACNPiCWwP6FKgk3XqAofJZUUPVCVHhCZOevuLVI6LjM9us0V3jf2EjeM4Z3wbZvXDxi9TOgpg+/vFAA+B2X6OuLJO1EY3b9kFzxz/wR43gyEQ+XMmasgttFh/HYDpcx4TOFUljrygiGu3FATqsvyIeGj3JoJGT3fd0wOFeYIs/yVoy+gD3LC6t11N7Bpst+meNAXbhaEtT9f2wqIyDi19P8KVp+vecHD4QGY1qG6fEUvk+sONxLaL6TLa/d2L8yMVXSKyClcubbC1jWvfxsmPXcB68L3vS39PEoA5Hi5Dv4sKh002Yb1RJ+eV5QNtbE/Of5WndYRNdg76uYA73IUoyFi2t+CHNhHpMMZQxVHHqnmashaGbipkBlDKk+cJJX2lwJhNWZfq++CCr9NNnvQ3fuDdj0ciyH0qx79nkSiPAn5ZHPebjc6oM0vrxVfBD82Zf05RgLw29p0D1HlfLw8c3HfnSFMYhHDMnrdaVQsoF7jLpjceVJZVLCmKK2o92qcQdfekWb+JOLDgrsDpltZxEgfzZo4QO45h0kikLNcUY4TWUA/YWTLE7F5jvp3VRT/eQWsN5UQGPgNY2GeazXA7jjlk/es6WY/dlzZCZhU/3OJfcz09ih6OS4AqJ+FaDkgUz6alR045TKFnYDLJ+zINp34Mk2io4xfAQ0jgp0fQ62YsC0Y/n9yBqjjIy5G2JjqWk4IQY3SsvmQle/i43y+qbP3K1Ye16HLCG7uwMBDdHaMbL9T+7Rz0IdK4Nucw7TDD5FDHnoT60K1KIrkuKdTU12nStcep0jFGAjw9PYoUnf7W84TsSjBja8QkZ33zMjyqjIEl67sXDuTpR9N3KSC0wd1yOGDWQzy/vA4/YBaLFwerE26FvSKvc8YI8DVY/N7O6J8HhLyWBdwRW3clL2IOdWoNc2eloIo0rXf/oiroTLSgjYN412hrCmPyk1hBGcT0D12aADuJEE7IQ6xw9RhMyoUpjqA+WftmYwXJZsD1bLnckk80PH7ju6poN39QugbuhAjpb6TPQEvqEV2KZZhIBjG91xe3i3ksa0RnnVuxc7rF/y2PlaUUV669HNxHFPf9cx1pNk3VGZKN8XRAHVOWvfDQq45/RgawyiFuAFjlAYJXuGVcIcMLH7NKGn7GdsLYJTXOvoYRlxmrRPywJfRtBPX6kQvof2xeVRFbwqSFmNPJ/9sl1D6oQsSLv/s+T8wn/b1VqhJaimdwdggR1nW9VnWhIFUHzFnzhbJbx5PlxbEf3ZstUmHF/L15+fSOpITx5AU6JFtMpoZPHnj0Xc2n7Tzr37dSavurKVKRNjMOjaOOftqdJUrZ+BRNLuoWAiC1Muz8nn/L9kLY918EQfC9Zz3TN7UV430E4Bzl7ixR7qbGOtTJKdyHgjIa7mjmMvJizNki+tt6wLI4CWqbIQ9KaoKDn/GyAQQ6n3l6A1wXPH9KP6m2fIdtFdhVL35JPLP2o76HtvTZv53jAUbHxsskyHi6VW3QljJlQ2+Tp3sV8fifuRrXzyEA4qYLicSGOanrW1pd1g+mR3gmjixfzYUU03v+HufUuR+6aSCxYaBSAxe80Om6zJDz8QLV4SWCa4SPSIFMH1psyT2qpsuylj7Jd2/1rIud+aQJuLb/qRggR8nA9bdijVkAb9RupfVjn4J8ZngQCAcgqxrd1iWp4bGw14FiTfAuv/JOxsCnoX3VNJV7vciWeYkT4mbcWUAygBoiq+gCsLXx2xjHh3R9u8sWOf4zfwx6QHcIaV07p3ZmEgPblmf8pbYNaYBK5ltZuAT/ebPDwGSVSxyfKBewjK2176Gu8QMyx63N5bKHubJh/EtAU/hvWNdVcTMvZxjE35Az3kb43Ywl1kzt9HEhIBX8/eeYDh0JF+qvaY3cInpMi8BTrVQHVBAG2tilogOz0InHbIN8D9BBQlhZFpqk0Lnm3AOvlZMxnGNFGLcC9ILky/Z9ZSCAZEa5/MPC3hY/Jc9AqKlrgi9Fh8IJ9bgMN8v2P3wdqPMyBOQvx2sdXsLNlrxOW58XWX9RNNaEVMyyxdnxK3vaueMtwqI2CMhWnVIYhg6ijYIAx6EuZiDuGrG709BLjEK8ndIPsCJZ1gB3NeWlw7IIQbluF5mxQ4fMfethKQa1AeO08EuGDV2uV0xaffvyMWSHjua9s31nLxMnV8l/Fstibdj7Mqy0JgXU1vnXiYoeRJflOpqnPUvz6jsrpPyGNawIRQ1pD4JVJ3IADWdALTCjaq52iTtyaaJZL0aoDvfDJODHfMhEXs5YsFuwNP35pOKcN3q5ueGBgPdgsfK4vgv2HLmQLUAyx3WpiwV2RpswSgx3xW/UAVHDzRsc5T/IPFXDfnPm8563QW4sdeM+Vq64+pr9dQ3Al0yX3+c/nawwuTFGe8YLXNB73iv80IjYz5s0/afLwpHMvmUwuL8HhM14OA1qcre9zFRxD65ICXQfeYlbFYvv39aEWb04Dz+FGmQGLvIJ9lhfYuO9+IFs8rGRSIw2e4tauLwqjssf+4YCm2egyPctmZ/HnULvcyeegkFYEIyieTYL0nwhpkpq9x1bi4PO8Mr3HXEyypC7cZUOg0dox3N6SO6D/OAMkLuqGFj3ffUeLdtBF/A+ZUSATLDszrST7/FwtT+tl04NYmY7VhKkSzPq+LI9AitxlIdifMbPBUrKq3rNFskVW6UOTysW+SFSi3BwwNxM+6ASL3zwSVSfDjlvGCGuj+Qt9m07PgBKOU/PeH0lYdAhAPs5SviUqIClTelq8w1TktJX9WzZ6ibt/OwKmEo5kejGyZI5GCIb6AdAr1fUdc8po5na42EENwPJxji+vahEkq+dSLtT5CxgXeTS69lofIGBOOfcLM8bVC7j/X6qnte4J7JWBBX4Z8P4iHT3zWQcN3B7zRU7DBPzBZ7dOtIokNGBFQgTdgsA8yiT+zVw488PcyifPraac0GZzvkNUdnyc026f6eY4yMBwU+FtjuAy53eHFc24JiEoLJVMKRbD5vzy1pqLdPtkP7m8dOrBTZuxn1qGIkAIH5xWNz3gDz1I1QMfxfQyzik6XSbJCMohQ6vx1O/POZ/+20cByBMVdXfNGDAZc+oTcLNEvonmqqYFLdUVOrlbuKd83o1+QhoigkyVUocWIwRAGIQG/NwUYQtomkI3YYF7m8yLnj9Gw/t6+ryk8bs+NNWSZJ+H3aP1PWWN8E4KTrHI4W3wCBPiPgFHNcf6qc2KOuA4PS9kxNTtom3YQKELucdYstxiZ4ZblXHdaSJgDUH1Vr26ZF4bzIQA6iDNBn4Oczs0VZd7pBZRa+4Zi4wn7pMASs15NmSbiSFl4/PtU6UIyKYT6Pk0tFVUC5+6/w0wERzGVcUrLyHOSr2Ui3P3lC5CYgKpk5/CIgU5yNz133FrDz1IcdU4VBC+l7oTvOw6oB78fgVl6AAi73QDoY3Cgdph+79C1scUSP8ZNWemvu/u/9Kj3CdZJgyeqayoJBvuThRuYvjpu9gBfTuALATQoHd8RdZtzJ75dvNjkEtj/SglT7MkBzDvkTtIvWBpRo4+YPwCk5F9raFWqnrITCHsVcMiqY7au/2MB0wvVORnTF8NEe25g7cQebc9iVoIJd76GI/CJqzx/KhqYpQv8l5e7YZw6x900AaY3pFXGnZVOHeefBCxwOsnkAZuXcmJcetdtCnCScZukikBkSfzvV6STlZg4/cmtS1sDj1gf8qH1pP79GiULDUvpnLrIbZkb9FEa+1OoVMfw01XWcE7vUXPgn9gJCJCjFXJe1TmX26lfwq04+wPl479TcUNReFVDBucs3F6DB+Tu6BJaUU8dFdh9xfdfas9H9Vnwd6w518SJKC4bixDSaGXSCtQe6E4iaPfvbC3h6Cv2cfgztjD1vLnL9QgH5Nv6N/8GcP2udX5sejRa9OAXjXvnbp82dJhGzRtZUoLhAat1IxlePPoTIQM0FqV7geb7AjqhtRNZBA+yksUEhI9IGw8IAayLEDmv3+PEm7fgHdqQz6Eg4SajznG6RBaQufNFI0nThoVpCRvieNksMnAb0ieu+ZMiym6Pdq7gVc5aPKkEuBV6qpgb2gzHIjopG2rh3fSU2zJYeVLz3PXBTozf9D85UbxGVtdFL8GNtJcCLcxf29raQFYcP3TIEBswBkxY8AkuKuFaDbWVkre4P9sro8KV6A92I26v08gR0H/08ETzrha2fLI4puVhOk+mL+vjj8O1mvROU8cpRzcIDhqAn27T0amnrz06KYu2TUIXWrzcwJTQJAtW+s5ph+DzPFpbWAM4CwU6uxVSSac/lcWUiRnBON1pwilNu34C7cYL/NWvfJM4/Ipss8Kp9lNmbeEQP3UVCdHCMQu234MTpbyDsiaqOPP52RvFslNL00hYK9FP1ijILOABDI2UCK51podjcIcfetWfmoWEyVDHHmAAAAAAA" alt="53데시벨 담당 변호사" />',
      '  </button>',
      '  <div>',
      '    <div class="hl60-sec-head"><div class="hl60-sec-title-wrap"><span class="hl60-sec-title">실시간 최신 소음기록</span><span class="hl60-live-badge"><span class="hl60-live-dot"></span>LIVE</span></div><button type="button" class="hl60-more" id="hl60-more-latest">전체보기 ›</button></div>',
      latestHtml,
      '  </div>',
      '  <div>',
      '    <div class="hl60-sec-head"><div class="hl60-sec-title-wrap"><span class="hl60-sec-title">소음해결(변호사 수임) 사례</span><span class="hl60-solve-badge">인증</span></div><button type="button" class="hl60-more" id="hl60-more-solved">전체보기 ›</button></div>',
      solvedHtml,
      '  </div>',
      '</div>'
    ].join('');

    // 이벤트 연결 (1회 바인딩)
    overlay.querySelector('#b168-btn-notif').onclick = (e) => { e.preventDefault(); e.stopPropagation(); openNotifSheetB169(); };
    overlay.querySelector('#b168-btn-menu').onclick = (e) => { e.preventDefault(); e.stopPropagation(); openDrawerB169(); };
    overlay.querySelector('#hl60-partner-btn').onclick = () => goTabCleanlyV110(['변호사']);
    overlay.querySelector('#hl60-auth-btn').onclick = () => openMyPageV110();
    overlay.querySelector('#hl60-act-map').onclick = () => goTabCleanlyV110(['지도', '소음지도']);
    overlay.querySelector('#hl60-act-rec').onclick = () => {
      goTabCleanlyV110(['지도', '소음지도'], () => {
        const writeBtn = document.querySelector('#btn-write, #btn-add-post, button[id*="write"], button[id*="report"]');
        if (writeBtn) writeBtn.click();
      });
    };
    overlay.querySelector('#hl60-preview-banner').onclick = () => {
      if (typeof openLawyerMapPreviewModalV125 === 'function') openLawyerMapPreviewModalV125();
      else goTabCleanlyV110(['변호사']);
    };
    overlay.querySelector('#hl60-more-latest').onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      openCategoryFeedB166('all');
    };
    overlay.querySelector('#hl60-more-solved').onclick = () => goTabCleanlyV110(['변호사']);

    const searchInp = overlay.querySelector('#hl58-main-search');
    if (searchInp) {
      searchInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const val = (searchInp.value || '').trim();
          if (val) {
            e.preventDefault();
            openAreaNoisePatternB175(val);
          }
        }
      });
    }

    overlay.querySelectorAll('[data-htab]').forEach((btn) => {
      btn.onclick = () => {
        const t = btn.dataset.htab;
        if (t === 'home') return;
        if (t === 'map') goTabCleanlyV110(['지도', '소음지도']);
        else if (t === 'comm') goTabCleanlyV110(['소음공감', '공감', '커뮤니티']);
        else goTabCleanlyV110(['변호사']);
      };
    });

    overlay.querySelectorAll('[data-qact]').forEach((btn) => {
      btn.onclick = () => {
        const act = btn.dataset.qact || '';
        if (act === 'pattern') {
          openAreaNoisePatternB175();
        } else if (act === '112') {
          const orig112Btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('112') && !b.closest('#home-lobby-b157'));
          const m112 = document.getElementById('modal-112');
          if (orig112Btn) orig112Btn.click();
          if (m112) {
            m112.hidden = false;
            m112.style.setProperty('z-index', '9999', 'important');
          }
        } else if (act.startsWith('b166cat:')) {
          openCategoryFeedB166(act.slice(8));
        }
      };
    });

    const openPostCard = overlay.querySelector('[data-open-post]');
    if (openPostCard && latestPost) {
      openPostCard.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        document.body.classList.add('b175-detail-open');
        if (typeof openDetailV2 === 'function') openDetailV2(latestPost.id);
      };
    }
    const goLawyerCard = overlay.querySelector('[data-go-lawyer]');
    if (goLawyerCard) goLawyerCard.onclick = () => goTabCleanlyV110(['변호사']);

    updateNotifDotB169();
  }


  /* =========================================================================
     0-13. 지도 핀 동네설정 + 유령 동의 차단 + 스플래시 다시 보기 (b173)
     ========================================================================= */
  const B173_ADMIN_EMAILS = ['53decibel.official@gmail.com'];
  const B173_STYLE_ID = 'b173-home-dong-styles';
  const B173_MODAL_ID = 'modal-b173-home-dong';
  const B173_CONSENTS_PAGE_ID = 'mp172-subpage-consents';
  const B173_DONE_PREFIX = '53db_home_dong_done_v5_';
  const B173_PROFILE_KEY = '53db_myinfo_profile_v1';
  const B173_MANUAL_LOC_KEY = '53db_manual_loc_v1';
  const B173_LAST_GPS_KEY = '53db_v2_last_gps';
  const B173_CONSENT_KEY = '53db_lawyer_consents_v1';
  const B173_PLACEHOLDERS = ['내 동네', '현위치', '미설정', '우리동네'];
  const B173_IS_DESKTOP = !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  let checkedUidB173 = '';
  let checkingB173 = false;
  let shownUidB173 = '';
  let prewarmedGpsB173 = false;
  const userDongStateB173 = {};

  const PIN_CENTER_SVG_B173 =
    '<svg width="36" height="44" viewBox="0 0 48 58" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><linearGradient id="b173g_cp" x1="12" y1="4" x2="36" y2="44" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#1D4ED8"/></linearGradient></defs>' +
    '<ellipse cx="24" cy="53" rx="10" ry="3.2" fill="rgba(29,78,216,0.22)"/>' +
    '<path d="M24 4C14.6 4 7 11.4 7 20.6C7 31.8 20.8 44.5 23.1 46.5C23.62 46.95 24.38 46.95 24.9 46.5C27.2 44.5 41 31.8 41 20.6C41 11.4 33.4 4 24 4Z" fill="url(#b173g_cp)" stroke="#FFFFFF" stroke-width="2.5"/>' +
    '<circle cx="24" cy="20.5" r="6.5" fill="#FFFFFF"/>' +
    '</svg>';

  const GPS_SVG_B173 =
    '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>' +
    '<circle cx="12" cy="12" r="7"/></svg>';

  const SEARCH_SVG_B173 =
    '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

  function escB173(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toastB173(msg) {
    if (typeof showToast === 'function') showToast(msg);
    else alert(msg);
  }

  function isValidDongB173(val) {
    const s = String(val || '').trim();
    if (!s) return false;
    return !B173_PLACEHOLDERS.includes(s);
  }

  function getAuthB173() {
    let uid = '', email = '', loggedIn = false;
    try {
      if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
        const u = firebase.auth().currentUser;
        uid = String(u.uid || '');
        email = String(u.email || '').toLowerCase().trim();
        loggedIn = true;
      }
    } catch (e) {}
    try {
      if (!loggedIn && typeof state !== 'undefined' && state.user && state.user.loggedIn) {
        uid = String(state.user.uid || '');
        email = String(state.user.email || '').toLowerCase().trim();
        loggedIn = !!(uid && !uid.startsWith('anon_'));
      }
    } catch (e) {}
    const isAdmin = !!(email && B173_ADMIN_EMAILS.includes(email));
    return { uid, email, loggedIn, isAdmin };
  }

  function isMainLobbyReadyB173() {
    const sp = document.getElementById('screen-splash');
    const auth = document.getElementById('screen-auth');
    const main = document.getElementById('screen-main');
    if (sp && !sp.hidden && sp.style.display !== 'none') return false;
    if (auth && !auth.hidden && auth.style.display !== 'none') return false;
    if (!main || main.hidden) return false;
    return true;
  }

  function markDoneLocalB173(uid) {
    if (!uid) return;
    try { localStorage.setItem(B173_DONE_PREFIX + uid, '1'); } catch (e) {}
  }

  function isDoneLocalB173(uid) {
    if (!uid) return true;
    try { return localStorage.getItem(B173_DONE_PREFIX + uid) === '1'; } catch (e) { return false; }
  }

  /* ---- 0) 구버전(v0.9.6 / v1.0.0) 문구 통일 + 스플래시 다시 보기 정상화 ---- */
  function unifyVersionAndSplashReplayB173() {
    try {
if (document.title && /v0\.|v1\.0\.0/.test(document.title)) {
        document.title = '53데시벨 (' + DISPLAY_APP_VERSION + ')';
      }
      document.querySelectorAll('.sp-ver-pill, .ver-mini-tag, .mp-ver-tag').forEach((el) => {
        const t = (el.textContent || '').trim();
        if (/^v(?:0\.\d+\.\d+|1\.0\.0|1\.1\.[0-9]|1\.2\.[0-1])$/.test(t)) el.textContent = DISPLAY_APP_VERSION;
      });
      const replayBtn = document.getElementById('btn-replay-splash');
      if (replayBtn && replayBtn.dataset.b173ReplayBound !== '1') {
        replayBtn.dataset.b173ReplayBound = '1';
        replayBtn.addEventListener('click', () => {
          const sp = document.getElementById('screen-splash');
          if (sp) {
            sp.dataset.sp15Finishing = '';
            sp.style.removeProperty('display');
            sp.hidden = false;
          }
        }, true);
      }
    } catch (e) {}
  }

  /* ---- 1) 실내에서도 빠른 2단계 스마트 위치 조회 (네트워크/통합 위치 우선 → 정밀 보정) ---- */
  function saveCachedGpsB173(lat, lng, acc) {
    if (!lat || !lng) return;
    try {
      if (typeof state !== 'undefined' && state) {
        state.myLat = Number(lat);
        state.myLng = Number(lng);
      }
    } catch (e) {}
    try {
      localStorage.setItem(B173_LAST_GPS_KEY, JSON.stringify({
        lat: Number(lat),
        lng: Number(lng),
        acc: Number(acc || 0),
        ts: Date.now()
      }));
    } catch (e) {}
  }

  function loadFreshCachedGpsB173() {
    try {
      if (typeof state !== 'undefined' && state && state.myLat && state.myLng) {
        return { lat: Number(state.myLat), lng: Number(state.myLng), acc: 0 };
      }
    } catch (e) {}
    try {
      const raw = localStorage.getItem(B173_LAST_GPS_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && obj.lat && obj.lng && (!obj.ts || (Date.now() - obj.ts) < 30 * 60 * 1000)) {
          return { lat: Number(obj.lat), lng: Number(obj.lng), acc: Number(obj.acc || 0) };
        }
      }
    } catch (e) {}
    return null;
  }

  function getFastLocationB173(onSuccess, onFail) {
    if (!navigator.geolocation) {
      if (onFail) onFail({ code: 2 });
      return;
    }
    let finished = false;
    const ok = (pos) => {
      if (finished) return;
      finished = true;
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const acc = typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : 0;
      saveCachedGpsB173(lat, lng, acc);
      if (onSuccess) onSuccess({ lat, lng, acc });
    };

    navigator.geolocation.getCurrentPosition(
      ok,
      (err1) => {
        if (err1 && err1.code === 1) {
          if (!finished) { finished = true; if (onFail) onFail(err1); }
          return;
        }
        navigator.geolocation.getCurrentPosition(
          ok,
          (err2) => {
            if (!finished) { finished = true; if (onFail) onFail(err2 || err1); }
          },
          { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
        );
      },
      { enableHighAccuracy: false, timeout: 4500, maximumAge: 180000 }
    );
  }

  function prewarmLocationIfGrantedB173() {
    if (prewarmedGpsB173 || B173_IS_DESKTOP) return;
    if (!navigator.geolocation) return;
    try {
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        navigator.permissions.query({ name: 'geolocation' }).then((st) => {
          if (st && st.state === 'granted') {
            prewarmedGpsB173 = true;
            getFastLocationB173(() => {}, () => {});
          }
        }).catch(() => {});
      }
    } catch (e) {}
  }

  function injectStylesB173() {
    ['b170-home-dong-styles', 'b171-home-dong-styles', 'b172-home-dong-styles'].forEach((id) => {
      const old = document.getElementById(id);
      if (old) old.remove();
    });
    if (document.getElementById(B173_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = B173_STYLE_ID;
    style.textContent = [
      '@keyframes b173FadeIn { from { opacity: 0; } to { opacity: 1; } }',
      '@keyframes b173SheetUp { from { transform: translateY(24px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }',
      '#modal-b173-home-dong {',
      '  position: fixed; inset: 0; left: 50%; transform: translateX(-50%);',
      '  width: 100%; max-width: 480px; z-index: 9975;',
      '  background: rgba(15, 23, 42, 0.46); backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px);',
      '  display: flex; align-items: flex-end; justify-content: center; box-sizing: border-box;',
      '  animation: b173FadeIn 0.18s ease-out;',
      '  font-family: "Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif;',
      '}',
      '.b173-hd-sheet {',
      '  width: 100%; background: #FFFFFF; border-radius: 24px 24px 0 0;',
      '  padding: 10px 18px max(20px, env(safe-area-inset-bottom)) 18px;',
      '  box-shadow: 0 -12px 36px rgba(15, 23, 42, 0.18);',
      '  display: flex; flex-direction: column; gap: 11px;',
      '  max-height: 90dvh; overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box;',
      '  animation: b173SheetUp 0.22s cubic-bezier(0.16, 1, 0.3, 1);',
      '}',
      '.b173-hd-handle { width: 38px; height: 4px; border-radius: 999px; background: #E5E8EB; margin: 2px auto 0 auto; flex-shrink: 0; }',
      '.b173-hd-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }',
      '.b173-hd-title { font-size: 18px; font-weight: 700; color: #191F28; letter-spacing: -0.03em; line-height: 1.3; margin: 0 0 3px 0; }',
      '.b173-hd-desc { font-size: 12.5px; font-weight: 400; color: #6B7684; line-height: 1.45; word-break: keep-all; letter-spacing: -0.02em; margin: 0; }',
      '.b173-hd-search {',
      '  display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 6px 0 14px;',
      '  background: #F2F4F6; border: 1.5px solid transparent; border-radius: 999px;',
      '  box-sizing: border-box; transition: background 0.15s ease, border-color 0.15s ease;',
      '}',
      '.b173-hd-search:focus-within { background: #FFFFFF; border-color: #2563EB; }',
      '.b173-hd-inp {',
      '  flex: 1; min-width: 0; border: none !important; outline: none !important;',
      '  background: transparent !important; box-shadow: none !important;',
      '  font-size: 14px; font-weight: 500; color: #191F28; letter-spacing: -0.02em; padding: 0;',
      '}',
      '.b173-hd-inp::placeholder { color: #8B95A1; font-weight: 400; }',
      '.b173-hd-go {',
      '  height: 32px; padding: 0 13px; border: none; border-radius: 999px;',
      '  background: #EFF6FF; color: #1D4ED8; font-size: 13px; font-weight: 700;',
      '  cursor: pointer; white-space: nowrap; flex-shrink: 0; touch-action: manipulation;',
      '}',
      '.b173-hd-results { display: flex; flex-direction: column; gap: 6px; max-height: 148px; overflow-y: auto; }',
      '.b173-hd-res-item {',
      '  width: 100%; border: none; border-radius: 12px; background: #F8FAFC;',
      '  padding: 10px 12px; text-align: left; cursor: pointer; touch-action: manipulation;',
      '  display: flex; align-items: center; justify-content: space-between; gap: 10px; box-sizing: border-box;',
      '}',
      '.b173-hd-res-item:active { background: #EFF6FF; }',
      '.b173-hd-res-main { font-size: 13.5px; font-weight: 700; color: #191F28; }',
      '.b173-hd-res-sub { font-size: 11.5px; color: #6B7684; margin-top: 2px; }',
      '.b173-hd-res-pick { font-size: 11.5px; font-weight: 700; color: #1D4ED8; background: #EFF6FF; padding: 3px 9px; border-radius: 999px; flex-shrink: 0; }',
      '.b173-map-wrap {',
      '  position: relative; width: 100%; height: 220px; border-radius: 16px;',
      '  overflow: hidden; background: #EEF2F6; border: 1px solid #E2E8F0; flex-shrink: 0;',
      '}',
      '#b173-hd-map { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }',
      '.b173-map-loading {',
      '  position: absolute; inset: 0; z-index: 20; background: rgba(248, 250, 252, 0.92);',
      '  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;',
      '  color: #333D4B; font-size: 13px; font-weight: 600;',
      '}',
      '.b173-map-loading[hidden] { display: none !important; }',
      '.b173-center-pin {',
      '  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -92%);',
      '  z-index: 12; pointer-events: none; display: flex; flex-direction: column; align-items: center;',
      '}',
      '.b173-pin-tip {',
      '  background: rgba(15, 23, 42, 0.84); color: #FFFFFF; font-size: 11px; font-weight: 600;',
      '  padding: 4px 9px; border-radius: 999px; white-space: nowrap; margin-bottom: 3px;',
      '  box-shadow: 0 3px 8px rgba(15, 23, 42, 0.22);',
      '}',
      '.b173-map-ctrls {',
      '  position: absolute; right: 10px; bottom: 10px; z-index: 15;',
      '  display: flex; flex-direction: column; gap: 6px;',
      '}',
      '.b173-zoom-box {',
      '  display: flex; flex-direction: column; background: #FFFFFF; border-radius: 10px;',
      '  border: 1px solid #E2E8F0; overflow: hidden; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12);',
      '}',
      '.b173-zoom-btn {',
      '  width: 34px; height: 32px; border: none; background: #FFFFFF; color: #191F28;',
      '  font-size: 17px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center;',
      '}',
      '.b173-zoom-btn:first-child { border-bottom: 1px solid #EEF1F4; }',
      '.b173-gps-fab {',
      '  width: 34px; height: 34px; border: 1px solid #E2E8F0; border-radius: 10px;',
      '  background: #FFFFFF; color: #1D4ED8; cursor: pointer;',
      '  display: flex; align-items: center; justify-content: center;',
      '  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12);',
      '}',
      '.b173-gps-fab:active { background: #EFF6FF; }',
      '.b173-picked-bar {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 8px;',
      '  background: #F2F4F6; border-radius: 12px; padding: 10px 13px;',
      '}',
      '.b173-picked-lbl { font-size: 11.5px; font-weight: 600; color: #6B7684; }',
      '.b173-picked-val { font-size: 14px; font-weight: 700; color: #191F28; margin-top: 1px; letter-spacing: -0.02em; }',
      '.b173-gps-pill {',
      '  border: none; background: #FFFFFF; color: #1D4ED8; font-size: 12px; font-weight: 700;',
      '  padding: 6px 10px; border-radius: 999px; cursor: pointer; white-space: nowrap; flex-shrink: 0;',
      '  display: inline-flex; align-items: center; gap: 4px; box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08);',
      '}',
      '.b173-hd-confirm {',
      '  width: 100%; height: 48px; border: none; border-radius: 14px;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%);',
      '  color: #FFFFFF; font-size: 15px; font-weight: 700; letter-spacing: -0.02em;',
      '  box-shadow: 0 6px 16px rgba(30, 58, 138, 0.20); cursor: pointer; touch-action: manipulation;',
      '}',
      '.b173-hd-confirm:disabled { opacity: 0.5; cursor: not-allowed; box-shadow: none; }',
      '.b173-hd-note { font-size: 12px; font-weight: 500; color: #4E5968; line-height: 1.45; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 8px 11px; margin: 0; word-break: keep-all; }',
      '.b173-hd-skip-link { border: none; background: transparent; color: #8B95A1; font-size: 13px; font-weight: 500; padding: 2px 8px; margin: -2px auto 0 auto; cursor: pointer; }',
      '.b173-unset-pill {',
      '  display: inline-flex; align-items: center; gap: 4px; margin-top: 6px;',
      '  padding: 4px 10px; border-radius: 999px; background: #EFF6FF; color: #1D4ED8;',
      '  font-size: 12px; font-weight: 700; border: none; cursor: pointer;',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  /* ---- 2) 유령 '법적 대응·매칭 동의 내역' 정리 및 필터링 ---- */
  function isPostsLoadedB173() {
    try {
      if (typeof fbFirstPostsLoaded !== 'undefined' && fbFirstPostsLoaded) return true;
    } catch (e) {}
    return false;
  }

  function getValidConsentsForUserB173(uid) {
    if (!uid) return [];
    let map = {};
    try { map = JSON.parse(localStorage.getItem(B173_CONSENT_KEY) || '{}'); } catch (e) { map = {}; }

    const postsReady = isPostsLoadedB173();
    const livePostIds = new Set();
    try {
      if (typeof state !== 'undefined' && Array.isArray(state.posts)) {
        state.posts.forEach((p) => { if (p && p.id) livePostIds.add(String(p.id)); });
      }
    } catch (e) {}

    let mutated = false;
    const valid = [];
    const seenPostIds = new Set();

    Object.keys(map).forEach((k) => {
      const item = map[k];
      if (!item || typeof item !== 'object' || !item.uid || String(item.uid).startsWith('anon_')) {
        delete map[k];
        mutated = true;
        return;
      }
      if (String(item.uid) !== String(uid)) return;

      const pid = String(item.postId || '');
      if (postsReady && (!pid || !livePostIds.has(pid))) {
        delete map[k];
        mutated = true;
        return;
      }
      if (pid && !seenPostIds.has(pid)) {
        seenPostIds.add(pid);
        valid.push(item);
      }
    });

    if (mutated) {
      try { localStorage.setItem(B173_CONSENT_KEY, JSON.stringify(map)); } catch (e) {}
    }
    return valid;
  }

  function openCleanConsentsSubpageB173(uid) {
    const oldOrig = document.getElementById('mp132-subpage-consents');
    if (oldOrig) oldOrig.remove();
    const existing = document.getElementById(B173_CONSENTS_PAGE_ID);
    if (existing) existing.remove();

    const list = getValidConsentsForUserB173(uid);
    const itemsHtml = list.length === 0
      ? '<div style="background:#FFFFFF; border:1px solid #E2E8F0; border-radius:16px; padding:34px 16px; text-align:center; color:#94A3B8; font-size:13.5px;">아직 변호사 매칭 연락처 동의 내역이 없습니다.<br><span style="font-size:12px;">소음 상세 화면에서 [법적 대응 찬성] 후 연락처를 등록하면 여기에 표시됩니다.</span></div>'
      : list.map((c) =>
          '<button type="button" class="mi131-form-card" data-b173-cpost="' + escB173(c.postId || '') + '" style="gap:6px; text-align:left; cursor:pointer; width:100%;">' +
          '  <div style="font-size:15px; font-weight:800; color:#0F172A;">' + escB173(c.postTitle || '소음 피해 사건') + '</div>' +
          '  <div style="font-size:12.5px; color:#64748B;">' + escB173([c.adminDong, c.bldgName].filter(Boolean).join(' · ') || '위치 정보') + '</div>' +
          '  <div style="font-size:13px; font-weight:700; color:#1E3A8A; margin-top:2px;">등록 연락처: ' + escB173(c.contact || '-') + '</div>' +
          '</button>'
        ).join('');

    const page = document.createElement('div');
    page.id = B173_CONSENTS_PAGE_ID;
    page.className = 'mp132-subpage-overlay';
    page.innerHTML =
      '<div class="mp132-sub-header">' +
      '  <button type="button" class="mp132-sub-back" id="mc173-back" aria-label="뒤로">‹</button>' +
      '  <div class="mp132-sub-title">내 법적 대응 · 매칭 동의 내역</div>' +
      '</div>' +
      '<div class="mp132-sub-scroll"><div class="mi132-form-wrap">' + itemsHtml + '</div></div>';

    document.body.appendChild(page);
    page.querySelector('#mc173-back').onclick = () => page.remove();
    page.querySelectorAll('[data-b173-cpost]').forEach((btn) => {
      btn.onclick = () => {
        const pid = btn.dataset.b173Cpost;
        if (!pid) return;
        page.remove();
        const mq = document.getElementById('modal-qa');
        if (mq) mq.hidden = true;
        if (typeof openDetailV2 === 'function') openDetailV2(pid);
      };
    });
  }

  /* ---- 3) 내 현재 위치 우선 오픈 '우리 동네 설정' 바텀시트 ---- */
  function closeModalB173(uid, showSkipToast) {
    const el = document.getElementById(B173_MODAL_ID);
    if (el) el.remove();
    if (uid) markDoneLocalB173(uid);
    if (showSkipToast) {
      toastB173('마이페이지에서 언제든 우리 동네를 설정할 수 있습니다.');
    }
  }

  function applyAndSaveHomeDongB173(uid, info) {
    const dong = String(info.dong || '').trim();
    if (!isValidDongB173(dong)) {
      toastB173('지도를 움직여 동네 위치에 핀을 맞춰 주세요.');
      return;
    }
    const sido = String(info.sido || '').trim();
    const sigungu = String(info.sigungu || '').trim();
    const lat = Number(info.lat) || null;
    const lng = Number(info.lng) || null;

    markDoneLocalB173(uid);
    const prevSt = userDongStateB173[uid] || {};
    userDongStateB173[uid] = {
      loaded: true,
      dong,
      confirmed: true,
      residentSeq: prevSt.residentSeq || ((typeof state !== 'undefined' && state.user && state.user.residentSeq) || '')
    };

    try {
      const allProf = JSON.parse(localStorage.getItem(B173_PROFILE_KEY) || '{}');
      allProf[uid] = Object.assign({}, allProf[uid] || {}, {
        dong, adminDong: dong, homeDong: dong, sido, sigungu,
        lat: lat || null, lng: lng || null,
        homeDongConfirmed: true,
        updatedAt: new Date().toISOString()
      });
      localStorage.setItem(B173_PROFILE_KEY, JSON.stringify(allProf));
    } catch (e) {}

    if (lat && lng) {
      try { localStorage.setItem(B173_MANUAL_LOC_KEY, JSON.stringify({ lat, lng, ts: Date.now() })); } catch (e) {}
    }

try {
      if (uid) {
        const extraLoc = (lat && lng) ? { lat, lng } : {};
        const userEmail = (getAuthB173 && getAuthB173().email) || '';
        if (typeof window.assignDongResidentSeq === 'function') {
          window.assignDongResidentSeq(uid, userEmail, sido, sigungu, dong, extraLoc).then((assignedSeq) => {
            if (assignedSeq > 0) {
              if (userDongStateB173[uid]) userDongStateB173[uid].residentSeq = assignedSeq;
              if (myInfoCache && myInfoCache.uid === uid && myInfoCache.profile) {
                myInfoCache.profile.residentSeq = assignedSeq;
              }
              patchMyPageB173();
            }
          }).catch(() => {});
        } else if (typeof firebase !== 'undefined' && firebase.firestore) {
          const payload = Object.assign({
            homeDong: dong,
            dong,
            adminDong: dong,
            sigungu,
            sido,
            homeDongConfirmed: true,
            updatedAt: Date.now()
          }, extraLoc);
          firebase.firestore().collection('users').doc(uid).set(payload, { merge: true }).catch(() => {});
        }
      }
    } catch (e) {}

    // [v1.1.4] 중복 users/{uid} 저장 제거 + 현재 세션 state.user 즉시 동기화
    try {
      const st = getAppState();
      if (st && st.user && st.user.uid === uid) {
        st.user.homeDong = dong;
        st.user.sido = sido;
        st.user.sigungu = sigungu;
        st.user.homeDongConfirmed = true;
        if (lat && lng) {
          st.user.homeLat = lat;
          st.user.homeLng = lng;
        }
      }
    } catch (e) {}

    closeModalB173(uid, false);
    patchMyPageB173();
    const fullLabel = [sigungu, dong].filter(Boolean).join(' ') || dong;
    toastB173('내 동네가 [' + fullLabel + ']으로 설정되었습니다.');
  }

  function coordToDongB173(lat, lng, cb) {
    if (typeof kakao === 'undefined' || !kakao.maps || !kakao.maps.services || !kakao.maps.services.Geocoder) {
      cb(null);
      return;
    }
    new kakao.maps.services.Geocoder().coord2RegionCode(lng, lat, (res, status) => {
      if (status === kakao.maps.services.Status.OK && Array.isArray(res) && res.length) {
        const h = res.find((r) => r.region_type === 'H') || res[0];
        cb({
          sido: h.region_1depth_name || '',
          sigungu: h.region_2depth_name || '',
          dong: h.region_3depth_name || '',
          lat,
          lng
        });
      } else {
        cb(null);
      }
    });
  }

  function openHomeDongSheetB173(uid) {
    ['modal-b171-home-dong', 'modal-b172-home-dong'].forEach((id) => {
      const old = document.getElementById(id);
      if (old) old.remove();
    });
    if (document.getElementById(B173_MODAL_ID)) return;
    injectStylesB173();

    const overlay = document.createElement('div');
    overlay.id = B173_MODAL_ID;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML =
      '<div class="b173-hd-sheet">' +
      '  <div class="b173-hd-handle"></div>' +
      '  <div class="b173-hd-head">' +
      '    <div>' +
      '      <h3 class="b173-hd-title">우리 동네를 설정해 주세요</h3>' +
      '      <p class="b173-hd-desc">현재 위치가 자동으로 표시되며, 핀을 옮기거나 동네를 검색해 바꿀 수 있어요.</p>' +
      '    </div>' +
      '  </div>' +
      '  <div class="b173-hd-search">' +
      SEARCH_SVG_B173 +
      '    <input type="text" class="b173-hd-inp" id="b173-hd-inp" placeholder="동네명·아파트 검색 (예: 만수2동, 잠실동)" />' +
      '    <button type="button" class="b173-hd-go" id="b173-hd-go">검색</button>' +
      '  </div>' +
      '  <div class="b173-hd-results" id="b173-hd-results"></div>' +
      '  <div class="b173-map-wrap">' +
      '    <div id="b173-hd-map"></div>' +
      '    <div class="b173-map-loading" id="b173-map-loading"><span>현재 위치를 확인하고 있어요...</span></div>' +
      '    <div class="b173-center-pin">' +
      '      <div class="b173-pin-tip">지도를 움직여 동네를 맞춰주세요</div>' +
      PIN_CENTER_SVG_B173 +
      '    </div>' +
      '    <div class="b173-map-ctrls">' +
      '      <div class="b173-zoom-box">' +
      '        <button type="button" class="b173-zoom-btn" id="b173-zoom-in" aria-label="확대">+</button>' +
      '        <button type="button" class="b173-zoom-btn" id="b173-zoom-out" aria-label="축소">−</button>' +
      '      </div>' +
      '      <button type="button" class="b173-gps-fab" id="b173-gps-fab" aria-label="현재 위치">' + GPS_SVG_B173 + '</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="b173-picked-bar">' +
      '    <div style="min-width:0; flex:1;">' +
      '      <div class="b173-picked-lbl">핀 위치 동네</div>' +
      '      <div class="b173-picked-val" id="b173-picked-val">현재 위치 확인 중...</div>' +
      '    </div>' +
      '    <button type="button" class="b173-gps-pill" id="b173-gps-pill">' + GPS_SVG_B173 + '<span>현위치</span></button>' +
      '  </div>' +
      '  <p class="b173-hd-note" id="b173-hd-note" hidden></p>' +
      '  <button type="button" class="b173-hd-confirm" id="b173-hd-confirm" disabled>이 동네로 설정하기</button>' +
      '  <button type="button" class="b173-hd-skip-link" id="b173-hd-skip">다음에 설정할게요</button>' +
      '</div>';

    document.body.appendChild(overlay);

    const resultsBox = overlay.querySelector('#b173-hd-results');
    const noteBox = overlay.querySelector('#b173-hd-note');
    const inp = overlay.querySelector('#b173-hd-inp');
    const goBtn = overlay.querySelector('#b173-hd-go');
    const pickedValEl = overlay.querySelector('#b173-picked-val');
    const confirmBtn = overlay.querySelector('#b173-hd-confirm');
    const gpsFab = overlay.querySelector('#b173-gps-fab');
    const gpsPill = overlay.querySelector('#b173-gps-pill');
    const mapBox = overlay.querySelector('#b173-hd-map');
    const loadingBox = overlay.querySelector('#b173-map-loading');

    let hdMap = null;
    let selectedRegion = null;
    let userTouchedMap = false;

    const showNote = (txt) => {
      if (!noteBox) return;
      noteBox.textContent = txt;
      noteBox.hidden = !txt;
    };

    const setPickedRegion = (region) => {
      selectedRegion = region;
      if (region && isValidDongB173(region.dong)) {
        const full = [region.sido, region.sigungu, region.dong].filter(Boolean).join(' ');
        pickedValEl.textContent = full || region.dong;
        confirmBtn.textContent = region.dong + '으로 설정하기';
        confirmBtn.disabled = false;
      } else {
        pickedValEl.textContent = '지도를 움직이거나 동네를 검색해 주세요';
        confirmBtn.textContent = '이 동네로 설정하기';
        confirmBtn.disabled = true;
      }
    };

    const syncFromMapCenter = () => {
      if (!hdMap) return;
      const c = hdMap.getCenter();
      if (!c) return;
      coordToDongB173(c.getLat(), c.getLng(), (region) => setPickedRegion(region));
    };

    const ensureMapAt = (lat, lng, lv, isFallbackOverview) => {
      if (loadingBox) loadingBox.hidden = true;
      if (typeof kakao === 'undefined' || !kakao.maps) {
        showNote('지도를 불러오는 중입니다. 위 검색창으로 동네를 직접 검색할 수 있어요.');
        return;
      }
      const mount = () => {
        if (!hdMap) {
          hdMap = new kakao.maps.Map(mapBox, {
            center: new kakao.maps.LatLng(lat, lng),
            level: lv
          });
          hdMap.setDraggable(true);
          kakao.maps.event.addListener(hdMap, 'dragstart', () => { userTouchedMap = true; });
          kakao.maps.event.addListener(hdMap, 'idle', syncFromMapCenter);

          overlay.querySelector('#b173-zoom-in').onclick = () => {
            userTouchedMap = true;
            if (hdMap) hdMap.setLevel(Math.max(1, hdMap.getLevel() - 1));
          };
          overlay.querySelector('#b173-zoom-out').onclick = () => {
            userTouchedMap = true;
            if (hdMap) hdMap.setLevel(Math.min(13, hdMap.getLevel() + 1));
          };

          setTimeout(() => {
            try { hdMap.relayout(); } catch (e) {}
            if (!isFallbackOverview) syncFromMapCenter();
            else setPickedRegion(null);
          }, 100);
        } else {
          hdMap.setCenter(new kakao.maps.LatLng(lat, lng));
          if (typeof lv === 'number') hdMap.setLevel(lv);
          setTimeout(syncFromMapCenter, 80);
        }
      };

      if (typeof kakao.maps.Map === 'function') mount();
      else if (typeof kakao.maps.load === 'function') kakao.maps.load(mount);
    };

    const locateMe = (isAutoStart) => {
      if (!isAutoStart) {
        userTouchedMap = false;
        showNote('');
        pickedValEl.textContent = '현재 위치 확인 중...';
      }
      getFastLocationB173(
        (loc) => {
          if (isAutoStart && userTouchedMap) return;
          ensureMapAt(loc.lat, loc.lng, 4, false);
          if (B173_IS_DESKTOP && loc.acc > 500) {
            showNote('PC 크롬은 IP 기반 위치라 오차가 생길 수 있습니다. 지도를 옮기거나 위 검색창으로 동네를 맞춰주세요.');
          } else {
            showNote('');
          }
          if (!B173_IS_DESKTOP && loc.acc > 80 && navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
              (p2) => {
                if (userTouchedMap) return;
                saveCachedGpsB173(p2.coords.latitude, p2.coords.longitude, p2.coords.accuracy);
                ensureMapAt(p2.coords.latitude, p2.coords.longitude, 4, false);
              },
              () => {},
              { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
            );
          }
        },
        (err) => {
          if (!hdMap) ensureMapAt(36.55, 127.85, 12, true);
          if (err && err.code === 1) {
            showNote('위치 권한이 거부되어 있습니다. 위 검색창에서 동네명을 입력하거나 지도를 확대해 맞춰주세요.');
          } else if (!isAutoStart) {
            showNote('실내 위치 수신이 지연되고 있습니다. 위 검색창에서 동네명을 입력하거나 지도를 움직여 주세요.');
          }
        }
      );
    };

    gpsFab.onclick = () => locateMe(false);
    gpsPill.onclick = () => locateMe(false);

    const renderCandidates = (items) => {
      if (!items || !items.length) {
        resultsBox.innerHTML = '';
        showNote('검색 결과가 없습니다. 행정동명(예: 만수2동)이나 아파트명으로 다시 입력해 주세요.');
        return;
      }
      resultsBox.innerHTML = items.map((it, idx) =>
        '<button type="button" class="b173-hd-res-item" data-b173-idx="' + idx + '">' +
        '  <div style="min-width:0; flex:1;">' +
        '    <div class="b173-hd-res-main">' + escB173(it.title) + '</div>' +
        (it.sub ? '    <div class="b173-hd-res-sub">' + escB173(it.sub) + '</div>' : '') +
        '  </div>' +
        '  <span class="b173-hd-res-pick">핀 이동</span>' +
        '</button>'
      ).join('');
      resultsBox.querySelectorAll('[data-b173-idx]').forEach((btn) => {
        btn.onclick = () => {
          const picked = items[Number(btn.dataset.b173Idx)];
          if (!picked) return;
          userTouchedMap = true;
          resultsBox.innerHTML = '';
          showNote('');
          if (picked.lat && picked.lng) {
            ensureMapAt(picked.lat, picked.lng, 4, false);
            if (picked.dong) setPickedRegion(picked);
          }
        };
      });
    };

    const runSearch = () => {
      const q = (inp.value || '').trim();
      if (!q) {
        showNote('동네명이나 아파트명을 입력해 주세요.');
        inp.focus();
        return;
      }
      if (typeof kakao === 'undefined' || !kakao.maps || !kakao.maps.services) {
        showNote('지도 검색 서비스를 불러오는 중입니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
      showNote('');
      resultsBox.innerHTML = '';

      const doKeywordFallback = () => {
        if (!kakao.maps.services.Places) { renderCandidates([]); return; }
        new kakao.maps.services.Places().keywordSearch(q, (data, status) => {
          if (status === kakao.maps.services.Status.OK && Array.isArray(data) && data.length) {
            renderCandidates(data.slice(0, 4).map((d) => ({
              title: d.place_name || q,
              sub: d.road_address_name || d.address_name || '',
              lat: Number(d.y),
              lng: Number(d.x),
              dong: ''
            })));
          } else renderCandidates([]);
        });
      };

      if (kakao.maps.services.Geocoder) {
        new kakao.maps.services.Geocoder().addressSearch(q, (res, status) => {
          if (status === kakao.maps.services.Status.OK && Array.isArray(res) && res.length) {
            renderCandidates(res.slice(0, 4).map((r) => {
              const addr = r.address || {};
              const dong = addr.region_3depth_h_name || addr.region_3depth_name || '';
              return {
                title: dong || r.address_name || q,
                sub: r.address_name || '',
                sido: addr.region_1depth_name || '',
                sigungu: addr.region_2depth_name || '',
                dong,
                lat: Number(r.y),
                lng: Number(r.x)
              };
            }));
          } else doKeywordFallback();
        });
      } else doKeywordFallback();
    };

    goBtn.onclick = runSearch;
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runSearch(); }
    });

    confirmBtn.onclick = () => {
      if (!selectedRegion || !isValidDongB173(selectedRegion.dong)) return;
      applyAndSaveHomeDongB173(uid, selectedRegion);
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModalB173(uid, true);
    });
    overlay.querySelector('#b173-hd-skip').onclick = () => closeModalB173(uid, true);

    const cached = loadFreshCachedGpsB173();
    if (cached && cached.lat && cached.lng) {
      ensureMapAt(cached.lat, cached.lng, 4, false);
      if (!B173_IS_DESKTOP) locateMe(true);
    } else {
      locateMe(true);
      setTimeout(() => {
        if (!hdMap && document.getElementById(B173_MODAL_ID)) {
          ensureMapAt(36.55, 127.85, 12, true);
        }
      }, 1400);
    }
  }

  /* ---- 4) 마이페이지 연동: 미설정 동네 차단 + 유령 동의 차단 ---- */
  function fetchUserDongStateB173(uid, cb) {
    if (!uid) return;
    if (userDongStateB173[uid] && userDongStateB173[uid].loaded) {
      if (cb) cb(userDongStateB173[uid]);
      return;
    }
    if (typeof firebase === 'undefined' || !firebase.firestore) return;
    firebase.firestore().collection('users').doc(uid).get()
      .then((snap) => {
        const d = (snap && snap.exists && snap.data()) ? snap.data() : {};
        const confirmedDong = (d.homeDongConfirmed === true && isValidDongB173(d.homeDong || d.dong))
          ? String(d.homeDong || d.dong).trim()
          : (isValidDongB173(d.homeDong) ? String(d.homeDong).trim() : (isValidDongB173(d.dong) ? String(d.dong).trim() : ''));
        userDongStateB173[uid] = {
          loaded: true,
          dong: confirmedDong,
          confirmed: !!(d.homeDongConfirmed === true || confirmedDong),
          residentSeq: d.residentSeq || ((typeof state !== 'undefined' && state.user && state.user.residentSeq) || '')
        };
        if (cb) cb(userDongStateB173[uid]);
      })
      .catch(() => {});
  }

  function patchMyPageB173() {
    const root = document.getElementById('myinfo-v131-root');
    if (!root) return;
    const auth = getAuthB173();
    if (!auth.loggedIn || !auth.uid) return;

    const consentBtn = root.querySelector('#mp132-act-consents');
    if (consentBtn) {
      const validList = getValidConsentsForUserB173(auth.uid);
      const rightBox = consentBtn.querySelector('.mp132-menu-right');
      const sig = String(validList.length);
      if (rightBox && rightBox.dataset.b173CntSig !== sig) {
        rightBox.dataset.b173CntSig = sig;
        rightBox.innerHTML = (validList.length > 0 ? '<span>' + validList.length + '건</span>' : '') + '<span class="mp132-chev">›</span>';
      }
      if (consentBtn.dataset.b173Bound !== '1') {
        consentBtn.dataset.b173Bound = '1';
        consentBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          openCleanConsentsSubpageB173(auth.uid);
        }, true);
      }
    }

    if (auth.isAdmin) return;

    const info = userDongStateB173[auth.uid];
    if (!info || !info.loaded) {
      fetchUserDongStateB173(auth.uid, () => patchMyPageB173());
      return;
    }

    const nameEl = root.querySelector('.mp132-name');
    const profLeft = root.querySelector('.mp132-prof-left');
    const seq = info.residentSeq || ((typeof state !== 'undefined' && state.user && state.user.residentSeq) || '');
    const seqLabel = seq ? ('주민' + String(seq).replace(/[^0-9]/g, '')) : '실거주 주민';

    if (!info.confirmed || !isValidDongB173(info.dong)) {
      if (nameEl && nameEl.textContent !== seqLabel) nameEl.textContent = seqLabel;
      if (profLeft && !profLeft.querySelector('#b173-unset-dong-btn')) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.id = 'b173-unset-dong-btn';
        pill.className = 'b173-unset-pill';
        pill.textContent = '📍 우리 동네 설정하기 ›';
        pill.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const mq = document.getElementById('modal-qa');
          if (mq) mq.hidden = true;
          openHomeDongSheetB173(auth.uid);
        };
        profLeft.appendChild(pill);
      }
    } else {
      const targetName = info.dong + ' ' + seqLabel;
      if (nameEl && nameEl.textContent !== targetName) nameEl.textContent = targetName;
      const oldPill = root.querySelector('#b173-unset-dong-btn');
      if (oldPill) oldPill.remove();
    }
  }

  function checkAndPromptHomeDongB173() {
    if (!isMainLobbyReadyB173()) return;
    const auth = getAuthB173();
    if (!auth.loggedIn || !auth.uid || auth.isAdmin) return;
    if (isDoneLocalB173(auth.uid)) return;
    if (shownUidB173 === auth.uid || checkedUidB173 === auth.uid || checkingB173) return;

    checkingB173 = true;
    fetchUserDongStateB173(auth.uid, (info) => {
      checkingB173 = false;
      checkedUidB173 = auth.uid;
      if (isDoneLocalB173(auth.uid)) return;

      if (info && info.confirmed && isValidDongB173(info.dong)) {
        markDoneLocalB173(auth.uid);
        return;
      }
      if (!isMainLobbyReadyB173()) {
        checkedUidB173 = '';
        return;
      }
      shownUidB173 = auth.uid;
      openHomeDongSheetB173(auth.uid);
    });
  }

  /* =========================================================================
     0-14. 소음지도 신 UI + 상세 3단계 행정구역 + AI 소음패턴 (b175)
     ========================================================================= */
  const B175_STYLE_ID = 'b175-unified-styles';
  const B175_PATTERN_ID = 'modal-area-pattern-b174';
  const escB175 = escapeHtmlV121;

  function syncOverlayVisibilityB175() {
    const subOpen = ['screen-detail', 'screen-write', 'screen-pin-picker', 'screen-lawyer-map'].some((id) => {
      const el = document.getElementById(id);
      return !!(el && !el.hidden && el.style.display !== 'none');
    });
    document.body.classList.toggle('b175-detail-open', subOpen);
  }

  function injectStylesB175() {
    const old174 = document.getElementById('b174-unified-styles');
    if (old174) old174.remove();
    if (document.getElementById(B175_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = B175_STYLE_ID;
    style.textContent = [
      'body.b175-detail-open #home-lobby-b157, body.b175-detail-open #hl58-bottom-nav { display: none !important; }',

      '.b174-reg-line { display: inline-flex; align-items: baseline; flex-wrap: nowrap; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; letter-spacing: -0.02em; }',
      '.b174-reg-sido { color: #8B95A1 !important; font-weight: 500 !important; font-size: 12.5px !important; }',
      '.b174-reg-gu { color: #4E5968 !important; font-weight: 600 !important; font-size: 13px !important; }',
      '.b174-reg-dong { color: #191F28 !important; font-weight: 700 !important; font-size: 13.5px !important; }',
      '.b174-reg-dot { color: #CBD5E1 !important; font-weight: 600 !important; margin: 0 2px !important; font-size: 12px !important; }',
      '.b174-reg-who { color: #6B7684 !important; font-weight: 500 !important; font-size: 12.5px !important; margin-left: 5px !important; }',
      '.b174-db-chip { display: inline-flex; align-items: center; font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 999px; margin-left: 2px; vertical-align: middle; flex-shrink: 0; }',

      '.bottom-tab-bar .tab-placeholder { display: none !important; }',
      '.bottom-tab-bar {',
      '  height: calc(62px + var(--safe-bottom)) !important;',
      '  background: #FFFFFF !important; border-top: 1px solid #F2F4F6 !important;',
      '  display: flex !important; align-items: center !important;',
      '}',
      '.bottom-tab-bar > button {',
      '  flex: 1 1 0 !important; min-width: 0 !important; gap: 4px !important;',
      '  font-size: 11px !important; font-weight: 500 !important; color: #8B95A1 !important;',
      '}',
      '.bottom-tab-bar > button.active { color: #1D4ED8 !important; font-weight: 700 !important; }',

      '#tab-view-map .flat-topbar {',
      '  height: calc(56px + var(--safe-top)) !important; padding: var(--safe-top) 14px 0 !important;',
      '  background: #FFFFFF !important; border-bottom: 1px solid #F2F4F6 !important; gap: 8px !important;',
      '}',
      '#tab-view-map #btn-open-dong {',
      '  font-size: 17px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  letter-spacing: -0.03em !important; padding: 6px 2px !important;',
      '}',
      '#tab-view-map #btn-toggle-search {',
      '  height: 38px !important; border-radius: 999px !important; background: #F2F4F6 !important;',
      '  padding: 0 13px !important; font-size: 13.5px !important; font-weight: 400 !important;',
      '  color: #8B95A1 !important; gap: 6px !important;',
      '}',
      '#tab-view-map #btn-open-qa { display: none !important; }',
      '#tab-view-map #btn-global-112 {',
      '  height: 34px !important; padding: 0 11px !important; border-radius: 999px !important;',
      '  background: #FEF2F2 !important; color: #DC2626 !important; border: none !important;',
      '  font-size: 12.5px !important; font-weight: 700 !important; gap: 4px !important;',
      '}',

      '#tab-view-map .map-filter-strip { top: 12px !important; left: 12px !important; right: 12px !important; gap: 6px !important; }',
      '#tab-view-map .btn-map-chip {',
      '  height: 32px !important; padding: 0 12px !important; border-radius: 999px !important;',
      '  background: rgba(255, 255, 255, 0.96) !important; border: 1px solid rgba(226, 232, 240, 0.9) !important;',
      '  color: #4E5968 !important; font-size: 13px !important; font-weight: 600 !important;',
      '  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08) !important; letter-spacing: -0.02em !important;',
      '}',
      '#tab-view-map .btn-map-chip.active {',
      '  background: #1D4ED8 !important; border-color: #1D4ED8 !important; color: #FFFFFF !important;',
      '  font-weight: 700 !important; box-shadow: 0 3px 10px rgba(29, 78, 216, 0.25) !important;',
      '}',
      '#tab-view-map .map-status-legend {',
      '  background: rgba(255, 255, 255, 0.95) !important; border: none !important;',
      '  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.10) !important;',
      '  padding: 5px 11px !important; font-size: 11.5px !important; font-weight: 600 !important;',
      '}',
      '#tab-view-map .map-zoom-col, #tab-view-map .btn-floating-gps {',
      '  border: 1px solid rgba(226, 232, 240, 0.9) !important;',
      '  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.10) !important;',
      '}',

      '#tab-view-map .map-bottom-sheet {',
      '  background: #F2F4F6 !important; border-top: none !important;',
      '  box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.06) !important;',
      '}',
      '#tab-view-map .sheet-header-row {',
      '  background: #FFFFFF !important; padding: 12px 16px 10px !important;',
      '  border-bottom: 1px solid #F2F4F6 !important;',
      '}',
      '#tab-view-map .sheet-title-wrap h2 {',
      '  font-size: 16px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  letter-spacing: -0.03em !important;',
      '}',
      '#tab-view-map .spot-count-pill {',
      '  background: #EFF6FF !important; color: #1D4ED8 !important;',
      '  font-size: 11.5px !important; font-weight: 700 !important; padding: 2px 8px !important;',
      '}',
      '#tab-view-map .ver-mini-tag { display: none !important; }',
      '#tab-view-map #btn-open-write, #tab-view-community #btn-comm-write {',
      '  height: 34px !important; padding: 0 14px !important; border-radius: 999px !important;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  color: #FFFFFF !important; font-size: 13px !important; font-weight: 700 !important;',
      '  letter-spacing: -0.02em !important; box-shadow: 0 3px 10px rgba(30, 58, 138, 0.22) !important;',
      '}',

      '#tab-view-map .spot-carousel-wrap { background: #F2F4F6 !important; padding: 10px 0 12px !important; }',
      '#tab-view-map .spot-slide { padding: 0 14px !important; }',
      '#tab-view-map .spot-card {',
      '  background: #FFFFFF !important; border: none !important; border-radius: 16px !important;',
      '  padding: 14px 15px !important; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.05) !important;',
      '  gap: 7px !important;',
      '}',
      '#tab-view-map .sc-cat-txt { font-size: 16px !important; font-weight: 700 !important; color: #191F28 !important; letter-spacing: -0.03em !important; }',
      '#tab-view-map .sc-db-badge {',
      '  font-size: 11.5px !important; font-weight: 700 !important; padding: 2px 8px !important;',
      '  border-radius: 999px !important;',
      '}',
      '#tab-view-map .sc-db-badge.lv-1 { background: #EFF6FF !important; color: #1D4ED8 !important; }',
      '#tab-view-map .sc-db-badge.lv-2 { background: #FFF7ED !important; color: #C2410C !important; }',
      '#tab-view-map .sc-db-badge.lv-3 { background: #FEF2F2 !important; color: #DC2626 !important; }',
      '#tab-view-map .sc-loc-main { font-size: 13.5px !important; font-weight: 500 !important; color: #4E5968 !important; letter-spacing: -0.02em !important; }',
      '#tab-view-map .sc-desc { font-size: 14px !important; font-weight: 400 !important; color: #333D4B !important; line-height: 1.48 !important; }',
      '#tab-view-map .sc-author-meta { font-size: 12.5px !important; font-weight: 500 !important; color: #8B95A1 !important; }',
      '#tab-view-map .btn-card-act {',
      '  height: 28px !important; padding: 0 10px !important; border-radius: 999px !important;',
      '  background: #F2F4F6 !important; color: #4E5968 !important; font-size: 12px !important; font-weight: 600 !important;',
      '}',
      '#tab-view-map .btn-card-act.active { background: #EFF6FF !important; color: #1D4ED8 !important; font-weight: 700 !important; }',

      '.b174-ai-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }',
      '.b174-ai-tag { font-size: 11px; font-weight: 600; color: #1D4ED8; background: #EFF6FF; padding: 3px 8px; border-radius: 999px; }',
      '.b174-pat-go-detail {',
      '  margin-top: 10px; border: none; background: #FFFFFF; color: #1D4ED8;',
      '  font-size: 12.5px; font-weight: 700; padding: 7px 12px; border-radius: 999px;',
      '  cursor: pointer; box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08);',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function patchNoiseMapScreenB175() {
    const writeBtn = document.getElementById('btn-open-write');
    if (writeBtn && writeBtn.textContent.trim() !== '+ 소음 기록') writeBtn.textContent = '+ 소음 기록';
    const commWriteBtn = document.getElementById('btn-comm-write');
    if (commWriteBtn && commWriteBtn.textContent.trim() !== '+ 소음 기록') commWriteBtn.textContent = '+ 소음 기록';

    const searchBtn = document.getElementById('btn-toggle-search');
    if (searchBtn && searchBtn.dataset.b174Styled !== '1') {
      searchBtn.dataset.b174Styled = '1';
      searchBtn.innerHTML =
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
        '<span>동네·아파트 검색</span>';
    }

    const btn112 = document.getElementById('btn-global-112');
    if (btn112 && btn112.dataset.b174Styled !== '1') {
      btn112.dataset.b174Styled = '1';
      btn112.innerHTML =
        '<span style="width:6px;height:6px;border-radius:50%;background:#DC2626;display:inline-block;"></span><span>112</span>';
    }

    const nav = document.querySelector('#screen-main .bottom-tab-bar');
    if (nav && !nav.querySelector('#btn-nav-mypage-b174')) {
      const myBtn = document.createElement('button');
      myBtn.type = 'button';
      myBtn.id = 'btn-nav-mypage-b174';
      myBtn.className = 'btn-nav-tab';
      myBtn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' +
        '<span>마이페이지</span>';
      myBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const qaBtn = document.getElementById('btn-open-qa');
        if (qaBtn) qaBtn.click();
      };
      nav.appendChild(myBtn);
    }

    const slides = document.querySelectorAll('#feed-list .spot-slide[data-id]');
    if (slides.length) {
      const posts = getSortedPostsB175();
      const postMap = new Map(posts.map((p) => [String(p.id), p]));
      slides.forEach((sl) => {
        const p = postMap.get(String(sl.dataset.id));
        if (!p) return;
        const meta = sl.querySelector('.sc-author-meta');
        const fStatsMap = (typeof window.getAuthorFollowupStatsV114 === 'function')
          ? window.getAuthorFollowupStatsV114(p)
          : { latestActivityAt: Number(p.timestamp || p.createdAt || 0) };
        const ts = Number(fStatsMap.latestActivityAt || p.timestamp || p.createdAt || 0);
        const metaSig = String(p.id) + '|' + String(ts);
        if (meta && meta.dataset.b174Sig !== metaSig) {
          meta.dataset.b174Sig = metaSig;
          const reg = parseRegionAndAuthorB175(p);
          const tStr = (typeof relTime === 'function' && ts) ? relTime(ts) : '';
          meta.innerHTML = '<span class="b174-reg-line">' + reg.html + (tStr ? ' · ' + escB175(tStr) : '') + '</span>';
        }
      });
    }
  }

  function patchDetailOriginAddressV110() {
    const detailScr = document.getElementById('screen-detail');
    if (!detailScr || detailScr.hidden) return;
    const st = getAppState();
    if (!st || !st.selectedPostId) return;
    const posts = getSortedPostsV110();
    const activePost = posts.find((p) => String(p.id) === String(st.selectedPostId));
    if (!activePost) return;
    const originCard = document.getElementById('v2-origin-card');
    const pill = originCard && originCard.querySelector('.v2-author-pill');
    if (!pill) return;
    const reg = parseRegionV110(activePost, () => patchDetailOriginAddressV110());
    const sig = String(activePost.id) + '|' + reg.regionText + '|' + reg.who;
    if (pill.dataset.b174Sig === sig) return;
    pill.dataset.b174Sig = sig;
    const nameNode = pill.querySelector('.v2-author-name') || Array.from(pill.children).find((ch) => !ch.classList.contains('v2-first-tag'));
    if (nameNode) {
      nameNode.innerHTML = '<span class="b174-reg-line">' + reg.html + '</span>';
    }
  }

  function analyzePostPatternAI_B175(post) {
    const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
    const textChunks = [String(post.content || ''), String(post.title || '')];
    if (Array.isArray(post.comments)) {
      post.comments.forEach((c) => {
        if (!c || c.isOppose || c.isOpposite || !isRecordLocalPatchV113(c, post)) return;
        if (c.text || c.content) textChunks.push(String(c.text || c.content));
        if (Array.isArray(c.replies)) {
          c.replies.forEach((r) => {
            if (r && !r.isOppose && !r.isOpposite && isRecordLocalPatchV113(r, post) && (r.text || r.content)) {
              textChunks.push(String(r.text || r.content));
            }
          });
        }
      });
    }
    const fullText = textChunks.join(' ').replace(/\s+/g, ' ').trim();

    const hoursSet = new Set();
    const baseHour = (typeof post.hour === 'number' && post.hour >= 0 && post.hour < 24) ? post.hour : null;
    if (baseHour !== null) hoursSet.add(baseHour);

    const normHr = (raw, period) => {
      let hr = parseInt(raw, 10);
      if (isNaN(hr) || hr < 0 || hr > 24) return null;
      if (hr === 24) hr = 0;
      if ((period === '오후' || period === '저녁' || period === '밤' || period === '야밤') && hr >= 1 && hr <= 11) hr += 12;
      else if ((period === '새벽' || period === '심야' || period === '자정') && hr === 12) hr = 0;
      return ((hr % 24) + 24) % 24;
    };

    const aiNotes = [];
    let stripped = fullText;

    const rangeRe = /(새벽|심야|아침|오전|낮|대낮|오후|저녁|밤|야밤)?\s*(\d{1,2})\s*시?\s*(?:~|-|에서|부터)\s*(새벽|심야|아침|오전|낮|대낮|오후|저녁|밤|야밤)?\s*(\d{1,2})\s*시/g;
    let rm;
    while ((rm = rangeRe.exec(fullText)) !== null) {
      const h1 = normHr(rm[2], rm[1] || '');
      const h2 = normHr(rm[4], rm[3] || rm[1] || '');
      if (h1 !== null && h2 !== null) {
        let cur = h1;
        for (let step = 0; step < 8; step++) {
          hoursSet.add(cur);
          if (cur === h2) break;
          cur = (cur + 1) % 24;
        }
        aiNotes.push(String(h1).padStart(2, '0') + '~' + String(h2).padStart(2, '0') + '시 구간');
      }
      stripped = stripped.replace(rm[0], ' ');
    }

    const singleRe = /(새벽|심야|아침|오전|낮|대낮|오후|저녁|밤|야밤)?\s*(\d{1,2})\s*시/g;
    let sm;
    while ((sm = singleRe.exec(stripped)) !== null) {
      const h = normHr(sm[2], sm[1] || '');
      if (h !== null) {
        if (h !== baseHour) aiNotes.push(String(h).padStart(2, '0') + '시 감지');
        hoursSet.add(h);
      }
      stripped = stripped.replace(sm[0], ' ');
    }

    const timeKeywords = [
      { re: /자정|한밤중|심야/, h: 0, tag: '심야(00시)' },
      { re: /새벽/, h: (baseHour !== null && baseHour <= 5) ? baseHour : 2, tag: '새벽(02시)' },
      { re: /이른\s*아침|아침|출근|등교/, h: 8, tag: '아침(08시)' },
      { re: /오전/, h: 10, tag: '오전(10시)' },
      { re: /점심|정오/, h: 12, tag: '점심(12시)' },
      { re: /대낮|한낮|낮에|낮에도|낮\s*시간|낮동안/, h: 14, tag: '낮(14시)' },
      { re: /오후/, h: 15, tag: '오후(15시)' },
      { re: /퇴근|저녁|초저녁/, h: 19, tag: '저녁(19시)' },
      { re: /야간|야밤|밤마다|밤에|밤에도|밤\s*시간|취침|잘\s*때|잠들/, h: 22, tag: '밤(22시)' }
    ];
    timeKeywords.forEach((tk) => {
      if (tk.re.test(stripped)) {
        if (!hoursSet.has(tk.h)) aiNotes.push(tk.tag);
        hoursSet.add(tk.h);
      }
    });

    if (/하루\s*종일|온종일|낮밤\s*없이|낮밤\s*가리지|시도때도/.test(fullText)) {
      [9, 14, 19, 22].forEach((h) => hoursSet.add(h));
      aiNotes.push('전시간대 발생');
    } else if (/장시간|몇\s*시간|오랫동안|계속\s*들|끊이지|멈추지/.test(fullText)) {
      const anchor = baseHour !== null ? baseHour : (hoursSet.size ? Array.from(hoursSet)[0] : 22);
      hoursSet.add((anchor + 1) % 24);
      hoursSet.add((anchor + 2) % 24);
      aiNotes.push('장시간 지속');
    } else if (/외에도|뿐만\s*아니라|때도|수시로/.test(fullText) && hoursSet.size === 1) {
      const anchor = Array.from(hoursSet)[0];
      hoursSet.add((anchor + 1) % 24);
      aiNotes.push('추가 시간대 감지');
    }

    if (hoursSet.size === 0) hoursSet.add(22);

    const daysSet = new Set();
    const combinedDayStr = String(post.day || '') + ' ' + fullText;

    if (/매일|맨날|날마다|하루도\s*빠짐|연일|매일같이/.test(combinedDayStr)) {
      [0, 1, 2, 3, 4, 5, 6].forEach((d) => daysSet.add(d));
      aiNotes.push('매일 반복');
    } else {
      if (/평일|주중|월~금/.test(combinedDayStr)) {
        [0, 1, 2, 3, 4].forEach((d) => daysSet.add(d));
        aiNotes.push('평일 반복');
      }
      if (/주말|토일|휴일|공휴일/.test(combinedDayStr)) {
        [5, 6].forEach((d) => daysSet.add(d));
        aiNotes.push('주말 반복');
      }
      DAYS.forEach((dName, idx) => {
        if (new RegExp(dName + '(?:요일|욜)').test(combinedDayStr)) {
          daysSet.add(idx);
          aiNotes.push(dName + '요일 감지');
        }
      });
    }

    const baseTs = Number(post.timestamp || post.createdAt) || Date.now();
    let offsetDays = 0;
    if (/어제/.test(String(post.day || ''))) offsetDays = -1;
    else if (/3~4일/.test(String(post.day || ''))) offsetDays = -3;
    const dt = new Date(baseTs + offsetDays * 86400000);
    const baseDayIdx = dt.getDay() === 0 ? 6 : dt.getDay() - 1;

    if (daysSet.size === 0) {
      if (/주\s*2~3회|주기적|반복적|수시로|자주|매번|격일|이틀에\s*한/.test(combinedDayStr)) {
        [baseDayIdx, (baseDayIdx + 2) % 7, (baseDayIdx + 4) % 7].forEach((d) => daysSet.add(d));
        aiNotes.push('주기적 반복');
      } else if (/며칠에\s*한\s*번/.test(combinedDayStr)) {
        [baseDayIdx, (baseDayIdx + 3) % 7].forEach((d) => daysSet.add(d));
        aiNotes.push('간헐적 반복');
      } else {
        daysSet.add(baseDayIdx);
      }
    }

    const dbInfo = getDbBadgeInfoB175(post);
    return {
      hours: Array.from(hoursSet).sort((a, b) => a - b),
      days: Array.from(daysSet).sort((a, b) => a - b),
      lv: dbInfo.lv,
      dbInfo,
      aiNotes: Array.from(new Set(aiNotes)).slice(0, 4)
    };
  }

  function matchRegionQueryB175(post, queryText) {
    const q = String(queryText || '').trim();
    if (!q) return true;
    const reg = parseRegionAndAuthorB175(post);
    const hay = [
      reg.sido, reg.sigungu, reg.dong,
      post.adminDong || '', post.dong || '', post.sigungu || '',
      post.bldgName || '', post.roadAddr || '', post.jibunAddr || '',
      post.category || '', post.content || ''
    ].join(' ');
    if (hay.includes(q)) return true;

    const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
    if (!tokens.length) return true;
    return tokens.every((tok) => {
      if (hay.includes(tok)) return true;
      if (tok.endsWith('동') && tok.length >= 3) {
        const stem = tok.slice(0, -1);
        if (new RegExp(stem + '[0-9]*동').test(hay)) return true;
      }
      return false;
    });
  }

  function openAreaNoisePatternB175(initialQuery) {
    ['modal-area-pattern-b158', 'modal-area-pattern-b169', B175_PATTERN_ID].forEach((id) => {
      const old = document.getElementById(id);
      if (old) old.remove();
    });

    const st = (typeof state !== 'undefined') ? state : null;
    const rawDong = (st && st.viewportDong && st.viewportDong !== '현위치' && st.viewportDong !== '내 동네') ? st.viewportDong : '';
    const defaultAddr = String(initialQuery || rawDong || '만수2동').trim();

    const overlay = document.createElement('div');
    overlay.id = B175_PATTERN_ID;
    overlay.className = 'hl60-sub-overlay';
    overlay.style.zIndex = '9989';
    overlay.innerHTML =
      '<div class="hl60-sub-head">' +
      '  <button type="button" class="hl60-sub-back" id="b174-pat-back">‹</button>' +
      '  <div class="hl60-sub-title">우리동네 소음패턴</div>' +
      '</div>' +
      '<div class="hl60-sub-body">' +
      '  <div class="hl60-addr-bar">' +
      '    <svg width="16" height="16" style="flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" stroke-width="2.3"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 1 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>' +
      '    <input type="text" size="1" class="hl60-addr-inp" id="b174-pat-inp" value="' + escB175(defaultAddr) + '" placeholder="동네명, 도로명 주소 또는 건물명 입력" />' +
      '    <button type="button" class="hl60-addr-go" id="b174-pat-go">조회</button>' +
      '  </div>' +
      '  <div id="b174-pat-map" class="hl60-pat-map"></div>' +
      '  <div class="hl60-hm-wrap">' +
      '    <div class="hl60-sec-head" style="margin-bottom:8px;"><div class="hl60-sec-title" style="font-size:14.5px;">주간(7일) · 24시간 소음 패턴 <span style="font-size:11px;font-weight:700;color:#1D4ED8;background:#EFF6FF;padding:2px 6px;border-radius:999px;margin-left:4px;">AI 분석</span></div><span class="hl60-meta">칸 터치 시 상세</span></div>' +
      '    <div id="b174-hm-grid"></div>' +
      '    <div class="hl60-hm-axis"><span>0시</span><span>6시</span><span>12시</span><span>18시</span><span>23시</span></div>' +
      '    <div class="hl60-hm-legend">' +
      '      <span><span class="hl60-hm-dot" style="background:#3B82F6;"></span>약함(58dB)</span>' +
      '      <span><span class="hl60-hm-dot" style="background:#F59E0B;"></span>주의(82dB)</span>' +
      '      <span><span class="hl60-hm-dot" style="background:#DC2626;"></span>심각(102dB)</span>' +
      '    </div>' +
      '  </div>' +
      '  <div id="b174-hm-detail" class="hl60-hm-detail">표시된 요일·시간 칸을 터치하면 해당 시간대의 소음 정보를 확인할 수 있습니다.</div>' +
      '</div>';

    document.body.appendChild(overlay);
    overlay.querySelector('#b174-pat-back').onclick = () => overlay.remove();

    const DAYS = ['월', '화', '수', '목', '금', '토', '일'];

    function renderPattern(queryText, isInitial) {
      const q = String(queryText || '').trim();
      const posts = getSortedPostsB175();
      const matched = posts.filter((p) => matchRegionQueryB175(p, q));
      const analyzed = matched.map((p) => ({ post: p, ai: analyzePostPatternAI_B175(p) }));

      const mapBox = overlay.querySelector('#b174-pat-map');
      if (mapBox && window.kakao && kakao.maps) {
        mapBox.innerHTML = '';
        let defLat = (st && (st.myLat || st.centerLat)) || 37.4563;
        let defLng = (st && (st.myLng || st.centerLng)) || 126.7318;
        if (matched.length && typeof matched[0].lat === 'number' && typeof matched[0].lng === 'number') {
          defLat = matched[0].lat;
          defLng = matched[0].lng;
        }
        const center = new kakao.maps.LatLng(defLat, defLng);
        const map = new kakao.maps.Map(mapBox, { center, level: 4 });

        const drawCircles = (cPos) => {
          map.setCenter(cPos);
          new kakao.maps.Marker({ map, position: cPos, title: q || '지정 위치' });
          analyzed
            .slice()
            .sort((a, b) => a.ai.lv - b.ai.lv)
            .forEach(({ post: p, ai }) => {
              if (typeof p.lat === 'number' && typeof p.lng === 'number') {
                new kakao.maps.Circle({
                  map,
                  center: new kakao.maps.LatLng(p.lat, p.lng),
                  radius: 36,
                  strokeWeight: 2,
                  strokeColor: ai.dbInfo.stroke,
                  strokeOpacity: 0.9,
                  fillColor: ai.dbInfo.fill,
                  fillOpacity: 0.34,
                  zIndex: ai.lv
                });
              }
            });
        };

        if (!isInitial && q && kakao.maps.services && kakao.maps.services.Geocoder) {
          new kakao.maps.services.Geocoder().addressSearch(q, (res, status) => {
            if (status === kakao.maps.services.Status.OK && res && res[0]) {
              drawCircles(new kakao.maps.LatLng(Number(res[0].y), Number(res[0].x)));
            } else if (kakao.maps.services.Places) {
              new kakao.maps.services.Places().keywordSearch(q, (data, st2) => {
                if (st2 === kakao.maps.services.Status.OK && data && data[0]) {
                  drawCircles(new kakao.maps.LatLng(Number(data[0].y), Number(data[0].x)));
                } else drawCircles(center);
              });
            } else drawCircles(center);
          });
        } else {
          drawCircles(center);
        }
      }

      const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ maxLv: 0, entries: [] })));
      const allNotes = new Set();

      analyzed.forEach((entry) => {
        entry.ai.aiNotes.forEach((n) => allNotes.add(n));
        entry.ai.days.forEach((dIdx) => {
          entry.ai.hours.forEach((h) => {
            const cell = grid[dIdx][h];
            if (entry.ai.lv > cell.maxLv) cell.maxLv = entry.ai.lv;
            if (!cell.entries.some((e) => e.post.id === entry.post.id)) {
              cell.entries.push(entry);
            }
          });
        });
      });

      const gridEl = overlay.querySelector('#b174-hm-grid');
      const detailEl = overlay.querySelector('#b174-hm-detail');
      gridEl.innerHTML = DAYS.map((dName, dIdx) => {
        const cells = grid[dIdx].map((c, h) =>
          '<div class="hl60-hm-cell ' + (c.maxLv > 0 ? 'lv' + c.maxLv : '') + '" data-d="' + dIdx + '" data-h="' + h + '"></div>'
        ).join('');
        return '<div class="hl60-hm-row"><div class="hl60-hm-day">' + dName + '</div>' + cells + '</div>';
      }).join('');

      if (matched.length === 0) {
        detailEl.innerHTML = '<strong>' + escB175(q || '선택 지역') + '</strong> 인근에 아직 등록된 소음 기록이 없습니다. 기록이 등록되면 요일·시간대별 패턴이 표시됩니다.';
      } else {
        const notesHtml = allNotes.size
          ? '<div class="b174-ai-tags">' + Array.from(allNotes).slice(0, 5).map((n) => '<span class="b174-ai-tag">AI · ' + escB175(n) + '</span>').join('') + '</div>'
          : '';
        detailEl.innerHTML =
          '<div><strong>' + escB175(q) + '</strong> 인근 총 <strong>' + matched.length + '건</strong>의 제보 내용과 댓글을 AI가 분석해 반영했습니다. 칸을 터치해 상세를 확인하세요.</div>' +
          notesHtml;
      }

      gridEl.querySelectorAll('.hl60-hm-cell.lv1, .hl60-hm-cell.lv2, .hl60-hm-cell.lv3').forEach((cellEl) => {
        cellEl.onclick = () => {
          gridEl.querySelectorAll('.hl60-hm-cell.selected').forEach((x) => x.classList.remove('selected'));
          cellEl.classList.add('selected');
          const dIdx = Number(cellEl.dataset.d);
          const h = Number(cellEl.dataset.h);
          const info = grid[dIdx][h];
          const topEntry = info.entries.slice().sort((a, b) => b.ai.lv - a.ai.lv)[0];
          const p = topEntry.post;
          const db = topEntry.ai.dbInfo;
          const reg = parseRegionAndAuthorB175(p);
          const tagsHtml = topEntry.ai.aiNotes.length
            ? '<div class="b174-ai-tags">' + topEntry.ai.aiNotes.map((n) => '<span class="b174-ai-tag">AI · ' + escB175(n) + '</span>').join('') + '</div>'
            : '';

          detailEl.innerHTML =
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px;">' +
            '  <strong style="color:#191F28;font-size:13.5px;">' + DAYS[dIdx] + '요일 ' + String(h).padStart(2, '0') + '시 (' + info.entries.length + '건)</strong>' +
            '  <span style="font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:' + db.bg + ';color:' + db.fg + ';">' + db.label + ' · ' + db.db + '</span>' +
            '</div>' +
            '<div style="margin-bottom:4px;"><span class="b174-reg-line">' + reg.html + '</span></div>' +
            '<div style="color:#333D4B;font-size:13px;line-height:1.48;">' + escB175(p.content || p.category || '소음 제보 기록') + '</div>' +
            tagsHtml +
            '<button type="button" class="b174-pat-go-detail" id="b174-pat-open-post">이 소음 현장 보기 ›</button>';

          const goPostBtn = detailEl.querySelector('#b174-pat-open-post');
          if (goPostBtn) {
            goPostBtn.onclick = () => {
              overlay.remove();
              document.body.classList.add('b175-detail-open');
              if (typeof openDetailV2 === 'function') openDetailV2(p.id);
            };
          }
        };
      });
    }

    const inp = overlay.querySelector('#b174-pat-inp');
    overlay.querySelector('#b174-pat-go').onclick = () => renderPattern((inp.value || '').trim(), false);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') renderPattern((inp.value || '').trim(), false);
    });
    renderPattern(defaultAddr, true);
  }

  /* =========================================================================
     0-15. 스플래시 5장 신 UI + 소음 분석 리포트 전면 재설계 (b176)
     ========================================================================= */
  const B176_STYLE_ID = 'b176-splash-analysis-styles';

  function escB176(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function injectStylesB176() {
    if (document.getElementById(B176_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = B176_STYLE_ID;
    style.textContent = [
      /* 1. 스플래시(온보딩) 5장 — 53데시벨 신 UI 전면 통일 */
      '#screen-splash, #splash-v115-root, #b174-instant-splash {',
      '  background: #F8FAFC !important;',
      '  font-family: "Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, sans-serif !important;',
      '}',
      '#splash-v115-root .sp15-topbar, #b174-instant-splash .bi74-top {',
      '  padding: calc(14px + env(safe-area-inset-top, 0px)) 20px 6px 20px !important;',
      '}',
      '#splash-v115-root .sp15-ver, #b174-instant-splash .bi74-ver {',
      '  font-size: 11px !important; font-weight: 600 !important; color: #1D4ED8 !important;',
      '  background: #EFF6FF !important; padding: 3px 9px !important; border-radius: 999px !important;',
      '}',
      '#splash-v115-root .sp15-skip, #b174-instant-splash .bi74-skip {',
      '  font-size: 14px !important; font-weight: 500 !important; color: #6B7684 !important;',
      '  letter-spacing: -0.02em !important;',
      '}',
      '#splash-v115-root .sp15-header, #b174-instant-splash .bi74-head {',
      '  padding: 10px 18px 6px 18px !important;',
      '}',
      '#splash-v115-root .sp15-sub, #b174-instant-splash .bi74-sub {',
      '  font-size: 13.5px !important; font-weight: 500 !important; color: #6B7684 !important;',
      '  letter-spacing: -0.02em !important; margin-bottom: 5px !important;',
      '}',
      '#splash-v115-root .sp15-title, #b174-instant-splash .bi74-title {',
      '  font-size: clamp(20px, 5.4vw, 22.5px) !important; font-weight: 700 !important;',
      '  color: #191F28 !important; letter-spacing: -0.03em !important; line-height: 1.3 !important;',
      '}',
      '#splash-v115-root .sp15-dots, #b174-instant-splash .bi74-dots {',
      '  gap: 6px !important; padding: 8px 0 12px 0 !important;',
      '}',
      '#splash-v115-root .sp15-dot, #b174-instant-splash .bi74-dot {',
      '  width: 6px !important; height: 6px !important; background: #DFE4EA !important;',
      '}',
      '#splash-v115-root .sp15-dot.active, #b174-instant-splash .bi74-dot.on {',
      '  width: 20px !important; background: #2563EB !important;',
      '}',
      '#splash-v115-root .sp15-brand-name, #b174-instant-splash .bi74-brand {',
      '  font-size: 20px !important; font-weight: 800 !important; color: #1D4ED8 !important;',
      '  letter-spacing: -0.03em !important; margin-bottom: 34px !important;',
      '}',
      '#splash-v115-root .sp15-who-wrap, #b174-instant-splash .bi74-who {',
      '  border-left: none !important; background: #FFFFFF !important;',
      '  border-radius: 16px !important; padding: 15px 16px !important;',
      '  box-shadow: 0 2px 14px rgba(15, 23, 42, 0.05) !important;',
      '}',
      '#splash-v115-root .sp15-who-badge, #b174-instant-splash .bi74-who-tag {',
      '  font-size: 11.5px !important; font-weight: 700 !important; color: #1D4ED8 !important;',
      '  background: #EFF6FF !important; padding: 4px 10px !important; margin-bottom: 9px !important;',
      '}',
      '#splash-v115-root .sp15-who-desc, #b174-instant-splash .bi74-who-desc {',
      '  font-size: 14px !important; font-weight: 400 !important; line-height: 1.62 !important;',
      '  color: #333D4B !important; letter-spacing: -0.02em !important; word-break: keep-all !important;',
      '}',
      '#splash-v115-root .sp15-who-desc b, #b174-instant-splash .bi74-who-desc b {',
      '  font-weight: 700 !important;',
      '}',
      '#splash-v115-root .sp15-cta-bar, #b174-instant-splash .bi74-cta {',
      '  position: relative !important; flex-shrink: 0 !important;',
      '  padding: 12px 20px max(20px, env(safe-area-inset-bottom)) 20px !important;',
      '  background: #F8FAFC !important;',
      '  gap: 8px !important;',
      '}',
      '#splash-v115-root .sp15-btn-prev {',
      '  flex: 0 0 74px !important; height: 50px !important; border-radius: 14px !important;',
      '  border: none !important; background: #EEF1F5 !important; color: #4E5968 !important;',
      '  font-size: 14.5px !important; font-weight: 600 !important; letter-spacing: -0.02em !important;',
      '  box-shadow: none !important;',
      '}',
      '#splash-v115-root .sp15-btn-prev:active { background: #E2E8F0 !important; }',
      '#splash-v115-root .sp15-btn-next, #b174-instant-splash .bi74-next {',
      '  height: 50px !important; border-radius: 14px !important; border: none !important;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  color: #FFFFFF !important; font-size: 15.5px !important; font-weight: 700 !important;',
      '  letter-spacing: -0.02em !important;',
      '  box-shadow: 0 6px 16px rgba(30, 58, 138, 0.22) !important;',
      '}',
      '#splash-v115-root .sp15-btn-next:active { transform: scale(0.985) !important; }',

      /* 2. 소음 정보 및 패턴 분석 모달 — 53데시벨 신 UI 전면 재설계 */
      '#modal-analysis-overlay {',
      '  background: rgba(15, 23, 42, 0.54) !important;',
      '  backdrop-filter: blur(3px) !important; -webkit-backdrop-filter: blur(3px) !important;',
      '  padding: 14px 12px !important; align-items: center !important; justify-content: center !important;',
      '}',
      '#modal-analysis-overlay .v2-analysis-panel {',
      '  width: 100% !important; max-width: 396px !important; max-height: 88dvh !important;',
      '  padding: 0 !important; border-radius: 22px !important; border: none !important;',
      '  background: #F2F4F6 !important; overflow: hidden !important;',
      '  display: flex !important; flex-direction: column !important; gap: 0 !important;',
      '  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.28) !important;',
      '  font-family: "Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, sans-serif !important;',
      '}',
      '#modal-analysis-overlay .v2-an-head {',
      '  flex-shrink: 0 !important; height: 52px !important; padding: 0 14px 0 18px !important;',
      '  background: #FFFFFF !important; border-bottom: 1px solid #EEF1F4 !important;',
      '  display: flex !important; align-items: center !important; justify-content: space-between !important;',
      '}',
      '#modal-analysis-overlay .v2-an-head h3 {',
      '  font-size: 16px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  letter-spacing: -0.03em !important; margin: 0 !important; white-space: nowrap !important;',
      '}',
      '#modal-analysis-overlay #btn-close-analysis-overlay {',
      '  width: 34px !important; height: 34px !important; padding: 0 !important;',
      '  border: none !important; border-radius: 999px !important; background: #F2F4F6 !important;',
      '  color: #4E5968 !important; font-size: 18px !important; font-weight: 500 !important;',
      '  display: inline-flex !important; align-items: center !important; justify-content: center !important;',
      '}',
      '#modal-analysis-overlay #v2-analysis-content {',
      '  flex: 1 1 auto !important; min-height: 0 !important; overflow-y: auto !important;',
      '  -webkit-overflow-scrolling: touch !important; padding: 12px 12px 16px 12px !important;',
      '  display: flex !important; flex-direction: column !important; gap: 10px !important;',
      '  box-sizing: border-box !important;',
      '}',

      '.b176-card {',
      '  background: #FFFFFF; border-radius: 16px; padding: 13px 14px;',
      '  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04); box-sizing: border-box;',
      '}',
      '.b176-sum-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; }',
      '.b176-sum-left { display: flex; align-items: center; gap: 5px; min-width: 0; flex-wrap: nowrap; }',
      '.b176-space-pill { font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 6px; white-space: nowrap; flex-shrink: 0; }',
      '.b176-space-pill.in { background: #EFF6FF; color: #1D4ED8; }',
      '.b176-space-pill.out { background: #FFF7ED; color: #C2410C; }',
      '.b176-cat-name { font-size: 15px; font-weight: 700; color: #191F28; letter-spacing: -0.03em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.b176-db-pill { font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 999px; white-space: nowrap; flex-shrink: 0; }',
      '.b176-st-pill { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }',
      '.b176-st-dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; }',
      '.b176-kw-row {',
      '  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;',
      '  font-size: 12px; color: #4E5968; background: #F8FAFC; border-radius: 10px;',
      '  padding: 7px 10px; margin-bottom: 10px; line-height: 1.4; word-break: keep-all;',
      '}',
      '.b176-kw-tag { font-weight: 700; color: #1D4ED8; background: #EFF6FF; padding: 1px 7px; border-radius: 999px; font-size: 11.5px; }',
      '.b176-kv-list { display: flex; flex-direction: column; gap: 6px; }',
      '.b176-kv-row { display: flex; align-items: baseline; gap: 10px; font-size: 12.5px; line-height: 1.45; }',
      '.b176-kv-k { flex: 0 0 38px; font-weight: 600; color: #8B95A1; white-space: nowrap; }',
      '.b176-kv-v { flex: 1; min-width: 0; font-weight: 500; color: #191F28; word-break: keep-all; letter-spacing: -0.02em; }',
      '.b176-kv-v.muted { color: #6B7684; font-size: 12px; }',

      '.b176-nri-card {',
      '  background: linear-gradient(155deg, #132347 0%, #1E3A8A 100%);',
      '  border-radius: 16px; padding: 13px 14px; color: #FFFFFF; box-sizing: border-box;',
      '}',
      '.b176-nri-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 10px; }',
      '.b176-nri-ttl { font-size: 13.5px; font-weight: 700; color: #FFFFFF; letter-spacing: -0.02em; white-space: nowrap; }',
      '.b176-nri-st { font-size: 11px; font-weight: 600; color: #DBEAFE; background: rgba(255,255,255,0.14); padding: 3px 9px; border-radius: 999px; white-space: nowrap; }',
      '.b176-nri-score-box { background: rgba(255,255,255,0.08); border-radius: 12px; padding: 10px 11px; margin-bottom: 9px; }',
      '.b176-nri-score-row { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; margin-bottom: 8px; }',
      '.b176-nri-num-wrap { display: flex; align-items: center; gap: 7px; }',
      '.b176-nri-num { font-size: 24px; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }',
      '.b176-nri-stage { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }',
      '.b176-nri-max { font-size: 11px; color: #93C5FD; font-weight: 500; white-space: nowrap; }',
      '.b176-nri-bar { position: relative; height: 6px; border-radius: 999px; background: linear-gradient(90deg, #64748B 0%, #64748B 39%, #F59E0B 40%, #F59E0B 69%, #3B82F6 70%, #3B82F6 100%); margin-bottom: 5px; }',
      '.b176-nri-pin { position: absolute; top: 50%; transform: translate(-50%, -50%); width: 12px; height: 12px; border-radius: 50%; background: #FFFFFF; box-shadow: 0 0 6px rgba(255,255,255,0.8); }',
      '.b176-nri-ticks { display: flex; justify-content: space-between; font-size: 10.5px; color: #94A3B8; font-weight: 500; }',
      '.b176-nri-grid4 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 9px; }',
      '.b176-nri-m { display: flex; justify-content: space-between; align-items: center; background: rgba(255,255,255,0.08); border-radius: 9px; padding: 6px 10px; font-size: 12px; }',
      '.b176-nri-m span:first-child { color: #CBD5E1; font-weight: 400; }',
      '.b176-nri-m span:last-child { color: #FFFFFF; font-weight: 700; font-variant-numeric: tabular-nums; }',
      '.b176-nri-live { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; margin-bottom: 8px; }',
      '.b176-nri-lv { background: rgba(15,23,42,0.34); border-radius: 9px; padding: 6px 2px; text-align: center; }',
      '.b176-nri-lv-k { font-size: 10.5px; color: #CBD5E1; margin-bottom: 2px; }',
      '.b176-nri-lv-v { font-size: 13px; font-weight: 700; color: #FFFFFF; font-variant-numeric: tabular-nums; }',
      '.b176-nri-cite { font-size: 10.5px; color: #93C5FD; opacity: 0.88; line-height: 1.4; text-align: center; letter-spacing: -0.02em; }',

      '.b176-pat-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; }',
      '.b176-pat-ttl { font-size: 14px; font-weight: 700; color: #191F28; letter-spacing: -0.02em; }',
      '.b176-pat-cnt { font-size: 11px; font-weight: 700; color: #1D4ED8; background: #EFF6FF; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }',
      '.b176-pat-peak { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #F8FAFC; border-radius: 10px; padding: 7px 10px; margin-bottom: 8px; font-size: 12px; }',
      '.b176-pat-peak-k { color: #6B7684; font-weight: 500; white-space: nowrap; }',
      '.b176-pat-peak-v { color: #DC2626; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.b176-pat-bars { display: grid; grid-template-columns: repeat(24, 1fr); align-items: end; gap: 2px; height: 64px; padding: 6px 4px 4px; background: #F8FAFC; border-radius: 10px; box-sizing: border-box; }',
      '.b176-pat-col { height: 100%; display: flex; flex-direction: column-reverse; align-items: stretch; justify-content: flex-start; gap: 2px; }',
      '.b176-pat-empty { width: 100%; height: 2.5px; border-radius: 2px; background: #E2E8F0; flex-shrink: 0; }',
      '.b176-pat-cell { width: 100%; border-radius: 2px; flex-shrink: 0; }',
      '.b176-pat-cell.lv3 { background: #DC2626; }',
      '.b176-pat-cell.lv2 { background: #F59E0B; }',
      '.b176-pat-cell.lv1 { background: #2563EB; }',
      '.b176-pat-axis { display: flex; justify-content: space-between; font-size: 10.5px; color: #8B95A1; margin-top: 4px; padding: 0 2px; }',
      '.b176-pat-leg { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 6px; font-size: 10.5px; color: #6B7684; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function getSelectedPostB176() {
    try {
      if (typeof state !== 'undefined' && Array.isArray(state.posts) && state.selectedPostId) {
        return state.posts.find((p) => String(p.id) === String(state.selectedPostId)) || null;
      }
    } catch (e) {}
    return null;
  }

  function formatKoreanDateB176(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '';
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + days[d.getDay()] + ')';
  }

  function formatHourB176(h) {
    const hr = ((Number(h) % 24) + 24) % 24;
    const p2 = String(hr).padStart(2, '0');
    if (hr <= 5) return '새벽 ' + p2 + '시';
    if (hr <= 11) return '오전 ' + p2 + '시';
    if (hr <= 17) return '오후 ' + p2 + '시';
    if (hr <= 21) return '저녁 ' + p2 + '시';
    return '심야 ' + p2 + '시';
  }

  function getNriStageB176(score) {
    if (score >= 90) return { label: '임계치 도달', fg: '#93C5FD', bg: 'rgba(59,130,246,0.28)' };
    if (score >= 70) return { label: '높음 · 검증중', fg: '#93C5FD', bg: 'rgba(59,130,246,0.22)' };
    if (score >= 40) return { label: '주의 단계', fg: '#FCD34D', bg: 'rgba(245,158,11,0.24)' };
    return { label: '초기 기록', fg: '#CBD5E1', bg: 'rgba(148,163,184,0.24)' };
  }

  function buildCompact24hB176(post) {
    const stacks = Array.from({ length: 24 }, () => []);
    const baseLv = Number(post && post.whoLevel) || 2;
    const mainH = (post && typeof post.hour === 'number' && post.hour >= 0 && post.hour < 24) ? post.hour : 22;
    stacks[mainH].push(baseLv >= 3 ? 3 : (baseLv === 1 ? 1 : 2));

    const extractH = (txt) => {
      const m = String(txt || '').match(/(새벽|심야|오전|아침|오후|낮|저녁|밤)?\s*(\d{1,2})\s*시/);
      if (m) {
        let h = parseInt(m[2], 10);
        if ((m[1] === '오후' || m[1] === '저녁' || m[1] === '밤') && h >= 1 && h <= 11) h += 12;
        if ((m[1] === '새벽' || m[1] === '심야') && h === 12) h = 0;
        if (h >= 0 && h < 24) return h;
      }
      if (/아침|출근/.test(txt)) return 8;
      if (/낮|점심|오후/.test(txt)) return 14;
      if (/저녁|퇴근/.test(txt)) return 19;
      if (/밤|야간/.test(txt)) return 22;
      return mainH;
    };

    if (post && Array.isArray(post.comments)) {
      post.comments.forEach((c) => {
        if (!c || c.isOppose || c.isOpposite || !isRecordLocalPatchV113(c, post)) return;
        const txt = String(c.text || c.content || '');
        const h = extractH(txt);
        const lv = /극심|고통|쇳덩이|굉음|미치|수면/.test(txt) ? 3 : (/심하|시끄|불편|반복|쿵/.test(txt) ? 2 : 1);
        stacks[h].push(lv);
      });
    }

    let total = 0, peakH = mainH, peakCnt = 0;
    for (let h = 0; h < 24; h++) {
      stacks[h].sort((a, b) => b - a);
      total += stacks[h].length;
      if (stacks[h].length > peakCnt) {
        peakCnt = stacks[h].length;
        peakH = h;
      }
    }
    const maxS = Math.max(4, peakCnt);
    const cellH = Math.min(11, Math.max(4, Math.floor((52 - (maxS - 1) * 2) / maxS)));
    const colsHtml = stacks.map((arr, h) => {
      if (!arr.length) return '<div class="b176-pat-col" title="' + h + '시: 0건"><div class="b176-pat-empty"></div></div>';
      const cells = arr.map((lv) => '<div class="b176-pat-cell lv' + lv + '" style="height:' + cellH + 'px;"></div>').join('');
      return '<div class="b176-pat-col" title="' + h + '시: ' + arr.length + '건">' + cells + '</div>';
    }).join('');

    const dayPrefix = (post && post.day) ? (post.day + ' · ') : '';
    return {
      total,
      peakLabel: dayPrefix + formatHourB176(peakH) + ' (' + peakCnt + '건)',
      colsHtml
    };
  }

  function patchAnalysisModalB176() {
    const modal = document.getElementById('modal-analysis-overlay');
    if (!modal || modal.hidden) return;

    const headH3 = modal.querySelector('.v2-an-head h3');
    if (headH3 && headH3.textContent !== '소음 분석 리포트') {
      headH3.textContent = '소음 분석 리포트';
    }
    const closeBtn = document.getElementById('btn-close-analysis-overlay');
    if (closeBtn && closeBtn.textContent.trim() !== '×') {
      closeBtn.textContent = '×';
      closeBtn.setAttribute('aria-label', '닫기');
    }

    const content = document.getElementById('v2-analysis-content');
    if (!content || content.querySelector('#b176-an-root')) return;

    const post = getSelectedPostB176();
    const rawText = (content.textContent || '').replace(/\s+/g, ' ').trim();
    if (!rawText && !post) return;

    const pick = (re, fb) => {
      const m = rawText.match(re);
      return m ? m[1] : fb;
    };

    const isOut = post ? post.space === 'outdoor' : false;
    const catName = (post && post.category) || '생활소음';
    const lv = Number(post && post.whoLevel) || 2;
    const dbMeta = lv >= 3
      ? { db: '102dB', desc: '열차 통과 수준 · 즉각 고통', bg: '#FEF2F2', fg: '#DC2626' }
      : (lv === 1
        ? { db: '58dB', desc: '대화 수준 · 휴식 방해', bg: '#EFF6FF', fg: '#1D4ED8' }
        : { db: '82dB', desc: '청소기 수준 · 매우 시끄러움', bg: '#FFF7ED', fg: '#C2410C' });

    const stInfo = (post && post.status === 'resolved')
      ? { label: '해결됨', color: '#16A34A' }
      : ((post && post.status === 'chronic')
        ? { label: '만성·재발', color: '#334155' }
        : { label: '발생 중', color: '#DC2626' });

    let kw = pick(/추출\s*키워드\s*[:：]\s*([^\s·•]+)/, '');
    if (!kw && post && typeof extractAutoPinKeyword === 'function') {
      try { kw = extractAutoPinKeyword(post); } catch (e) {}
    }

    const dong = (post && (post.adminDong || post.dong)) || pick(/위치\s*확인\s*[·•]\s*([^\s]+)/, '') || '';
    const bldg = (post && post.bldgName) || '';
    const floorTxt = (post && post.space === 'indoor')
      ? (post.floor && Number(post.floor) > 0 ? (post.floor + '층') : '층수 미상')
      : '실외·도로';
    const locSummary = [dong, bldg, floorTxt].filter(Boolean).join(' · ') || '위치 확인됨';

    const jibun = (post && (post.jibunAddr || post.roadAddr)) || pick(/\[지번\]\s*([^발생]+)/, '').trim();
    const dateStr = (post && post.timestamp) ? formatKoreanDateB176(post.timestamp) : '';
    const freqStr = (post && post.day) || '';
    const hrStr = (post && typeof post.hour === 'number') ? formatHourB176(post.hour) : '';
    const whenSummary = [dateStr, freqStr, hrStr].filter(Boolean).join(' · ');

    const bldgRefRaw = pick(/건물\s*참고\s*[:：]\s*([^신뢰]+)/, '').trim();
    const bldgRefClean = bldgRefRaw.replace(/철근콘크리트구조/g, '철근콘크리트').replace(/\s+/g, ' ').trim();

    let liveM = null;
    try {
      if (post && typeof computePostMetrics === 'function') liveM = computePostMetrics(post);
    } catch (e) {}

    // 제보자 본인 전용 상태 변경 박스(.onair-lamp-group) 보존
    let statusEditorElHtml = '';
    const statusLampGroup = content.querySelector('.onair-lamp-group');
    if (statusLampGroup) {
      const statusCard = statusLampGroup.closest('.v2-an-card');
      if (statusCard) statusEditorElHtml = statusCard.outerHTML;
    }

    const scoreNum = liveM && typeof liveM.nri === 'number'
      ? Math.min(100, Math.max(0, liveM.nri))
      : Math.min(100, Math.max(0, parseInt(pick(/신뢰지수[^\d]{0,16}(\d+)\s*(?:점|%)/, '0'), 10) || 0));
    const nriStatus = pick(/(이웃 참여 모집 중|변호사 법률대응 진행 중|변호사 수임 가능 단계|법적대응 찬성 모집 중|임계치 달성|임계치 근접|수임 완료|검증 진행 중)/, '이웃 참여 모집 중');
    const vShock = liveM && typeof liveM.sPhys === 'number' ? String(liveM.sPhys) : pick(/(?:충격[·.\s]*진동|음압위해)\s*(\d+)/, '0');
    const vNight = liveM && typeof liveM.sNight === 'number' ? String(liveM.sNight) : pick(/(?:심야교란|시간가중)\s*(\d+)/, '0');
    const vRepeat = liveM && typeof liveM.sRep === 'number' ? String(liveM.sRep) : pick(/반복성\s*(\d+)/, '0');
    const vNeighbor = liveM && typeof liveM.sPeer === 'number' ? String(liveM.sPeer) : pick(/이웃검증\s*(\d+)/, '0');
    const cntPart = liveM && typeof liveM.uniqueCnt === 'number' ? String(liveM.uniqueCnt) : pick(/참여\s*(\d+)\s*명/, '0');
    const cntEmp = liveM && typeof liveM.empCount === 'number' ? String(liveM.empCount) : pick(/공감\s*(\d+)\s*명/, String((post && post.empathyCount) || 0));
    const cntCmt = pick(/댓글\s*(\d+)\s*건/, String((post && Array.isArray(post.comments) ? post.comments.length : 0)));
    const pctLegal = liveM && typeof liveM.lawyerAgreeRate === 'number' ? (liveM.lawyerAgreeRate + '%') : pick(/법적\s*(?:대응\s*)?찬성\s*(\d+%)/, '0%');

    const stage = getNriStageB176(scoreNum);
    const pinLeft = Math.max(4, Math.min(96, scoreNum));
    const pat = buildCompact24hB176(post);

    content.innerHTML =
      '<div id="b176-an-root" data-nri-redesigned-v12="1" style="display:flex;flex-direction:column;gap:10px;">' +
      '  <div class="b176-card">' +
      '    <div class="b176-sum-top">' +
      '      <div class="b176-sum-left">' +
      '        <span class="b176-space-pill ' + (isOut ? 'out' : 'in') + '">' + (isOut ? '실외' : '실내') + '</span>' +
      '        <span class="b176-cat-name">' + escB176(catName) + '</span>' +
      '        <span class="b176-db-pill" style="background:' + dbMeta.bg + ';color:' + dbMeta.fg + ';">' + dbMeta.db + '</span>' +
      '      </div>' +
      '      <span class="b176-st-pill" style="color:' + stInfo.color + ';"><span class="b176-st-dot" style="background:' + stInfo.color + ';"></span>' + stInfo.label + '</span>' +
      '    </div>' +
      '    <div class="b176-kw-row">' +
      (kw ? '      <span class="b176-kw-tag">#' + escB176(kw) + '</span>' : '') +
      '      <span>' + escB176(dbMeta.desc) + '</span>' +
      '    </div>' +
      '    <div class="b176-kv-list">' +
      '      <div class="b176-kv-row"><span class="b176-kv-k">위치</span><span class="b176-kv-v">' + escB176(locSummary) + (post && post.space === 'indoor' ? ' <span style="color:#8B95A1;font-size:11px;">(호수 비공개)</span>' : '') + '</span></div>' +
      (jibun ? '      <div class="b176-kv-row"><span class="b176-kv-k">주소</span><span class="b176-kv-v muted">' + escB176(jibun) + '</span></div>' : '') +
      (whenSummary ? '      <div class="b176-kv-row"><span class="b176-kv-k">발생</span><span class="b176-kv-v">' + escB176(whenSummary) + '</span></div>' : '') +
      (bldgRefClean ? '      <div class="b176-kv-row"><span class="b176-kv-k">건물</span><span class="b176-kv-v muted">' + escB176(bldgRefClean) + '</span></div>' : '') +
      '    </div>' +
      '  </div>' +

      '  <div class="b176-nri-card">' +
      '    <div class="b176-nri-top">' +
      '      <span class="b176-nri-ttl">신뢰지수 (NRI)</span>' +
      '      <span class="b176-nri-st">' + escB176(nriStatus) + '</span>' +
      '    </div>' +
      '    <div class="b176-nri-score-box">' +
      '      <div class="b176-nri-score-row">' +
      '        <div class="b176-nri-num-wrap">' +
      '          <span class="b176-nri-num" style="color:' + stage.fg + ';">' + scoreNum + '<span style="font-size:13px;font-weight:600;margin-left:1px;">점</span></span>' +
      '          <span class="b176-nri-stage" style="color:' + stage.fg + ';background:' + stage.bg + ';">' + stage.label + '</span>' +
      '        </div>' +
      '        <span class="b176-nri-max">' + (dong ? escB176(dong) + ' · ' : '') + '100점 만점</span>' +
      '      </div>' +
      '      <div class="b176-nri-bar"><div class="b176-nri-pin" style="left:' + pinLeft + '%;border:2.5px solid ' + stage.fg + ';"></div></div>' +
      '      <div class="b176-nri-ticks"><span>0 초기</span><span>40 주의</span><span>70 높음</span><span style="color:#93C5FD;">90+ 임계</span></div>' +
      '    </div>' +
      '    <div class="b176-nri-grid4">' +
      '      <div class="b176-nri-m"><span>충격·진동</span><span>' + escB176(vShock) + '</span></div>' +
      '      <div class="b176-nri-m"><span>심야교란</span><span>' + escB176(vNight) + '</span></div>' +
      '      <div class="b176-nri-m"><span>반복성</span><span>' + escB176(vRepeat) + '</span></div>' +
      '      <div class="b176-nri-m"><span>이웃검증</span><span>' + escB176(vNeighbor) + '</span></div>' +
      '    </div>' +
      '    <div class="b176-nri-live">' +
      '      <div class="b176-nri-lv"><div class="b176-nri-lv-k">참여</div><div class="b176-nri-lv-v">' + escB176(cntPart) + '명</div></div>' +
      '      <div class="b176-nri-lv"><div class="b176-nri-lv-k">들었어요</div><div class="b176-nri-lv-v">' + escB176((liveM && typeof liveM.localEmpCount === 'number') ? String(liveM.localEmpCount) : cntEmp) + '명</div></div>' +
      '      <div class="b176-nri-lv"><div class="b176-nri-lv-k">증언댓글</div><div class="b176-nri-lv-v">' + escB176((liveM && typeof liveM.localWitnessCmts === 'number') ? String(liveM.localWitnessCmts) : cntCmt) + '건</div></div>' +
      '      <div class="b176-nri-lv"><div class="b176-nri-lv-k">법적찬성</div><div class="b176-nri-lv-v" style="color:#93C5FD;">' + escB176(pctLegal) + '</div></div>' +
      '    </div>' +
      ((liveM && liveM.supportEmpCount > 0) ? ('    <div style="margin-top:8px;padding:7px 10px;border-radius:9px;background:rgba(255,255,255,0.08);font-size:11.5px;color:#BFDBFE;font-weight:600;">💙 전국 함께합니다 ' + liveM.supportEmpCount + '명 (심리적 지지 · NRI 0점 분리)</div>') : '') +
      ((liveM && liveM.oppAnalysis && liveM.oppAnalysis.summaryLabel) ? ('    <div style="margin-top:6px;padding:7px 10px;border-radius:9px;background:rgba(255,255,255,0.09);font-size:11.5px;color:' + (liveM.oppAnalysis.rebuttedCount > 0 ? '#86EFAC' : '#FDE68A') + ';font-weight:700;">⚖️ 반대의견 AI: ' + escB176(liveM.oppAnalysis.summaryLabel) + '</div>') : '') +
      '    <div class="b176-nri-cite">산출 기준: WHO 53dB 야간 · ISO 1996-1 충격보정 · 타지역 0점 분리</div>' +
      '  </div>' +

      '  <div class="b176-card">' +
      '    <div class="b176-pat-head">' +
      '      <span class="b176-pat-ttl">24시간 소음 발생 패턴</span>' +
      '      <span class="b176-pat-cnt">누적 ' + pat.total + '건</span>' +
      '    </div>' +
      '    <div class="b176-pat-peak">' +
      '      <span class="b176-pat-peak-k">최다 집중 시간</span>' +
      '      <span class="b176-pat-peak-v">' + escB176(pat.peakLabel) + '</span>' +
      '    </div>' +
      '    <div class="b176-pat-bars">' + pat.colsHtml + '</div>' +
      '    <div class="b176-pat-axis"><span>0시</span><span>6시</span><span>12시</span><span>18시</span><span>23시</span></div>' +
      '    <div class="b176-pat-leg">' +
      '      <span>제보·댓글 분석 기준</span>' +
      '      <span><i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#DC2626;margin-right:3px;"></i>심각 <i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#F59E0B;margin:0 3px 0 6px;"></i>주의 <i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#2563EB;margin:0 3px 0 6px;"></i>일반</span>' +
      '    </div>' +
      '  </div>' +
      statusEditorElHtml +
      '</div>';

    content.scrollTop = 0;
  }

  /* =========================================================================
     0-16. 잔여 구형 버튼·상세화면·공용 CTA 신 UI 통일 (b177)
     ========================================================================= */
  const B177_STYLE_ID = 'b177-buttons-unify-styles';

  function injectStylesB177() {
    if (document.getElementById(B177_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = B177_STYLE_ID;
    style.textContent = [
      /* 1) 전국 소음 제보(#b166-cat-feed) 버튼 & 활성 칩 통일 */
      '#b166-cat-feed .b166-write-btn, #b166-cat-feed button[class*="write"] {',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  border: none !important; border-radius: 999px !important;',
      '  font-weight: 700 !important; letter-spacing: -0.02em !important;',
      '  box-shadow: 0 3px 10px rgba(30, 58, 138, 0.22) !important;',
      '}',
      '#b166-cat-feed .b166-chip.active, #b166-cat-feed button.active {',
      '  background: #1D4ED8 !important; border-color: #1D4ED8 !important; color: #FFFFFF !important;',
      '  font-weight: 700 !important; box-shadow: 0 3px 10px rgba(29, 78, 216, 0.22) !important;',
      '}',

      /* 2) 소음 상세 화면(#screen-detail) 상단바 버튼 통일 */
      '#screen-detail .flat-topbar {',
      '  height: calc(56px + var(--safe-top)) !important; padding: var(--safe-top) 14px 0 !important;',
      '  background: #FFFFFF !important; border-bottom: 1px solid #F2F4F6 !important;',
      '}',
      '#screen-detail #detail-topbar-title {',
      '  font-size: 16.5px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  letter-spacing: -0.03em !important;',
      '}',
      '#screen-detail #btn-close-detail {',
      '  height: 34px !important; padding: 0 11px 0 8px !important; border-radius: 999px !important;',
      '  background: #F2F4F6 !important; color: #333D4B !important; border: none !important;',
      '  font-size: 13px !important; font-weight: 600 !important; gap: 3px !important;',
      '  letter-spacing: -0.02em !important;',
      '}',
      '#screen-detail #btn-close-detail:active { background: #E5E8EB !important; }',
      '#screen-detail #btn-detail-112 {',
      '  height: 32px !important; padding: 0 11px !important; border-radius: 999px !important;',
      '  background: #FEF2F2 !important; color: #DC2626 !important; border: none !important;',
      '  font-size: 12.5px !important; font-weight: 700 !important; gap: 5px !important;',
      '}',
      '#screen-detail #btn-detail-more {',
      '  width: 32px !important; height: 32px !important; border-radius: 999px !important;',
      '  color: #6B7684 !important;',
      '}',

      /* 3) 소음 상세 1줄 요약 바 & '82dB 분석' 구형 네온 버튼 → 신 UI 모던 필 버튼 */
      '@keyframes b177SubtlePulse {',
      '  0%, 100% { box-shadow: 0 3px 10px rgba(234, 88, 12, 0.22); }',
      '  50% { box-shadow: 0 3px 14px rgba(234, 88, 12, 0.36); }',
      '}',
      '@keyframes b177SubtlePulseRed {',
      '  0%, 100% { box-shadow: 0 3px 10px rgba(220, 38, 38, 0.24); }',
      '  50% { box-shadow: 0 3px 14px rgba(220, 38, 38, 0.40); }',
      '}',
      '@keyframes b177SubtlePulseBlue {',
      '  0%, 100% { box-shadow: 0 3px 10px rgba(37, 99, 235, 0.20); }',
      '  50% { box-shadow: 0 3px 14px rgba(37, 99, 235, 0.34); }',
      '}',
      '#screen-detail .v2-oneline-bar {',
      '  padding: 13px 16px !important; background: #FFFFFF !important;',
      '  border-bottom: 1px solid #F2F4F6 !important;',
      '}',
      '#screen-detail .v2-ol-cat {',
      '  font-size: 17px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  letter-spacing: -0.03em !important;',
      '}',
      '#screen-detail .v2-ol-loc {',
      '  font-size: 14px !important; font-weight: 500 !important; color: #4E5968 !important;',
      '  letter-spacing: -0.02em !important;',
      '}',
      '#screen-detail #btn-open-analysis-overlay {',
      '  height: 30px !important; padding: 0 8px 0 11px !important; border-radius: 999px !important;',
      '  font-size: 13px !important; font-weight: 700 !important; gap: 5px !important;',
      '  letter-spacing: -0.02em !important; transform: none !important;',
      '}',
      '#screen-detail #btn-open-analysis-overlay.lv-1 {',
      '  background: linear-gradient(135deg, #2563EB 0%, #3B82F6 100%) !important;',
      '  animation: b177SubtlePulseBlue 2.4s infinite ease-in-out !important;',
      '}',
      '#screen-detail #btn-open-analysis-overlay.lv-2 {',
      '  background: linear-gradient(135deg, #EA580C 0%, #F97316 100%) !important;',
      '  animation: b177SubtlePulse 2.2s infinite ease-in-out !important;',
      '}',
      '#screen-detail #btn-open-analysis-overlay.lv-3 {',
      '  background: linear-gradient(135deg, #DC2626 0%, #EF4444 100%) !important;',
      '  animation: b177SubtlePulseRed 2.0s infinite ease-in-out !important;',
      '}',
      '#screen-detail #btn-open-analysis-overlay .v2-db-hint {',
      '  background: rgba(255, 255, 255, 0.22) !important; color: #FFFFFF !important;',
      '  font-size: 11px !important; font-weight: 600 !important; padding: 2px 7px !important;',
      '  border-radius: 999px !important;',
      '}',

      /* 4) 소음 상세 게이지·본문·공감/법적대응 버튼 정돈 */
      '#screen-detail .v2-gauge-strip {',
      '  background: #FFF7F8 !important; padding: 11px 16px !important;',
      '  border-bottom: 8px solid #F2F4F6 !important;',
      '}',
      '#screen-detail .v2-gauge-strip.ready { background: #F0F6FF !important; }',
      '#screen-detail .v2-gauge-scope-pill {',
      '  border-radius: 999px !important; font-size: 11.5px !important; font-weight: 700 !important;',
      '  padding: 3px 9px !important;',
      '}',
      '#screen-detail .v2-gauge-pct-pill { font-size: 12.5px !important; font-weight: 700 !important; }',
      '#screen-detail .v2-gauge-sub-text { font-size: 13px !important; font-weight: 600 !important; color: #333D4B !important; }',
      '#screen-detail .v2-origin-card { padding: 16px 16px 14px !important; }',
      '#screen-detail .v2-first-tag {',
      '  background: #EFF6FF !important; color: #1D4ED8 !important;',
      '  font-size: 11px !important; font-weight: 700 !important; padding: 3px 8px !important; border-radius: 6px !important;',
      '}',
      '#screen-detail .v2-origin-body {',
      '  font-size: 15px !important; font-weight: 400 !important; color: #191F28 !important; line-height: 1.6 !important;',
      '}',
      '#screen-detail .v2-engage-bar {',
      '  padding: 12px 16px 15px !important; gap: 9px !important;',
      '  border-bottom: 8px solid #F2F4F6 !important;',
      '}',
      '#screen-detail #btn-v2-empathy {',
      '  height: 46px !important; border-radius: 13px !important;',
      '  background: #F2F4F6 !important; color: #191F28 !important; border: none !important;',
      '  font-size: 14px !important; font-weight: 700 !important; letter-spacing: -0.02em !important;',
      '}',
      '#screen-detail #btn-v2-empathy.active {',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  color: #FFFFFF !important; box-shadow: 0 4px 12px rgba(30, 58, 138, 0.22) !important;',
      '}',
      '#screen-detail #btn-v2-lawyer {',
      '  height: 46px !important; border-radius: 13px !important;',
      '  background: #FFF1F2 !important; color: #DC2626 !important; border: none !important;',
      '  font-size: 14px !important; font-weight: 700 !important; letter-spacing: -0.02em !important;',
      '}',
      '#screen-detail #btn-v2-lawyer.active {',
      '  background: linear-gradient(135deg, #BE123C 0%, #E11D48 100%) !important;',
      '  color: #FFFFFF !important; box-shadow: 0 4px 12px rgba(225, 29, 72, 0.24) !important;',
      '}',

      /* 5) 하단 댓글 입력창 & 구형 [반대의견] / [등록] 버튼 → 신 UI 통일 */
      '#screen-detail .v2-composer-shell {',
      '  background: #FFFFFF !important; border-top: 1px solid #EEF1F4 !important;',
      '  box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.05) !important;',
      '}',
      '#screen-detail .comment-textarea-v13 {',
      '  background: #F2F4F6 !important; border: 1.5px solid transparent !important;',
      '  border-radius: 14px !important; font-size: 14.5px !important; min-height: 54px !important;',
      '  padding: 10px 13px !important; color: #191F28 !important;',
      '}',
      '#screen-detail .comment-textarea-v13:focus {',
      '  background: #FFFFFF !important; border-color: #2563EB !important; box-shadow: none !important;',
      '}',
      '#screen-detail #btn-toggle-opposite {',
      '  height: 34px !important; min-height: 34px !important; padding: 0 12px !important;',
      '  border-radius: 999px !important; background: #F2F4F6 !important;',
      '  border: none !important; color: #4E5968 !important;',
      '  font-size: 12.5px !important; font-weight: 600 !important; letter-spacing: -0.02em !important;',
      '}',
      '#screen-detail #btn-toggle-opposite.active {',
      '  background: #FEF2F2 !important; color: #DC2626 !important; font-weight: 700 !important;',
      '}',
      '#screen-detail #btn-v2-comment-submit {',
      '  height: 36px !important; min-height: 36px !important; padding: 0 20px !important;',
      '  border-radius: 999px !important; border: none !important;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  color: #FFFFFF !important; font-size: 13.5px !important; font-weight: 700 !important;',
      '  letter-spacing: -0.02em !important;',
      '  box-shadow: 0 4px 12px rgba(30, 58, 138, 0.22) !important;',
      '}',
      '#screen-detail .v2-comment-composer.opp-mode #btn-v2-comment-submit {',
      '  background: linear-gradient(135deg, #BE123C 0%, #E11D48 100%) !important;',
      '  box-shadow: 0 4px 12px rgba(225, 29, 72, 0.24) !important;',
      '}',

      /* 6) 소음 올리기(#screen-write) · 핀 피커(#screen-pin-picker) · 완료 모달 통일 */
      '#screen-write .btn-w-prev {',
      '  height: 48px !important; border-radius: 14px !important; border: none !important;',
      '  background: #EEF1F5 !important; color: #4E5968 !important;',
      '  font-size: 14.5px !important; font-weight: 600 !important;',
      '}',
      '#screen-write .btn-w-next, #screen-write #btn-submit-post,',
      '#screen-pin-picker #btn-picker-confirm, #modal-submit-done #btn-done-go-detail {',
      '  height: 48px !important; min-height: 48px !important; border-radius: 14px !important; border: none !important;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  color: #FFFFFF !important; font-size: 15px !important; font-weight: 700 !important;',
      '  letter-spacing: -0.02em !important; box-shadow: 0 5px 14px rgba(30, 58, 138, 0.22) !important;',
      '}',
      '#screen-pin-picker #btn-picker-search {',
      '  border-radius: 999px !important; border: none !important;',
      '  background: #EFF6FF !important; color: #1D4ED8 !important; font-weight: 700 !important;',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function patchDetailTopButtonsB177() {
    const btn112 = document.getElementById('btn-detail-112');
    if (btn112 && btn112.dataset.b177Styled !== '1') {
      btn112.dataset.b177Styled = '1';
      btn112.innerHTML =
        '<span style="width:6px;height:6px;border-radius:50%;background:#DC2626;display:inline-block;"></span><span>112</span>';
    }

    const hint = document.querySelector('#btn-open-analysis-overlay .v2-db-hint');
    if (hint && hint.textContent.trim() === '분석') {
      hint.textContent = '분석 ›';
    }
  }

  /* =========================================================================
     0-17. 변호사 탭·소음공감 탭·관련 모달 신 UI 통일 (b178)
     ========================================================================= */
  const B178_STYLE_ID = 'b178-legal-comm-ui-styles';

  function injectStylesB178() {
    if (document.getElementById(B178_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = B178_STYLE_ID;
    style.textContent = [
      /* 1. 변호사 탭(#tab-view-legal) 상단바 & 서브탭 — 1줄 고정 + 신 UI */
      '#tab-view-legal { background: #F2F4F6 !important; }',
      '#tab-view-legal .flat-topbar {',
      '  height: calc(56px + var(--safe-top)) !important;',
      '  padding: var(--safe-top) 14px 0 16px !important;',
      '  background: #FFFFFF !important; border-bottom: 1px solid #F2F4F6 !important;',
      '  gap: 8px !important; flex-wrap: nowrap !important;',
      '}',
      '#tab-view-legal .flat-topbar h2 {',
      '  font-size: 16px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  letter-spacing: -0.03em !important; white-space: nowrap !important;',
      '  flex-shrink: 0 !important; margin: 0 !important; line-height: 1.2 !important;',
      '}',
      '#tab-view-legal #btn-open-lawyer-cases {',
      '  height: 30px !important; padding: 0 10px !important; border-radius: 999px !important;',
      '  background: #EFF6FF !important; color: #1D4ED8 !important; border: none !important;',
      '  font-size: 12px !important; font-weight: 600 !important; letter-spacing: -0.02em !important;',
      '  white-space: nowrap !important; box-shadow: none !important;',
      '}',
      '#tab-view-legal #btn-open-lawyer-cases:active { background: #DBEAFE !important; }',
      '#tab-view-legal #btn-legal-expert-join {',
      '  height: 30px !important; padding: 0 6px !important; border-radius: 999px !important;',
      '  background: transparent !important; color: #1D4ED8 !important; border: none !important;',
      '  font-size: 12.5px !important; font-weight: 700 !important; letter-spacing: -0.02em !important;',
      '  white-space: nowrap !important;',
      '}',
      '#tab-view-legal .pro-underline-tabs {',
      '  background: #FFFFFF !important; border-bottom: 1px solid #EEF1F4 !important;',
      '  padding: 0 16px !important; gap: 20px !important;',
      '}',
      '#tab-view-legal .btn-ul-tab {',
      '  height: 44px !important; font-size: 14px !important; font-weight: 500 !important;',
      '  color: #8B95A1 !important; letter-spacing: -0.02em !important;',
      '}',
      '#tab-view-legal .btn-ul-tab.active {',
      '  color: #191F28 !important; font-weight: 700 !important;',
      '}',
      '#tab-view-legal .btn-ul-tab.active::after {',
      '  height: 2px !important; background: #1D4ED8 !important; bottom: 0 !important;',
      '}',
      '#tab-view-legal > .tab-scroll {',
      '  background: #F2F4F6 !important; padding: 12px 14px 28px 14px !important;',
      '  gap: 10px !important;',
      '}',

      /* 2. 활동 변호사 패널(#legal-panel-lawyers) — 안내 배너 & 빈 상태 카드화 */
      '#legal-panel-lawyers { display: flex; flex-direction: column; gap: 12px; }',
      '#legal-panel-lawyers > div:first-child {',
      '  background: #FFFFFF !important; border: none !important; border-radius: 14px !important;',
      '  padding: 13px 15px !important; font-size: 13px !important; font-weight: 400 !important;',
      '  color: #4E5968 !important; line-height: 1.55 !important; word-break: keep-all !important;',
      '  letter-spacing: -0.02em !important; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04) !important;',
      '}',
      '#legal-panel-lawyers > div:first-child strong {',
      '  color: #1D4ED8 !important; font-weight: 700 !important;',
      '}',
      '#registered-experts-list.pro-flat-list {',
      '  background: transparent !important; gap: 10px !important;',
      '}',
      '#registered-experts-list .lt147-lawyer-card {',
      '  margin: 0 !important; border: none !important; border-radius: 16px !important;',
      '  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.05) !important;',
      '}',
      '#registered-experts-list .lt148-empty-slot-card {',
      '  margin: 0 0 10px 0 !important; border-radius: 16px !important;',
      '}',
      '.b178-empty-law-card {',
      '  background: #FFFFFF !important; border-radius: 18px !important;',
      '  padding: 32px 20px 26px !important; text-align: center !important;',
      '  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04) !important;',
      '  display: flex !important; flex-direction: column !important; align-items: center !important; gap: 8px !important;',
      '}',
      '.b178-empty-law-ico {',
      '  width: 48px; height: 48px; border-radius: 16px; background: #EFF6FF;',
      '  display: flex; align-items: center; justify-content: center; margin-bottom: 4px;',
      '}',
      '.b178-empty-law-title {',
      '  font-size: 15.5px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  letter-spacing: -0.03em !important; line-height: 1.35 !important; margin: 0 !important;',
      '}',
      '.b178-empty-law-desc {',
      '  font-size: 13px !important; font-weight: 400 !important; color: #6B7684 !important;',
      '  line-height: 1.52 !important; word-break: keep-all !important; letter-spacing: -0.02em !important;',
      '  margin: 0 0 10px 0 !important;',
      '}',
      '.b178-empty-law-cta {',
      '  height: 44px !important; padding: 0 22px !important; border: none !important;',
      '  border-radius: 999px !important;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  color: #FFFFFF !important; font-size: 14px !important; font-weight: 700 !important;',
      '  letter-spacing: -0.02em !important; cursor: pointer !important;',
      '  box-shadow: 0 5px 14px rgba(30, 58, 138, 0.22) !important;',
      '  display: inline-flex !important; align-items: center !important; justify-content: center !important;',
      '}',
      '.b178-empty-law-cta:active { transform: scale(0.98); }',

      /* 3. 쉬운 소음 판례 패널(#legal-panel-precedents) — 화이트 카드 + 블루 칩 */
      '#legal-panel-precedents { display: flex; flex-direction: column; gap: 10px; }',
      '#legal-panel-precedents .case-intro-head {',
      '  background: #FFFFFF !important; border: none !important; border-radius: 16px !important;',
      '  padding: 16px 16px 15px !important; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04) !important;',
      '}',
      '#legal-panel-precedents .case-intro-head h3 {',
      '  font-size: 16.5px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  line-height: 1.38 !important; letter-spacing: -0.03em !important; margin: 0 !important;',
      '}',
      '#legal-panel-precedents .case-intro-head p {',
      '  font-size: 12.5px !important; font-weight: 400 !important; color: #6B7684 !important;',
      '  margin: 5px 0 0 0 !important; letter-spacing: -0.02em !important;',
      '}',
      '#precedents-list { display: flex; flex-direction: column; gap: 10px; }',
      '#precedents-list .precedent-item {',
      '  background: #FFFFFF !important; border: none !important; border-radius: 16px !important;',
      '  padding: 15px 16px !important; gap: 8px !important;',
      '  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04) !important;',
      '  transition: transform 0.12s ease !important;',
      '}',
      '#precedents-list .precedent-item:active { transform: scale(0.985) !important; }',
      '#precedents-list .prec-cat {',
      '  display: inline-flex !important; align-items: center !important; width: fit-content !important;',
      '  font-size: 11px !important; font-weight: 700 !important; color: #1D4ED8 !important;',
      '  background: #EFF6FF !important; padding: 3px 9px !important; border-radius: 999px !important;',
      '  letter-spacing: -0.02em !important;',
      '}',
      '#precedents-list .prec-title {',
      '  font-size: 15.5px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  line-height: 1.42 !important; letter-spacing: -0.025em !important;',
      '}',
      '#precedents-list .prec-summary {',
      '  font-size: 13.5px !important; font-weight: 400 !important; color: #4E5968 !important;',
      '  line-height: 1.54 !important; letter-spacing: -0.015em !important;',
      '}',
      '#precedents-list .prec-meta {',
      '  display: flex !important; align-items: center !important; justify-content: space-between !important;',
      '  gap: 8px !important; padding-top: 9px !important; margin-top: 2px !important;',
      '  border-top: 1px solid #F2F4F6 !important;',
      '  font-size: 12px !important; font-weight: 500 !important; color: #8B95A1 !important;',
      '}',
      '#precedents-list .prec-meta::after {',
      '  content: "판례 보기 ›"; color: #1D4ED8; font-weight: 600; font-size: 12px; flex-shrink: 0;',
      '}',

      /* 4. 판례 상세 모달(#modal-precedent) & 변호사 파트너 신청 모달(#modal-expert-join) */
      '#modal-precedent .native-modal-sheet, #modal-expert-join .native-modal-sheet, #modal-112 .native-modal-sheet {',
      '  border-radius: 24px 24px 0 0 !important; padding: 18px 18px calc(22px + var(--safe-bottom)) !important;',
      '  background: #FFFFFF !important;',
      '}',
      '#modal-precedent #prec-modal-cat {',
      '  display: inline-flex !important; font-size: 12px !important; font-weight: 700 !important;',
      '  color: #1D4ED8 !important; background: #EFF6FF !important;',
      '  padding: 4px 10px !important; border-radius: 999px !important;',
      '}',
      '#modal-precedent #btn-close-precedent, #modal-expert-join #btn-close-expert-join, #modal-112 #btn-close-112 {',
      '  width: 34px !important; height: 34px !important; padding: 0 !important;',
      '  border: none !important; border-radius: 999px !important; background: #F2F4F6 !important;',
      '  color: #4E5968 !important; font-size: 18px !important; font-weight: 500 !important;',
      '}',
      '#modal-expert-join .sheet-title-bar h3, #modal-112 .sheet-title-bar h3 {',
      '  font-size: 17px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  letter-spacing: -0.03em !important;',
      '}',
      '#modal-expert-join .flat-input-box, #modal-expert-join select, #modal-expert-join .write-textarea {',
      '  background: #F2F4F6 !important; border: 1.5px solid transparent !important;',
      '  border-radius: 12px !important;',
      '}',
      '#modal-expert-join .flat-input-box:focus-within, #modal-expert-join select:focus, #modal-expert-join .write-textarea:focus {',
      '  background: #FFFFFF !important; border-color: #2563EB !important;',
      '}',
      '#modal-expert-join #btn-submit-expert-join {',
      '  height: 48px !important; min-height: 48px !important; border-radius: 14px !important;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  font-size: 15px !important; font-weight: 700 !important; letter-spacing: -0.02em !important;',
      '  box-shadow: 0 5px 14px rgba(30, 58, 138, 0.22) !important;',
      '}',
      '#modal-lawyer-preview-v125 .pv146-btn-next, #modal-lawyer-preview-v125 .pv146-btn-done {',
      '  height: 50px !important; border-radius: 14px !important;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%) !important;',
      '  font-size: 15px !important; font-weight: 700 !important;',
      '  box-shadow: 0 5px 14px rgba(30, 58, 138, 0.22) !important;',
      '}',
      '#modal-lawyer-preview-v125 .pv146-btn-prev {',
      '  height: 50px !important; border-radius: 14px !important; border: none !important;',
      '  background: #EEF1F5 !important; color: #4E5968 !important; font-weight: 600 !important;',
      '}',

      /* 5. 소음공감 탭(#tab-view-community) 카드 시스템 통일 */
      '#tab-view-community { background: #F2F4F6 !important; }',
      '#tab-view-community .flat-topbar {',
      '  height: calc(56px + var(--safe-top)) !important; padding: var(--safe-top) 16px 0 !important;',
      '  background: #FFFFFF !important; border-bottom: 1px solid #F2F4F6 !important;',
      '}',
      '#tab-view-community .flat-topbar h2 {',
      '  font-size: 17px !important; font-weight: 700 !important; color: #191F28 !important;',
      '  letter-spacing: -0.03em !important;',
      '}',
      '#comm-feed-list {',
      '  background: #F2F4F6 !important; padding: 12px 14px 28px 14px !important; gap: 10px !important;',
      '}',
      '#comm-feed-list .comm-card {',
      '  background: #FFFFFF !important; border: none !important; border-radius: 16px !important;',
      '  padding: 15px 16px !important; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04) !important;',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function patchLegalEmptyAndModalsB178() {
    const listEl = document.getElementById('registered-experts-list');
    if (listEl) {
      const txt = (listEl.textContent || '').trim();
      if (txt.includes('활동 변호사가 없습니다') && !listEl.querySelector('.b178-empty-law-card')) {
        const origBtn = listEl.querySelector('button');
        listEl.innerHTML =
          '<div class="b178-empty-law-card">' +
          '  <div class="b178-empty-law-ico">' +
          '    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          '      <path d="M12 3v18"/><path d="M5 7h14"/><path d="M8 21h8"/>' +
          '    </svg>' +
          '  </div>' +
          '  <h4 class="b178-empty-law-title">현재 승인 완료된 활동 변호사가 없습니다</h4>' +
          '  <p class="b178-empty-law-desc">우측 상단 <strong>[+ 파트너 신청]</strong>으로 등록하시면<br>관리자 자격 검증 후 전용맵이 활성화됩니다.</p>' +
          '  <button type="button" class="b178-empty-law-cta" id="b178-btn-partner-empty">+ 변호사 파트너 신청하기</button>' +
          '</div>';
        const newBtn = listEl.querySelector('#b178-btn-partner-empty');
        if (newBtn) {
          newBtn.onclick = () => {
            if (origBtn) origBtn.click();
            else {
              const topJoin = document.getElementById('btn-legal-expert-join');
              if (topJoin) topJoin.click();
            }
          };
        }
      }
    }

    ['btn-close-precedent', 'btn-close-expert-join', 'btn-close-112'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn && btn.textContent.trim() === '닫기') {
        btn.textContent = '×';
        btn.setAttribute('aria-label', '닫기');
      }
    });

    const joinTitle = document.querySelector('#modal-expert-join .sheet-title-bar h3');
    if (joinTitle && joinTitle.textContent.includes('입점')) {
      joinTitle.textContent = '변호사 파트너 신청';
    }
    const joinSubmit = document.getElementById('btn-submit-expert-join');
    if (joinSubmit && joinSubmit.textContent.includes('입점')) {
      joinSubmit.textContent = '변호사 파트너 신청하기';
    }

    const prevApply = document.getElementById('lp125-prev-apply');
    if (prevApply && prevApply.textContent.includes('입점')) {
      prevApply.textContent = '변호사이신가요? 무료 파트너 신청 안내 ›';
    }
  }

  /* =========================================================================
     0-18. 소음공감 탭(#comm-feed-list) 행정구역 3단계 통일 + 카드 UI 정돈 (b179)
     ========================================================================= */
  const B179_STYLE_ID = 'b179-comm-region-styles';

  function injectStylesB179() {
    if (document.getElementById(B179_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = B179_STYLE_ID;
    style.textContent = [
      '#comm-feed-list .comm-card {',
      '  font-family: "Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, sans-serif !important;',
      '}',
      '#comm-feed-list .comm-card .b179-reg-wrap {',
      '  display: inline-flex !important; align-items: baseline !important; flex-wrap: nowrap !important;',
      '  min-width: 0 !important; overflow: hidden !important; text-overflow: ellipsis !important;',
      '  white-space: nowrap !important; letter-spacing: -0.025em !important;',
      '}',
      '#comm-feed-list .comm-card .b179-sido { color: #8B95A1 !important; font-weight: 500 !important; font-size: 12px !important; }',
      '#comm-feed-list .comm-card .b179-gu { color: #4E5968 !important; font-weight: 600 !important; font-size: 12.5px !important; }',
      '#comm-feed-list .comm-card .b179-dong { color: #191F28 !important; font-weight: 700 !important; font-size: 13px !important; }',
      '#comm-feed-list .comm-card .b179-dot { color: #CBD5E1 !important; font-weight: 600 !important; margin: 0 2px !important; font-size: 11.5px !important; }',
      '#comm-feed-list .comm-card .b179-who { color: #6B7684 !important; font-weight: 500 !important; font-size: 12px !important; margin-left: 4px !important; }',
      '#comm-feed-list .comm-card .sc-db-badge, #comm-feed-list .comm-card .b179-db-soft {',
      '  border-radius: 999px !important; padding: 2px 8px !important;',
      '  font-size: 11.5px !important; font-weight: 700 !important; border: none !important;',
      '  letter-spacing: -0.02em !important; line-height: 1.35 !important;',
      '}',
      '#comm-feed-list .comm-card .sc-db-badge.lv-1, #comm-feed-list .comm-card .b179-db-soft.lv1 { background: #EFF6FF !important; color: #1D4ED8 !important; }',
      '#comm-feed-list .comm-card .sc-db-badge.lv-2, #comm-feed-list .comm-card .b179-db-soft.lv2 { background: #FFF7ED !important; color: #C2410C !important; }',
      '#comm-feed-list .comm-card .sc-db-badge.lv-3, #comm-feed-list .comm-card .b179-db-soft.lv3 { background: #FEF2F2 !important; color: #DC2626 !important; }'
    ].join('\n');
    document.head.appendChild(style);
  }
  function matchCommCardPostB179(card, posts) {
    const directId = card.dataset.id || card.dataset.postId || card.getAttribute('data-id') || card.getAttribute('data-post-id');
    if (directId) {
      const hit = posts.find((p) => String(p.id) === String(directId));
      if (hit) return hit;
    }
    const idChild = card.querySelector('[data-id], [data-post-id]');
    if (idChild) {
      const cid = idChild.dataset.id || idChild.dataset.postId || idChild.getAttribute('data-id') || idChild.getAttribute('data-post-id');
      if (cid) {
        const hit = posts.find((p) => String(p.id) === String(cid));
        if (hit) return hit;
      }
    }
    const txt = (card.textContent || '').replace(/\s+/g, ' ').trim();
    for (let i = 0; i < posts.length; i++) {
      const content = String(posts[i].content || '').replace(/\s+/g, ' ').trim();
      if (content.length >= 6 && txt.includes(content.slice(0, 16))) return posts[i];
    }
    return null;
  }

  function patchCommCardsB179() {
    const list = document.getElementById('comm-feed-list');
    if (!list) return;
    let posts = [];
    try {
      if (typeof state !== 'undefined' && Array.isArray(state.posts)) posts = state.posts;
    } catch (e) {}
    if (!posts.length) return;

    const cards = Array.from(list.querySelectorAll('.comm-card'));
    cards.forEach((card) => {
      const post = matchCommCardPostB179(card, posts);
      if (!post) return;

      const reg = parseRegionV110(post, () => patchCommCardsB179());
      if (!reg) return;
      const cardSig = String(post.id) + '|' + reg.sig;

      const lv = Number(post.whoLevel) || 2;
      const lvCls = lv >= 3 ? 'lv3' : (lv === 1 ? 'lv1' : 'lv2');
      const leaves = Array.from(card.querySelectorAll('span, div, strong, b')).filter((el) => el.children.length === 0);

      leaves.forEach((el) => {
        if (el.classList.contains('sc-db-badge') || el.classList.contains('b179-db-soft')) return;
        const t = (el.textContent || '').trim();
        if (/^\d{2,3}\s*dB$/i.test(t)) {
          el.classList.add('b179-db-soft', lvCls);
        }
      });

      if (card.dataset.b179Sig === cardSig && card.querySelector('.b179-reg-wrap')) return;

      const rawAuthor = String(post.author || post.authorName || post.nickname || '').trim();
      const targetEl = leaves.find((el) => {
        if (el.closest('button') || el.closest('.b179-reg-wrap')) return false;
        if (el.closest('[class*="reply"], [class*="cmt"], [class*="comment-item"], [class*="comm-reply"]')) return false;
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!t || t.length > 28) return false;
        if (t.startsWith('↳') || t.includes('공감') || t.includes('댓글') || t.includes('답글') || t.includes('dB')) return false;
        if (rawAuthor && t === rawAuthor) return true;
        if (/^[가-힣0-9]+(?:동|읍|면|가)\s+주민\s*\d+$/.test(t)) return true;
        if (/^주민\s*\d+$/.test(t) || t === '이웃 주민') return true;
        return false;
      });

      if (targetEl) {
        targetEl.innerHTML = reg.commHtml;
        if (targetEl.parentElement) {
          targetEl.parentElement.style.gap = '6px';
          targetEl.parentElement.style.alignItems = 'center';
          const sib = targetEl.nextElementSibling;
          if (sib) sib.style.flexShrink = '0';
        }
        card.dataset.b179Sig = cardSig;
      }
    });
  }

  /* =========================================================================
     0-19. 통합 뒤로가기 우선순위 스택 (b142 + b169 + b173 + b175 단일화)
     ========================================================================= */
  let lastBackExitAtV110 = 0;
  let backGuardInstalledV110 = false;

  function ensureBackGuardHistoryV110() {
    try {
      if (!window.history || typeof window.history.pushState !== 'function') return;
      if (!(window.history.state && window.history.state._53dbGuardB142)) {
        window.history.pushState({ _53dbGuardB142: true, ts: Date.now() }, '', window.location.href);
      }
    } catch (e) {}
  }

  function closeTopmostOverlayV110() {
    // 1) b173 최상위 모달 (동의 내역 / 동네 설정)
    const cPage173 = document.getElementById(B173_CONSENTS_PAGE_ID);
    if (cPage173) {
      cPage173.remove();
      return true;
    }
    const dongModal173 = document.getElementById(B173_MODAL_ID);
    if (dongModal173) {
      const auth = getAuthB173();
      closeModalB173(auth.uid, true);
      return true;
    }

    // 2) b175 AI 소음패턴 + b166 전국 피드 + b158 최근 조회
    const removableIds = [
      'modal-dup-guide-v114',
      'modal-pin-group-v114',
      B175_PATTERN_ID,
      B169_MYPOSTS_ID,
      'b166-cat-feed',
      'modal-recent-views-b158',
      'mp132-subpage-billing',
      'mp132-subpage-profile',
      'mp132-subpage-settings',
      'modal-review-composer-v126',
      'modal-lawyer-profile-v125',
      'modal-lawyer-preview-v125',
      'modal-lawyer-case-v121',
      'modal-splash-permission-v14'
    ];
    for (let i = 0; i < removableIds.length; i++) {
      const el = document.getElementById(removableIds[i]);
      if (el && isVisibleEl(el)) {
        el.remove();
        return true;
      }
    }

    // 3) b169 숨김형 시트 (알림 / 드로어)
    const hideableIds = [B169_NOTIF_ID, B169_DRAWER_ID];
    for (let i = 0; i < hideableIds.length; i++) {
      const el = document.getElementById(hideableIds[i]);
      if (el && !el.hidden && el.style.display !== 'none') {
        el.hidden = true;
        return true;
      }
    }

    // 4) 변호사 매칭 연락처 동의 모달
    const consentModal = document.getElementById('modal-lawyer-consent');
    if (consentModal && consentModal.style.display === 'flex') {
      consentModal.style.display = 'none';
      return true;
    }

    // 5) 원앱 바텀시트·모달 (112, 입점신청, 마이페이지, 패턴분석 등)
    const openBackdrops = Array.from(document.querySelectorAll('.sheet-backdrop:not([hidden]), [id^="modal-"]:not([hidden])'))
      .filter((el) => el.id !== 'modal-lawyer-consent' && isVisibleEl(el));
    if (openBackdrops.length > 0) {
      const top = openBackdrops[openBackdrops.length - 1];
      const closeBtn = top.querySelector('button[id*="close"], button[aria-label="닫기"]') ||
        Array.from(top.querySelectorAll('button')).find((b) => {
          const t = (b.textContent || '').trim();
          return t === '✕' || t === '×' || t === '닫기';
        });
      if (closeBtn) closeBtn.click();
      else top.hidden = true;
      return true;
    }

    return false;
  }

  function handleBackNavigationV110(e) {
    const splash = document.getElementById('screen-splash');
    const authScr = document.getElementById('screen-auth');
    if ((splash && !splash.hidden) || (authScr && !authScr.hidden)) {
      return;
    }

    // 1단계: 열려 있는 모달·서브페이지 우선 닫기
    if (closeTopmostOverlayV110()) {
      if (e && typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      ensureBackGuardHistoryV110();
      return;
    }

    // 2단계: 서브 화면(상세/전용맵/글쓰기 등) → 메인 화면으로 복귀
    const mainScr = document.getElementById('screen-main');
    const isMainVisible = !!(mainScr && !mainScr.hidden && isVisibleEl(mainScr));
    if (!isMainVisible) {
      if (e && typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      const lmapScr = document.getElementById('screen-lawyer-map');
      if (lmapScr && !lmapScr.hidden) {
        const closeLmap = document.getElementById('btn-close-lawyer-map');
        if (closeLmap) closeLmap.click();
        else if (typeof window.goScreen === 'function') window.goScreen('screen-main');
      } else {
        const activeSub = Array.from(document.querySelectorAll('.screen:not([hidden])'))
          .find((s) => s.id !== 'screen-main' && s.id !== 'screen-splash' && s.id !== 'screen-auth');
        const backBtn = activeSub && (
          activeSub.querySelector('.btn-top-back, [id*="back"], [id*="close"]') ||
          Array.from(activeSub.querySelectorAll('button')).find((b) => (b.textContent || '').includes('메인'))
        );
        if (backBtn) backBtn.click();
        else if (typeof window.goScreen === 'function') window.goScreen('screen-main');
      }
      ensureBackGuardHistoryV110();
      return;
    }

    // 3단계: 메인 화면에서 로비가 닫힌 상태(서브 탭 포함) → 소음지도/로비로 복귀
    const st = getAppState();
    if (st && st.activeTab && st.activeTab !== 'map' && !lobbyActiveV110) {
      if (e && typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      const mapTabBtn = Array.from(document.querySelectorAll('nav button, .bottom-nav button, button')).find((b) => {
        const t = (b.textContent || '').trim();
        return t === '소음지도' && isVisibleEl(b);
      });
      if (mapTabBtn) mapTabBtn.click();
      else if (typeof window.switchTab === 'function') window.switchTab('map');
      else if (typeof window.setActiveTab === 'function') window.setActiveTab('map');
      ensureBackGuardHistoryV110();
      return;
    }

    // 4단계: 2초 내 2회 탭 시에만 앱 종료
    const now = Date.now();
    if (now - lastBackExitAtV110 < 2000) {
      return;
    }
    lastBackExitAtV110 = now;
    if (e && typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    safeToast('한 번 더 누르면 앱이 종료됩니다.');
    ensureBackGuardHistoryV110();
  }

  function setupBackButtonGuardV110() {
    if (backGuardInstalledV110) return;
    backGuardInstalledV110 = true;

    setTimeout(ensureBackGuardHistoryV110, 350);
    setTimeout(ensureBackGuardHistoryV110, 1400);

    document.addEventListener('click', () => {
      setTimeout(ensureBackGuardHistoryV110, 120);
    }, true);

    window.addEventListener('popstate', handleBackNavigationV110, true);
  }


  /* =========================================================================
     0-20. 단일 통합 DOMScheduler (body MutationObserver 1개 + 동기화 타이머 1개)
           - 현재 활성 화면·모달별 조건부 실행으로 불필요한 DOM 스캔·카드 흔들림 원천 제거
     ========================================================================= */
  let mainBodyObserverV110 = null;

  function schedulePatches(delay) {
    if (patchTimer) return;
    patchTimer = setTimeout(() => {
      patchTimer = null;
      runAllUIPatches();
    }, typeof delay === 'number' ? delay : 80);
  }

  function runAllUIPatches() {
    if (isApplyingPatches) return;
    isApplyingPatches = true;
    try {
      syncOverlayVisibilityB175();

      // 1) 스플래시 활성 시: 스플래시만 처리하고 즉시 반환
      if (isSplashActiveB155()) {
        patchOnboardingUI();
        return;
      }

      // 2) 전역 경량 가드 (로비/화면 공통)
      overrideOriginalKeywordExtractorB140();
      wrapLawyerDistrictCasesB141();
      hideOriginalLocationPromptB158();
      maybeAutoOpenLawyerMapB141();

      // 3) 로그인 화면 활성 시
      const authScr = document.getElementById('screen-auth');
      if (authScr && !authScr.hidden) {
        replaceOldLogos(authScr);
        patchWithdrawAndLoginUXB138();
        renderRecentLoginBadgeB158();
        return;
      }

      // 4) 메인 화면 (로비 / 소음지도 / 소음공감 / 변호사)
      const mainScr = document.getElementById('screen-main');
      const isMainVisible = !!(mainScr && !mainScr.hidden && isVisibleEl(mainScr));
      if (isMainVisible) {
        renderLobbyV110(false);
        checkAndEmit2DayReminderV114(true);
        if (lobbyActiveV110) {
          checkAndPromptHomeDongB173();
        } else {
          replaceOldLogos(mainScr);
          patchDisableQAMasterB137();
          replacePartnerTermsB157();
          patchNoiseMapScreenB175();

          const mapView = document.getElementById('tab-view-map');
          const commView = document.getElementById('tab-view-community');
          const legalView = document.getElementById('tab-view-legal');

          if (mapView && !mapView.hidden) {
            renderEmptyMapBannerV110();
          } else {
            const eb = document.getElementById('empty-map-banner-b156');
            if (eb) eb.style.display = 'none';
          }

          if (commView && !commView.hidden) {
            patchCommCardsB179();
          }

          if (legalView && !legalView.hidden) {
            patchLawyerTabTitle();
            patchLawyerTabPermissionsAndProfile();
            patchLegalEmptyAndModalsB178();
          }
        }
      } else {
        const lobbyEl = document.getElementById('home-lobby-b157');
        const bnavEl = document.getElementById('hl58-bottom-nav');
        if (lobbyEl && lobbyEl.style.display !== 'none') lobbyEl.style.display = 'none';
        if (bnavEl && bnavEl.style.display !== 'none') bnavEl.style.display = 'none';
        document.body.classList.remove('hl60-lobby-open');
        const eb = document.getElementById('empty-map-banner-b156');
        if (eb) eb.style.display = 'none';
      }

      // 5) 소음 상세 화면 활성 시
      const detailScr = document.getElementById('screen-detail');
      if (detailScr && !detailScr.hidden) {
        patchDisableQAMasterB137();
        patchDetailScreenUXB136();
        patchDetailTopButtonsB177();
        patchDetailOriginAddressV110();
        injectConsentStatusBtn(false);
        injectClosedCaseReviewBtnOnPost();
        patchCommentInputUX();
      }

      // 6) 소음 분석 리포트 모달 활성 시 (b176)
      const analysisModal = document.getElementById('modal-analysis-overlay');
      if (analysisModal && !analysisModal.hidden) {
        patchAnalysisModalB176();
      }

      // 7) 변호사 전용 맵 활성 시
      const lmapScr = document.getElementById('screen-lawyer-map');
      if (lmapScr && !lmapScr.hidden) {
        patchLawyerMapUX();
      }

      // 8) 소음 올리기 화면 구 로고 교체
      const writeScr = document.getElementById('screen-write');
      if (writeScr && !writeScr.hidden) {
        replaceOldLogos(writeScr);
      }

      // 9) 마이페이지 모달 활성 시
      const qaModal = document.getElementById('modal-qa');
      if (qaModal && !qaModal.hidden) {
        unifyVersionAndSplashReplayB173();
        patchWithdrawAndLoginUXB138();
        patchMyInfoModalV131();
        patchMyPageB169();
        patchMyPageB173();
      }

      // 10) 변호사 파트너 신청 / 전용맵 미리보기 모달 활성 시
      const joinModal = document.getElementById('modal-expert-join');
      const prevModal = document.getElementById('modal-lawyer-preview-v125');
      if ((joinModal && !joinModal.hidden) || prevModal) {
        patchLegalEmptyAndModalsB178();
        replacePartnerTermsB157();
      }
    } catch (err) {
      console.warn('[53dB v1.1.0] UI scheduler warning:', err);
    } finally {
      if (mainBodyObserverV110) {
        try { mainBodyObserverV110.takeRecords(); } catch (e) {}
      }
      isApplyingPatches = false;
    }
  }

  function injectAllStaticStylesV110() {
    ensureSplashV15Styles();
    ensureBlueThemeUnifyB147Styles();
    ensureHomeLobbyB157Styles();
    ensureRecentLoginBadgeB158Styles();
    ensureStylesB166();
    injectStylesB169();
    injectStylesB173();
    injectStylesB175();
    injectStylesB176();
    injectStylesB177();
    injectStylesB178();
    injectStylesB179();
  }

  function startDOMSchedulerV110() {
    document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((lnk) => {
      lnk.href = NEW_LOGO_SRC;
    });

    runAllUIPatches();

    if (document.body && !mainBodyObserverV110) {
      mainBodyObserverV110 = new MutationObserver((mutations) => {
        if (isApplyingPatches) return;

        if (isSplashActiveB155()) {
          if (!document.getElementById('splash-v115-root')) {
            schedulePatches(30);
          }
          return;
        }

        let hasNewStyle = false;
        let hasRelevantMutation = false;
        let mainJustShown = false;
        let analysisMutated = false;

        isApplyingPatches = true;
        try {
          for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            const tgt = m.target;
            if (!tgt) continue;

// 지도 캔버스 내부 타일/핀 변이 및 로비 내부 단순 클릭 변이 무시
            if (tgt.closest && (
              tgt.closest('#kakao-map') ||
              tgt.closest('#lawyer-kakao-map') ||
              tgt.closest('#detail-mini-map') ||
              tgt.closest('#picker-kakao-map') ||
              tgt.closest('#b174-pat-map') ||
              tgt.closest('#b173-hd-map') ||
              tgt.closest('#home-lobby-b157') ||
              tgt.closest('#hl58-bottom-nav')
            )) {
              continue;
            }

            if (tgt.id === 'screen-main' && !tgt.hidden && lobbyActiveV110) {
              mainJustShown = true;
            }
            if (tgt.id === 'modal-analysis-overlay' || (tgt.closest && tgt.closest('#modal-analysis-overlay'))) {
              analysisMutated = true;
            }

            hasRelevantMutation = true;

            if (m.type === 'childList' && m.addedNodes && m.addedNodes.length) {
              for (let j = 0; j < m.addedNodes.length; j++) {
                const nd = m.addedNodes[j];
                if (!nd || nd.nodeType !== 1) continue;
                if (nd.tagName === 'STYLE' || nd.tagName === 'LINK') hasNewStyle = true;
                else sanitizeInlinePurplesFastB153(nd);
              }
            }
          }

          if (hasNewStyle) neutralizeAllPurpleStylesheetsB153();
          if (mainJustShown) {
            // 0ms 즉시 로비 표시 (스플래시→로비 전환 시 지도 깜빡임 원천 차단)
            renderLobbyV110(false);
          }
        } catch (e) {} finally {
          try { mainBodyObserverV110.takeRecords(); } catch (e) {}
          isApplyingPatches = false;
        }

        if (analysisMutated) {
          schedulePatches(30);
        } else if (hasRelevantMutation) {
          schedulePatches(80);
        }
      });

      mainBodyObserverV110.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'class']
      });
    }

    // 클릭 감지: 스플래시 및 로비 내부 클릭은 제외하여 불필요한 카드 재렌더링 차단
    document.addEventListener('click', (e) => {
      const tgt = e && e.target;
      if (tgt && tgt.closest) {
        if (tgt.closest('#splash-v115-root') || tgt.closest('#home-lobby-b157') || tgt.closest('#hl58-bottom-nav')) {
          return;
        }
        if (tgt.closest('#btn-open-analysis-overlay')) {
          setTimeout(() => {
            if (!isApplyingPatches) patchAnalysisModalB176();
          }, 40);
          return;
        }
      }
      schedulePatches(110);
    }, true);

    // 단일 저빈도 동기화 타이머 (Firestore 비동기 반영 · 로그인 상태 · 동네설정 안내)
    if (!window._53dbUnifiedSyncTimerV110) {
      window._53dbUnifiedSyncTimerV110 = setInterval(() => {
        runAllUIPatches();
      }, 1800);
    }
  }

  /* =========================================================================
     0-21. 통합 부트스트랩 (initPatchV110)
     ========================================================================= */
  let feedRenderersWrappedV110 = false;
  function wrapInstantFeedRenderersV110() {
    if (feedRenderersWrappedV110) return;
    feedRenderersWrappedV110 = true;
    try {
      if (typeof window.renderCommunityFeed === 'function' && !window.renderCommunityFeed._v110Wrapped) {
        const origComm = window.renderCommunityFeed;
        const wrappedComm = function () {
          const r = origComm.apply(this, arguments);
          try { patchCommCardsB179(); } catch (e) {}
          return r;
        };
        wrappedComm._v110Wrapped = true;
        window.renderCommunityFeed = wrappedComm;
      }
      if (typeof window.renderHome === 'function' && !window.renderHome._v110Wrapped) {
        const origHome = window.renderHome;
        const wrappedHome = function () {
          const r = origHome.apply(this, arguments);
          try { patchNoiseMapScreenB175(); } catch (e) {}
          return r;
        };
        wrappedHome._v110Wrapped = true;
        window.renderHome = wrappedHome;
      }
    } catch (e) {}
  }

  /* ============================================================================
     [v1.2.2] 안드로이드 전용 원클릭 앱 설치 모듈 (?install=1 진입 및 공지 링크 즉시 설치)
     ============================================================================ */
  function isStandaloneAppV116() {
    try {
      return Boolean(
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true ||
        (document.referrer && document.referrer.startsWith('android-app://'))
      );
    } catch (e) {
      return false;
    }
  }

  function isAndroidInAppBrowserV116() {
    const ua = navigator.userAgent || '';
    return /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\/|BAND/i.test(ua);
  }

  function cleanInstallQueryV116() {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('install')) {
        url.searchParams.delete('install');
        const nextUrl = url.pathname + (url.search ? url.search : '') + (url.hash || '');
        window.history.replaceState({}, document.title, nextUrl);
      }
    } catch (e) {}
  }

  async function triggerNativeInstallV116(modalEl) {
    const promptEvt = window.__db53DeferredInstallPrompt;
    if (!promptEvt) return false;
    try {
      window.__db53DeferredInstallPrompt = null;
      await promptEvt.prompt();
      const choice = await promptEvt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        cleanInstallQueryV116();
        if (modalEl) {
          const statusEl = modalEl.querySelector('#db53-install-status-v116');
          if (statusEl) {
            statusEl.textContent = '설치가 진행 중입니다. 잠시 후 바탕화면에서 53데시벨 아이콘을 확인해 주세요.';
            statusEl.style.color = '#15803D';
          }
          setTimeout(() => { modalEl.remove(); }, 1800);
        }
        safeToast('✓ 53데시벨 앱 설치를 시작했습니다!');
        return true;
      } else {
        safeToast('설치가 취소되었습니다. 알림함에서 언제든 다시 설치하실 수 있습니다.');
        return true;
      }
    } catch (err) {
      console.warn('[v1.2.2] install prompt err:', err);
      return false;
    }
  }

  function openAndroidInstallModalV116() {
    if (isStandaloneAppV116()) {
      cleanInstallQueryV116();
      safeToast('✓ 이미 53데시벨 앱으로 이용 중이십니다!');
      return;
    }
    const existing = document.getElementById('db53-install-modal-v116');
    if (existing) existing.remove();

    const wrap = document.createElement('div');
    wrap.id = 'db53-install-modal-v116';
    wrap.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:999999',
      'background:rgba(15,23,42,0.62)', 'backdrop-filter:blur(3px)',
      'display:flex', 'align-items:flex-end', 'justify-content:center',
      'padding:16px', 'box-sizing:border-box'
    ].join(';');

    const inApp = isAndroidInAppBrowserV116();
    const hasPrompt = Boolean(window.__db53DeferredInstallPrompt);

    wrap.innerHTML =
      '<div style="width:100%;max-width:440px;background:#FFFFFF;border-radius:22px;padding:24px 20px 20px;box-shadow:0 20px 50px rgba(15,23,42,0.28);font-family:Pretendard,-apple-system,sans-serif;text-align:center;">' +
      '  <div style="display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:#EFF6FF;color:#1D4ED8;font-size:12px;font-weight:800;margin-bottom:12px;">53데시벨 바로 설치</div>' +
      '  <div style="font-size:19px;font-weight:800;color:#0F172A;letter-spacing:-0.02em;line-height:1.35;">바탕화면에 53데시벨 앱을<br>바로 설치할까요?</div>' +
      '  <div id="db53-install-status-v116" style="margin-top:10px;font-size:13.5px;color:#475569;line-height:1.55;">' +
      (inApp
        ? '카카오톡·네이버 화면에서는 자동 설치가 제한됩니다.<br>오른쪽 메뉴(<b>⋮</b>) → <b>다른 브라우저(크롬)로 열기</b>를 눌러 주세요.'
        : (hasPrompt
            ? '바로 설치 준비가 완료되었습니다.<br>아래 파란 버튼만 한 번 누르시면 설치됩니다.'
            : '아래 파란 버튼을 누르면 바로 설치가 진행됩니다.')) +
      '  </div>' +
      '  <div id="db53-install-fallback-v116" style="display:none;margin-top:12px;padding:12px 14px;border-radius:12px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:13px;color:#334155;line-height:1.55;text-align:left;"></div>' +
      '  <div style="display:flex;flex-direction:column;gap:8px;margin-top:18px;">' +
      (inApp
        ? '    <button type="button" id="db53-install-copy-btn" style="width:100%;height:50px;border:none;border-radius:14px;background:#1D4ED8;color:#FFFFFF;font-size:15.5px;font-weight:800;cursor:pointer;">설치 주소 복사하기</button>'
        : '    <button type="button" id="db53-install-go-btn" style="width:100%;height:50px;border:none;border-radius:14px;background:#1D4ED8;color:#FFFFFF;font-size:15.5px;font-weight:800;cursor:pointer;">바탕화면에 앱 설치하기</button>') +
      '    <button type="button" id="db53-install-close-btn" style="width:100%;height:42px;border:none;border-radius:12px;background:#F1F5F9;color:#475569;font-size:14px;font-weight:700;cursor:pointer;">닫기</button>' +
      '  </div>' +
      '</div>';

    document.body.appendChild(wrap);

    const closeModal = () => {
      cleanInstallQueryV116();
      wrap.remove();
    };

    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) closeModal();
    });

    const closeBtn = wrap.querySelector('#db53-install-close-btn');
    if (closeBtn) closeBtn.onclick = closeModal;

    const copyBtn = wrap.querySelector('#db53-install-copy-btn');
    if (copyBtn) {
      copyBtn.onclick = () => {
        const url = 'https://53db.kr/app.html?install=1';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(() => {
            safeToast('설치 주소가 복사되었습니다. 크롬 주소창에 붙여넣어 주세요.');
          }).catch(() => {
            safeToast('크롬에서 https://53db.kr/app.html?install=1 로 열어 주세요.');
          });
        } else {
          safeToast('크롬에서 https://53db.kr/app.html?install=1 로 열어 주세요.');
        }
      };
    }

    const goBtn = wrap.querySelector('#db53-install-go-btn');
    const statusEl = wrap.querySelector('#db53-install-status-v116');
    const fallbackEl = wrap.querySelector('#db53-install-fallback-v116');

    if (goBtn) {
      goBtn.onclick = async () => {
        if (window.__db53DeferredInstallPrompt) {
          await triggerNativeInstallV116(wrap);
          return;
        }
        // 서비스워커 활성화 직후 이벤트 대기(최대 1.2초)
        goBtn.disabled = true;
        goBtn.textContent = '설치 창 준비 중...';
        let waited = 0;
        while (!window.__db53DeferredInstallPrompt && waited < 1200) {
          await new Promise((r) => setTimeout(r, 150));
          waited += 150;
        }
        goBtn.disabled = false;
        goBtn.textContent = '바탕화면에 앱 설치하기';

        if (window.__db53DeferredInstallPrompt) {
          await triggerNativeInstallV116(wrap);
          return;
        }
        if (fallbackEl) {
          fallbackEl.style.display = 'block';
          fallbackEl.innerHTML =
            '<b>자동 설치 창이 열리지 않을 때 안내</b><br>' +
            '1) 이미 바탕화면에 새 <b>53데시벨</b> 아이콘이 설치되어 있으면 자동 창이 다시 뜨지 않습니다.<br>' +
            '2) 아직 설치 전이라면 브라우저 오른쪽 위 <b>⋮ 메뉴 → 앱 설치(또는 홈 화면에 추가)</b>를 눌러 주세요.';
        }
      };
    }

    const onReady = () => {
      if (statusEl && !inApp) {
        statusEl.textContent = '✓ 바로 설치 준비가 완료되었습니다! 아래 파란 버튼을 눌러 주세요.';
        statusEl.style.color = '#1D4ED8';
      }
    };
    const onDone = () => {
      cleanInstallQueryV116();
      wrap.remove();
      safeToast('✓ 53데시벨 앱 설치가 완료되었습니다!');
    };
    window.addEventListener('db53:install-ready', onReady, { once: true });
    window.addEventListener('db53:install-done', onDone, { once: true });
  }

  function setupAndroidInstallFlowV116() {
    window.addEventListener('db53:install-done', () => {
      cleanInstallQueryV116();
      const existing = document.getElementById('db53-install-modal-v116');
      if (existing) existing.remove();
    });
    try {
      const sp = new URLSearchParams(window.location.search || '');
      if (sp.get('install') === '1') {
        setTimeout(() => {
          openAndroidInstallModalV116();
        }, 350);
      }
    } catch (e) {}
  }

  function initPatchV110() {
    hookInnerHtmlAntiPurpleB153();
    neutralizeAllPurpleStylesheetsB153();
    injectAllStaticStylesV110();
    sanitizeInlinePurplesFastB153(document);
    overrideOriginalKeywordExtractorB140();
    wrapLawyerDistrictCasesB141();
    wrapInstantFeedRenderersV110();
    neutralizeQAMasterFlagsB137();
    unifyVersionAndSplashReplayB173();
    prewarmLocationIfGrantedB173();
    refreshLawyerAuthCache();

    // 단일 Firebase Auth 상태 구독 (기존 b156 + b158 + b173 3중 구독 통합)
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        firebase.auth().onAuthStateChanged((user) => {
          myInfoCache = { uid: '', loaded: false, loading: false, profile: null };
          lawyerAutoOpenedUidB141 = '';
          overrideOriginalKeywordExtractorB140();
          wrapLawyerDistrictCasesB141();
          neutralizeQAMasterFlagsB137();

          if (user) {
            const p = detectAuthProviderB158(user);
            if (p) {
              try { localStorage.setItem(LAST_LOGIN_PROV_KEY_B158, p); } catch (e) {}
            }
            getValidConsentsForUserB173(user.uid);
            startActivityNotifListenerV113(user.uid);
            prewarmLocationIfGrantedB173();
            setTimeout(refreshLawyerAuthCache, 250);
            setTimeout(checkAndPromptHomeDongB173, 650);
          } else {
            stopActivityNotifListenerV113();
            checkedUidB173 = '';
            shownUidB173 = '';
            setTimeout(() => renderRecentLoginBadgeB158(), 150);
          }
          schedulePatches(120);
        });
      }
    } catch (e) {}

    setup112Upgrade();
    setupLocationGuard();
    setupBackButtonGuardV110();
    startDOMSchedulerV110();
    window.openHomeDongSheetB173 = openHomeDongSheetB173;
    setupAndroidInstallFlowV116();
    setupB180SpecialDocsV120();

    setTimeout(() => {
      if (isSplashActiveB155()) return;
      renderLobbyV110(true);
      checkAndPromptHomeDongB173();
    }, 500);
  }


  /* ==========================================================================
   * [b180 / v1.2.2] AI 무료 특별 문서 서비스 (소음 피해 일지 · 이웃 합류 QR 안내문)
   *  - 폰 화면 즉시 고화질 이미지 표시 -> 내 폰 갤러리에 저장하기
   *  - 소음 피해 일지: 제보자 본인 전용 (무료 특별 서비스 강조)
   *  - 이웃 합류 QR 안내문: 같은 동네 이웃 전체 개방 (진입 즉시 알림 제공)
   *  - 상단 알림 벨 번쩍임(펄스) + 알림함 최상단 프리미엄 카드 + ?post= 딥링크
   * ========================================================================== */
  const B180_STYLE_ID = 'style-53db-b180-v120';
  const B180_MODAL_ID = 'modal-b180-doc';
  const B180_SEEN_KEY = '53db_b180_special_seen_v1';

  function injectB180StylesV120() {
    if (document.getElementById(B180_STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = B180_STYLE_ID;
    st.textContent = [
      '@keyframes b180BellHalo {',
      '  0%   { box-shadow: inset 0 0 0 1.5px #F59E0B, 0 0 0 0 rgba(245, 158, 11, 0.65); }',
      '  55%  { box-shadow: inset 0 0 0 1.5px #F59E0B, 0 0 0 7px rgba(245, 158, 11, 0); }',
      '  100% { box-shadow: inset 0 0 0 1.5px #F59E0B, 0 0 0 0 rgba(245, 158, 11, 0); }',
      '}',
      '.b180-bell-special-pulse {',
      '  position: relative !important;',
      '  background: linear-gradient(135deg, #FEF3C7 0%, #DBEAFE 100%) !important;',
      '  border-radius: 50% !important;',
      '  animation: b180BellHalo 2.1s ease-in-out infinite !important;',
      '}',
      '.b180-ntf-wrap { display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px; }',
      '.b180-ntf-sec-lbl { display: flex; align-items: center; gap: 6px; font-size: 13.5px; font-weight: 800; color: #1E3A8A; letter-spacing: -0.02em; padding: 2px 2px 0; }',
      '.b180-ntf-card {',
      '  position: relative; width: 100%; text-align: left; cursor: pointer; border-radius: 16px; padding: 15px 16px;',
      '  background: #FFFFFF; border: 2px solid #D97706; color: #111827;',
      '  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08); box-sizing: border-box;',
      '}',
      '.b180-ntf-card.qr-card { border-color: #2563EB; }',
      '.b180-ntf-card.is-seen { border-width: 1.5px; border-color: #FCD34D; background: #FFFDF7; }',
      '.b180-ntf-card.qr-card.is-seen { border-color: #BFDBFE; background: #F8FBFF; }',
      '.b180-unread-dot {',
      '  position: absolute; top: 12px; right: 12px; width: 10px; height: 10px; border-radius: 50%;',
      '  background: #EF4444; box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.22);',
      '}',
      '.b180-ntf-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; padding-right: 18px; }',
      '.b180-ntf-badge { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 800; background: #FEF3C7; color: #B45309; }',
      '.b180-ntf-card.qr-card .b180-ntf-badge { background: #DBEAFE; color: #1D4ED8; }',
      '.b180-ntf-free { font-size: 12px; font-weight: 700; color: #4B5563; }',
      '.b180-ntf-title { font-size: 15.5px; font-weight: 800; color: #111827; line-height: 1.42; letter-spacing: -0.02em; margin-bottom: 6px; word-break: keep-all; }',
      '.b180-ntf-meta { font-size: 12.5px; font-weight: 700; color: #1E40AF; background: #F1F5F9; padding: 6px 10px; border-radius: 8px; margin-bottom: 7px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.b180-ntf-desc { font-size: 13.5px; font-weight: 500; color: #374151; line-height: 1.54; word-break: keep-all; }',
      '.b180-ntf-cta { margin-top: 11px; display: inline-flex; align-items: center; gap: 5px; padding: 7px 13px; border-radius: 10px; background: #FEF3C7; color: #92400E; font-size: 13px; font-weight: 800; }',
      '.b180-ntf-card.qr-card .b180-ntf-cta { background: #EFF6FF; color: #1D4ED8; }',

      /* Detail screen special doc card (bright high-contrast tone) */
      '.b180-detail-box { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; }',
      '.b180-detail-card {',
      '  border-radius: 15px; padding: 14px 15px; background: #FFFFFF;',
      '  color: #111827; border: 2px solid #2563EB; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.10);',
      '}',
      '.b180-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 7px; }',
      '.b180-detail-tag { font-size: 12px; font-weight: 800; padding: 3px 9px; border-radius: 999px; background: #FEF3C7; color: #B45309; }',
      '.b180-detail-free { font-size: 12px; font-weight: 700; color: #1D4ED8; }',
      '.b180-detail-txt { font-size: 13.5px; font-weight: 600; color: #1F2937; line-height: 1.52; word-break: keep-all; margin-bottom: 11px; }',
      '.b180-detail-btns { display: flex; gap: 8px; flex-wrap: wrap; }',
      '.b180-detail-btn {',
      '  flex: 1; min-width: 135px; height: 42px; border-radius: 11px; border: none; cursor: pointer;',
      '  font-size: 13.5px; font-weight: 800; letter-spacing: -0.02em; display: inline-flex; align-items: center; justify-content: center;',
      '}',
      '.b180-detail-btn.log { background: #1E3A8A; color: #FFFFFF; }',
      '.b180-detail-btn.qr { background: #EFF6FF; color: #1D4ED8; border: 1.5px solid #2563EB; }',

      /* Fullscreen image viewer modal */
      '#' + B180_MODAL_ID + ' {',
      '  position: fixed; inset: 0; z-index: 999999; background: rgba(11, 20, 38, 0.82);',
      '  backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box;',
      '}',
      '.b180-modal-panel {',
      '  width: 100%; max-width: 440px; max-height: 92dvh; background: #F2F4F6; border-radius: 22px;',
      '  display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);',
      '  font-family: "Pretendard Variable", "Pretendard", -apple-system, sans-serif;',
      '}',
      '.b180-modal-head {',
      '  flex-shrink: 0; padding: 14px 16px; background: #132347; color: #FFFFFF;',
      '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
      '}',
      '.b180-modal-title { font-size: 15.5px; font-weight: 800; letter-spacing: -0.02em; }',
      '.b180-modal-close {',
      '  width: 34px; height: 34px; border-radius: 50%; border: none; background: rgba(255,255,255,0.16);',
      '  color: #FFFFFF; font-size: 20px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;',
      '}',
      '.b180-modal-body { flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px; text-align: center; }',
      '.b180-preview-img {',
      '  display: block; width: 100%; height: auto; border-radius: 14px;',
      '  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16); background: #FFFFFF;',
      '}',
      '.b180-modal-foot { flex-shrink: 0; padding: 12px 14px 14px; background: #FFFFFF; border-top: 1px solid #E2E8F0; }',
      '.b180-foot-btns { display: flex; gap: 8px; }',
      '.b180-btn-save {',
      '  flex: 1; height: 48px; border: none; border-radius: 13px; cursor: pointer;',
      '  background: linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%); color: #FFFFFF;',
      '  font-size: 15px; font-weight: 800; letter-spacing: -0.02em; box-shadow: 0 6px 16px rgba(29, 78, 216, 0.28);',
      '}',
      '.b180-btn-share {',
      '  height: 48px; padding: 0 16px; border: 1.5px solid #1E3A8A; border-radius: 13px; cursor: pointer;',
      '  background: #FFFFFF; color: #1E3A8A; font-size: 14px; font-weight: 800; white-space: nowrap;',
      '}',
      '.b180-foot-hint { margin-top: 8px; font-size: 12px; font-weight: 600; color: #64748B; text-align: center; }'
    ].join('\n');
    document.head.appendChild(st);
  }

  function getSeenSpecialDocsV120() {
    try { return JSON.parse(localStorage.getItem(B180_SEEN_KEY) || '[]'); } catch (e) { return []; }
  }
  function markSpecialDocSeenV120(key) {
    if (!key) return;
    try {
      const list = getSeenSpecialDocsV120();
      if (!list.includes(key)) {
        list.push(key);
        localStorage.setItem(B180_SEEN_KEY, JSON.stringify(list));
      }
    } catch (e) {}
    updateNotifDotB169();
  }

  function countOtherSupportCommentsV121(post) {
    if (!post) return 0;
    const authorUid = String(post.authorAccountId || '').trim();
    let cnt = 0;
    const isOtherSupport = (item) => {
      if (!item || item.isOpposite || item.isOppose) return false;
      if (item.isAuthorFollowup === true) return false;
      const uid = String(item.actorId || '').trim();
      if (authorUid && uid && uid === authorUid) return false;
      return Boolean(String(item.text || '').trim());
    };
    (post.comments || []).forEach((c) => {
      if (isOtherSupport(c)) cnt++;
      (c && c.replies || []).forEach((r) => {
        if (isOtherSupport(r)) cnt++;
      });
    });
    (post.originReplies || []).forEach((r) => {
      if (isOtherSupport(r)) cnt++;
    });
    return cnt;
  }

  function isSpecialDocEligibleV121(post) {
    if (!post || !post.id || post.status === 'resolved') return false;
    const fStats = (typeof getAuthorFollowupStatsV114 === 'function')
      ? getAuthorFollowupStatsV114(post)
      : { totalRecords: 1 + ((post.originReplies || []).length), distinctDays: 1 };
    const otherCmts = countOtherSupportCommentsV121(post);
    return fStats.totalRecords >= 2 && otherCmts >= 1;
  }

  function formatShortMonthDayV121(ts) {
    const d = new Date(Number(ts) || Date.now());
    return `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} 등록`;
  }

  function getSpecialDocAlertsV120() {
    const st = getAppState();
    const posts = (st && Array.isArray(st.posts)) ? st.posts : [];
    if (!posts.length) return [];
    const acc = getActiveAuthAccountV131();
    const myUid = (acc && acc.uid) || (st && st.user && (st.user.uid || st.user.accountId)) || '';
    const regMeta = (typeof window.getCurrentUserRegionMeta === 'function') ? window.getCurrentUserRegionMeta() : null;
    const myDong = regMeta && regMeta.confirmed ? String(regMeta.dong || '').replace(/\s+/g, '') : '';
    const seenList = getSeenSpecialDocsV120();
    const alerts = [];

    posts.forEach((p) => {
      if (!isSpecialDocEligibleV121(p)) return;
      const isAuthor = Boolean(myUid && p.authorAccountId && String(p.authorAccountId) === String(myUid));
      const pDong = String(p.adminDong || p.dong || '').replace(/\s+/g, '');
      const isSameDong = Boolean(myDong && pDong && myDong === pDong);
      if (!isAuthor && !isSameDong) return;

      const fStats = (typeof getAuthorFollowupStatsV114 === 'function')
        ? getAuthorFollowupStatsV114(p)
        : { totalRecords: 1 + ((p.originReplies || []).length), distinctDays: 1 };
      const kw = (typeof extractAutoPinKeyword === 'function') ? extractAutoPinKeyword(p) : (p.category || '소음');
      const snippet = String(p.content || '').replace(/\s+/g, ' ').trim().slice(0, 34);
      const metaLine = `${formatShortMonthDayV121(p.timestamp)} · "${snippet}${String(p.content || '').length > 34 ? '…' : ''}"`;

      // 1) 소음 피해 일지 — 제보자 본인 전용 (누적 2회 이상 + 타인 공감 댓글 1개 이상)
      if (isAuthor) {
        const key = 'log_' + p.id + '_' + fStats.totalRecords;
        alerts.push({
          key,
          type: 'log',
          postId: p.id,
          seen: seenList.includes(key),
          badge: 'AI 무료 특별 문서',
          freeText: '제보자 본인 전용 · 무료',
          title: `기록 ${fStats.totalRecords}회 누적 · [소음 피해 일지] 도착`,
          metaLine,
          desc: `집주인·경찰·분쟁조정위에 바로 보여주실 수 있도록 ${p.adminDong || ''} ${kw} 피해 이력을 시간순 이미지로 정리했습니다.`,
          cta: '소음 피해 일지 확인 · 갤러리 저장 →'
        });
      }

      // 2) 이웃 합류 QR 안내문 — 제보자 및 같은 동네 이웃 전체 개방 (누적 2회 이상 + 타인 공감 댓글 1개 이상)
      if (isAuthor || isSameDong) {
        const key = 'qr_' + p.id;
        alerts.push({
          key,
          type: 'qr',
          postId: p.id,
          seen: seenList.includes(key),
          badge: '이웃 합류 QR 안내문',
          freeText: '같은 동네 이웃 무료 공유',
          title: `${p.adminDong || '인근'} ${kw} · [익명 이웃 합류 QR 안내문]`,
          metaLine,
          desc: '비슷한 피해를 겪는 이웃이 함께 기록하면 해결 속도가 빨라집니다. 익명 QR 안내문 이미지를 저장해 활용해 보세요.',
          cta: 'QR 안내문 확인 · 갤러리 저장 →'
        });
      }
    });

    return alerts.slice(0, 6);
  }
  window.getSpecialDocAlertsV120 = getSpecialDocAlertsV120;

  function buildSpecialDocNotifCardsV120() {
    const list = getSpecialDocAlertsV120();
    if (!list.length) return '';
    const html = [
      '<div class="b180-ntf-wrap">',
      '  <div class="b180-ntf-sec-lbl">AI 무료 특별 문서 도착 (' + list.length + ')</div>'
    ];
    list.forEach((item) => {
      const cls = 'b180-ntf-card' + (item.type === 'qr' ? ' qr-card' : '') + (item.seen ? ' is-seen' : '');
      const dotHtml = item.seen ? '' : '<span class="b180-unread-dot" aria-label="미확인"></span>';
      html.push(
        '<button type="button" class="' + cls + '" data-b180-doc-type="' + escB169(item.type) + '" data-b180-post-id="' + escB169(item.postId) + '" data-b180-key="' + escB169(item.key) + '">' +
        dotHtml +
        '  <div class="b180-ntf-top">' +
        '    <span class="b180-ntf-badge">' + escB169(item.badge) + '</span>' +
        '    <span class="b180-ntf-free">' + escB169(item.freeText) + '</span>' +
        '  </div>' +
        '  <div class="b180-ntf-title">' + escB169(item.title) + '</div>' +
        (item.metaLine ? '  <div class="b180-ntf-meta">' + escB169(item.metaLine) + '</div>' : '') +
        '  <div class="b180-ntf-desc">' + escB169(item.desc) + '</div>' +
        '  <div class="b180-ntf-cta">' + escB169(item.cta) + '</div>' +
        '</button>'
      );
    });
    html.push('</div>');
    return html.join('');
  }
  window.buildSpecialDocNotifCardsV120 = buildSpecialDocNotifCardsV120;

  function renderSpecialDocSlotV120(post) {
    const slot = document.getElementById('v2-special-doc-slot');
    if (!slot || !post) return;
    const st = getAppState();
    const acc = getActiveAuthAccountV131();
    const myUid = (acc && acc.uid) || (st && st.user && (st.user.uid || st.user.accountId)) || '';
    const isAuthor = Boolean(myUid && post.authorAccountId && String(post.authorAccountId) === String(myUid));
    const regMeta = (typeof window.getCurrentUserRegionMeta === 'function') ? window.getCurrentUserRegionMeta() : null;
    const myDong = regMeta && regMeta.confirmed ? String(regMeta.dong || '').replace(/\s+/g, '') : '';
    const pDong = String(post.adminDong || post.dong || '').replace(/\s+/g, '');
    const isSameDong = Boolean(myDong && pDong && myDong === pDong);

    if ((!isAuthor && !isSameDong) || !isSpecialDocEligibleV121(post)) {
      slot.innerHTML = '';
      return;
    }

    const logBtn = isAuthor
      ? '<button type="button" class="b180-detail-btn log" onclick="window.openSpecialDocModalV120(\'log\',\'' + escB169(post.id) + '\')">소음 피해 일지 (무료)</button>'
      : '';
    const qrBtn = '<button type="button" class="b180-detail-btn qr" onclick="window.openSpecialDocModalV120(\'qr\',\'' + escB169(post.id) + '\')">이웃 합류 QR 안내문</button>';
    const desc = isAuthor
      ? '제보자님께 무료로 제공되는 53데시벨 특별 증거 정리 서비스입니다. 폰 화면에서 바로 확인하고 갤러리에 저장하세요.'
      : '같은 동네 이웃과 함께 기록을 모을 수 있도록 익명 이웃 합류 QR 안내문 이미지를 무료로 제공합니다.';

    slot.innerHTML =
      '<div class="b180-detail-box">' +
      '  <div class="b180-detail-card">' +
      '    <div class="b180-detail-head">' +
      '      <span class="b180-detail-tag">53dB 무료 특별 서비스</span>' +
      '      <span class="b180-detail-free">' + (isAuthor ? '제보자 전용 · 갤러리 저장' : '같은 동네 이웃 무료 공유') + '</span>' +
      '    </div>' +
      '    <div class="b180-detail-txt">' + desc + '</div>' +
      '    <div class="b180-detail-btns">' + logBtn + qrBtn + '</div>' +
      '  </div>' +
      '</div>';
  }
  window.renderSpecialDocSlotV120 = renderSpecialDocSlotV120;

  /* ---- Canvas Helpers for Crisp High-Res Korean Rendering ---- */
  function roundRectPathV120(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function wrapLinesV120(ctx, text, maxWidth) {
    const raw = String(text || '').replace(/\r/g, '');
    const paragraphs = raw.split('\n');
    const out = [];
    paragraphs.forEach((para) => {
      if (!para.trim()) { out.push(''); return; }
      let line = '';
      for (let i = 0; i < para.length; i++) {
        const ch = para[i];
        const test = line + ch;
        if (ctx.measureText(test).width > maxWidth && line.length > 0) {
          out.push(line);
          line = ch;
        } else {
          line = test;
        }
      }
      if (line) out.push(line);
    });
    return out;
  }

  function formatDateTimeKstV120(ts) {
    const d = new Date(Number(ts) || Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}.${m}.${day} ${hh}:${mm}`;
  }

  function renderDamageLogCanvasV120(post) {
    const W = 1080;
    const PAD = 56;
    const FONT = '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Malgun Gothic", sans-serif';
    const who = (typeof WHO_LEVELS !== 'undefined' && WHO_LEVELS[post.whoLevel]) ? WHO_LEVELS[post.whoLevel] : { db: '82dB', color: '#F59E0B' };
    const m = (typeof computePostMetrics === 'function') ? computePostMetrics(post) : { nri: 60, peakHour: post.hour || 1, participatingHouseholds: 1 };
    const fStats = (typeof getAuthorFollowupStatsV114 === 'function') ? getAuthorFollowupStatsV114(post) : { totalRecords: 1, distinctDays: 1 };
    const kw = (typeof extractAutoPinKeyword === 'function') ? extractAutoPinKeyword(post) : (post.category || '생활소음');

    // Gather timeline entries (origin + author followups)
    const entries = [{
      seq: 1,
      ts: Number(post.timestamp || Date.now()),
      label: '최초 제보',
      text: String(post.content || '')
    }];
    (post.originReplies || []).forEach((r) => {
      if (!r || r.isOpposite || r.isOppose) return;
      const isSelf = Boolean(r.isAuthorFollowup || (post.authorAccountId && r.actorId && String(r.actorId) === String(post.authorAccountId)));
      if (!isSelf) return;
      entries.push({
        seq: entries.length + 1,
        ts: Number(r.timestamp || Date.now()),
        label: '추가 기록',
        text: String(r.text || '')
      });
    });
    entries.sort((a, b) => a.ts - b.ts);
    entries.forEach((e, idx) => { e.seq = idx + 1; });

    // Measure text height first
    const measCanvas = document.createElement('canvas');
    const mctx = measCanvas.getContext('2d');
    mctx.font = `500 28px ${FONT}`;
    const textMaxW = W - PAD * 2 - 96;
    const entryLayouts = entries.map((e) => {
      const lines = wrapLinesV120(mctx, e.text, textMaxW);
      const boxH = 74 + lines.length * 42 + 26;
      return Object.assign({}, e, { lines, boxH });
    });

    const headerH = 220;
    const summaryH = 310;
    const timelineTitleH = 76;
    const timelineTotalH = entryLayouts.reduce((acc, it) => acc + it.boxH + 22, 0) + 40;
    const footerH = 150;
    const H = headerH + 34 + summaryH + 30 + timelineTitleH + timelineTotalH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#F2F4F6';
    ctx.fillRect(0, 0, W, H);

    // Top Navy Gradient Header
    const grad = ctx.createLinearGradient(0, 0, W, headerH);
    grad.addColorStop(0, '#132347');
    grad.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, headerH);

    // Brand badge
    roundRectPathV120(ctx, PAD, 46, 118, 46, 12);
    ctx.fillStyle = '#2563EB';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText('53dB', PAD + 26, 78);

    // Free Special Service Pill
    roundRectPathV120(ctx, W - PAD - 246, 46, 246, 44, 22);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText('무료 특별 증거 서비스', W - PAD - 224, 76);

    // Main Title
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('소음 피해 기록부 (공식 요약본)', PAD, 152);
    ctx.fillStyle = '#BFDBFE';
    ctx.font = `500 23px ${FONT}`;
    ctx.fillText('발급일시: ' + formatDateTimeKstV120(Date.now()) + '  |  53데시벨 (53db.kr)', PAD, 192);

    // Summary Card
    let y = headerH + 34;
    roundRectPathV120(ctx, PAD, y, W - PAD * 2, summaryH, 24);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.stroke();

    const locText = post.space === 'indoor'
      ? `${post.adminDong || ''} · ${post.bldgName || post.roadAddr || '실내'} (${post.floor ? post.floor + '층' : '호수 비공개'})`
      : `${post.adminDong || ''} · ${post.roadAddr || '실외'}`;
    ctx.fillStyle = '#191F28';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(kw, PAD + 34, y + 62);

    // dB Badge
    const dbColor = Number(post.whoLevel) === 3 ? '#DC2626' : (Number(post.whoLevel) === 1 ? '#2563EB' : '#D97706');
    const kwW = ctx.measureText(kw).width;
    roundRectPathV120(ctx, PAD + 34 + kwW + 16, y + 30, 114, 42, 21);
    ctx.fillStyle = dbColor;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 23px ${FONT}`;
    ctx.fillText(who.db || '82dB', PAD + 34 + kwW + 40, y + 59);

    ctx.fillStyle = '#475569';
    ctx.font = `600 25px ${FONT}`;
    ctx.fillText('발생 위치: ' + locText + ' (호수 비공개)', PAD + 34, y + 114);
    ctx.fillText('작성자 표기: ' + (post.author || '제보자') + '  ·  빈도: ' + (post.day || '반복'), PAD + 34, y + 152);

    // 4-Metric Grid
    const peakStr = (typeof formatKoreanHour === 'function') ? formatKoreanHour(m.peakHour) : `${m.peakHour}시`;
    const metrics4 = [
      { k: '누적 기록', v: `${entries.length}회` },
      { k: '기록 일수', v: `${Math.max(1, fStats.distinctDays || 1)}일` },
      { k: '신뢰지수 NRI', v: `${m.nri || 55}점` },
      { k: '집중 시간대', v: peakStr }
    ];
    const gridW = (W - PAD * 2 - 68 - 36) / 4;
    metrics4.forEach((mt, idx) => {
      const gx = PAD + 34 + idx * (gridW + 12);
      const gy = y + 184;
      roundRectPathV120(ctx, gx, gy, gridW, 96, 16);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.font = `600 21px ${FONT}`;
      ctx.fillText(mt.k, gx + 18, gy + 36);
      ctx.fillStyle = '#1E3A8A';
      ctx.font = `800 30px ${FONT}`;
      ctx.fillText(mt.v, gx + 18, gy + 78);
    });

    // Timeline Section
    y += summaryH + 30;
    ctx.fillStyle = '#191F28';
    ctx.font = `800 32px ${FONT}`;
    ctx.fillText(`시간순 피해 기록 타임라인 (총 ${entries.length}회)`, PAD, y + 44);
    y += timelineTitleH;

    entryLayouts.forEach((it) => {
      roundRectPathV120(ctx, PAD, y, W - PAD * 2, it.boxH, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Seq badge
      roundRectPathV120(ctx, PAD + 28, y + 22, 110, 38, 10);
      ctx.fillStyle = it.seq === 1 ? '#1E3A8A' : '#EFF6FF';
      ctx.fill();
      ctx.fillStyle = it.seq === 1 ? '#FFFFFF' : '#1D4ED8';
      ctx.font = `800 22px ${FONT}`;
      ctx.fillText(`${it.seq}회차`, PAD + 49, y + 49);

      ctx.fillStyle = '#64748B';
      ctx.font = `600 23px ${FONT}`;
      ctx.fillText(`${it.label}  ·  ${formatDateTimeKstV120(it.ts)}`, PAD + 154, y + 49);

      ctx.fillStyle = '#191F28';
      ctx.font = `500 28px ${FONT}`;
      it.lines.forEach((ln, li) => {
        ctx.fillText(ln, PAD + 32, y + 102 + li * 42);
      });
      y += it.boxH + 22;
    });

    // Footer
    y += 18;
    ctx.fillStyle = '#475569';
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('본 문서는 53데시벨(53db.kr)에 실시간 기록된 피해 이력을 바탕으로', PAD, y + 32);
    ctx.fillText('제보자님께 무료로 제공되는 증거 정리 서비스입니다.', PAD, y + 66);

    return canvas.toDataURL('image/png');
  }

  function renderSolidarityQrCanvasV120(post) {
    const W = 1080;
    const H = 1480;
    const PAD = 58;
    const FONT = '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Malgun Gothic", sans-serif';
    const who = (typeof WHO_LEVELS !== 'undefined' && WHO_LEVELS[post.whoLevel]) ? WHO_LEVELS[post.whoLevel] : { db: '82dB' };
    const kw = (typeof extractAutoPinKeyword === 'function') ? extractAutoPinKeyword(post) : (post.category || '생활소음');
    const hourStr = (typeof formatKoreanHour === 'function') ? formatKoreanHour(post.hour) : `${post.hour || 1}시`;
    const shareUrl = `https://53db.kr/app.html?post=${encodeURIComponent(post.id)}`;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#F2F4F6';
    ctx.fillRect(0, 0, W, H);

    // Top Navy Header Bar
    const grad = ctx.createLinearGradient(0, 0, W, 310);
    grad.addColorStop(0, '#0B1B44');
    grad.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 310);

    // Brand Pill
    roundRectPathV120(ctx, W / 2 - 140, 44, 280, 46, 23);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.fillStyle = '#DBEAFE';
    ctx.font = `800 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('53데시벨 · 익명 이웃 연대', W / 2, 76);

    // Approved Headline
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 62px ${FONT}`;
    ctx.fillText('혹시 소음으로 힘드신가요?', W / 2, 178);

    ctx.fillStyle = '#FDE047';
    ctx.font = `700 31px ${FONT}`;
    ctx.fillText('혼자 참지 마세요 · 익명으로 함께 기록하면 해결됩니다', W / 2, 246);

    // Central Event Card
    const cardY = 354;
    const cardH = 384;
    roundRectPathV120(ctx, PAD, cardY, W - PAD * 2, cardH, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Event Badge Line
    ctx.fillStyle = '#1E3A8A';
    ctx.font = `800 36px ${FONT}`;
    ctx.fillText(`${kw}  ·  ${post.day || '반복'} ${hourStr}  ·  ${who.db || '82dB'}`, W / 2, cardY + 78);

    ctx.fillStyle = '#191F28';
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText('현재 인근에서 소음 피해 기록이 누적되고 있습니다.', W / 2, cardY + 146);

    // 3 Anonymity Checks
    const checks = ['호수·신원 완전 비공개', '1분 간편 참여', '변호사 비용 0원'];
    const chkW = (W - PAD * 2 - 80 - 32) / 3;
    checks.forEach((txt, idx) => {
      const cx = PAD + 40 + idx * (chkW + 16);
      const cy = cardY + 206;
      roundRectPathV120(ctx, cx, cy, chkW, 126, 18);
      ctx.fillStyle = '#EFF6FF';
      ctx.fill();
      ctx.strokeStyle = '#BFDBFE';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#1D4ED8';
      ctx.font = `800 32px ${FONT}`;
      ctx.fillText('✓', cx + chkW / 2, cy + 52);
      ctx.fillStyle = '#0F172A';
      ctx.font = `800 24px ${FONT}`;
      ctx.fillText(txt, cx + chkW / 2, cy + 98);
    });

    // Bottom QR Card
    const qrCardY = cardY + cardH + 34;
    const qrCardH = 650;
    roundRectPathV120(ctx, PAD, qrCardY, W - PAD * 2, qrCardH, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Draw real scannable QR code using qrcode-generator
    const qrSize = 400;
    const qrX = (W - qrSize) / 2;
    const qrY = qrCardY + 56;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36);

    if (typeof window.qrcode === 'function') {
      const qr = window.qrcode(0, 'M');
      qr.addData(shareUrl);
      qr.make();
      const count = qr.getModuleCount();
      const cell = qrSize / count;
      ctx.fillStyle = '#0B1B44';
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(qrX + c * cell, qrY + r * cell, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
    } else {
      ctx.strokeStyle = '#0B1B44';
      ctx.lineWidth = 4;
      ctx.strokeRect(qrX, qrY, qrSize, qrSize);
      ctx.fillStyle = '#0B1B44';
      ctx.font = `700 28px ${FONT}`;
      ctx.fillText('53db.kr', W / 2, qrY + qrSize / 2);
    }

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 32px ${FONT}`;
    ctx.fillText('카메라로 QR을 비추면 해당 소음 기록으로 바로 연결됩니다', W / 2, qrY + qrSize + 76);

    ctx.fillStyle = '#1D4ED8';
    ctx.font = `800 28px ${FONT}`;
    ctx.fillText('53db.kr  (53데시벨 · 무료 시민 소음 해결 플랫폼)', W / 2, qrY + qrSize + 132);
    ctx.textAlign = 'left';

    return canvas.toDataURL('image/png');
  }

  let b180ReturnToNotifV122 = false;

  function closeSpecialDocModalV120(skipReturn) {
    const el = document.getElementById(B180_MODAL_ID);
    if (el) el.remove();
    if (!skipReturn && b180ReturnToNotifV122) {
      b180ReturnToNotifV122 = false;
      const ntf = document.getElementById(B169_NOTIF_ID);
      if (ntf) {
        ntf.hidden = false;
        try { renderNotifSheetBodyV113(); } catch (e) {}
      }
    }
  }

  function downloadDataUrlV120(dataUrl, filename) {
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 120);
      if (typeof showToast === 'function') {
        showToast('갤러리(다운로드 앨범)에 이미지가 저장되었습니다.');
      }
    } catch (e) {
      if (typeof showToast === 'function') {
        showToast('위 이미지를 꾹 눌러 갤러리에 저장해 주세요.');
      }
    }
  }

  function openSpecialDocModalV120(type, postId, seenKey) {
    injectB180StylesV120();
    if (seenKey) markSpecialDocSeenV120(seenKey);
    const st = getAppState();
    const post = (st && Array.isArray(st.posts)) ? st.posts.find((p) => p && p.id === postId) : null;
    if (!post) {
      if (typeof showToast === 'function') showToast('해당 소음 기록을 찾을 수 없습니다.');
      return;
    }

    // Remember if opened from notif modal, then hide notif temporarily
    const ntf = document.getElementById(B169_NOTIF_ID);
    const openedFromNotif = Boolean(ntf && !ntf.hidden);
    if (openedFromNotif) ntf.hidden = true;

    closeSpecialDocModalV120(true);
    b180ReturnToNotifV122 = openedFromNotif;
    const isLog = type === 'log';
    const dataUrl = isLog ? renderDamageLogCanvasV120(post) : renderSolidarityQrCanvasV120(post);
    const fileName = isLog
      ? `53데시벨_소음피해일지_${post.adminDong || '기록'}.png`
      : `53데시벨_이웃합류QR안내문_${post.adminDong || '안내'}.png`;
    const shareUrl = `https://53db.kr/app.html?post=${encodeURIComponent(post.id)}`;

    const overlay = document.createElement('div');
    overlay.id = B180_MODAL_ID;
    overlay.innerHTML =
      '<div class="b180-modal-panel" role="dialog" aria-modal="true">' +
      '  <div class="b180-modal-head">' +
      '    <span class="b180-modal-title">' + (isLog ? '소음 피해 일지 (무료 특별 서비스)' : '이웃 합류 QR 안내문') + '</span>' +
      '    <button type="button" class="b180-modal-close" id="b180-btn-close" aria-label="닫기">&times;</button>' +
      '  </div>' +
      '  <div class="b180-modal-body">' +
      '    <img src="' + dataUrl + '" alt="53데시벨 문서 이미지" class="b180-preview-img" />' +
      '  </div>' +
      '  <div class="b180-modal-foot">' +
      '    <div class="b180-foot-btns">' +
      '      <button type="button" class="b180-btn-save" id="b180-btn-save">내 폰 갤러리에 저장하기</button>' +
      (isLog ? '' : '      <button type="button" class="b180-btn-share" id="b180-btn-share">카톡·문자 공유</button>') +
      '    </div>' +
      '    <div class="b180-foot-hint">버튼이 안 눌리면 위 이미지를 꾹 눌러 저장하세요.</div>' +
      '  </div>' +
      '</div>';

    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeSpecialDocModalV120(); });
    const closeBtn = overlay.querySelector('#b180-btn-close');
    if (closeBtn) closeBtn.onclick = closeSpecialDocModalV120;
    const saveBtn = overlay.querySelector('#b180-btn-save');
    if (saveBtn) saveBtn.onclick = () => downloadDataUrlV120(dataUrl, fileName);

    const shareBtn = overlay.querySelector('#b180-btn-share');
    if (shareBtn) {
      shareBtn.onclick = async () => {
        const shareText = `혹시 소음으로 힘드신가요? 53데시벨에서 익명으로 함께 기록해 주세요.\n${shareUrl}`;
        if (navigator.share) {
          try {
            await navigator.share({ title: '53데시벨 이웃 합류 안내', text: '혹시 소음으로 힘드신가요? 익명으로 함께 기록해 주세요.', url: shareUrl });
            return;
          } catch (e) {}
        }
        try {
          await navigator.clipboard.writeText(shareText);
          if (typeof showToast === 'function') showToast('공유 링크가 복사되었습니다. 카톡·문자에 붙여넣어 주세요.');
        } catch (e) {
          if (typeof showToast === 'function') showToast('링크: ' + shareUrl);
        }
      };
    }
  }
  window.openSpecialDocModalV120 = openSpecialDocModalV120;

  function setupB180SpecialDocsV120() {
    injectB180StylesV120();
    // Delegate click on premium notification cards inside #modal-b168-notif
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-b180-doc-type]') : null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const dType = btn.getAttribute('data-b180-doc-type');
      const pid = btn.getAttribute('data-b180-post-id');
      const key = btn.getAttribute('data-b180-key');
      openSpecialDocModalV120(dType, pid, key);
    }, true);

    // Close modal on hardware back button
    window.addEventListener('popstate', () => {
      if (document.getElementById(B180_MODAL_ID)) {
        closeSpecialDocModalV120();
      }
    });

    // Deep-link ?post=<id> auto-open when scanned from QR code
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const deepPostId = sp.get('post');
      if (deepPostId) {
        let tries = 0;
        const timer = setInterval(() => {
          tries++;
          const st = getAppState();
          const found = st && Array.isArray(st.posts) && st.posts.find((p) => p && p.id === deepPostId);
          if (found && typeof window.openDetailV2 === 'function') {
            clearInterval(timer);
            try {
              const sp2 = new URLSearchParams(window.location.search || '');
              sp2.delete('post');
              const qs = sp2.toString();
              window.history.replaceState({}, '', window.location.pathname + (qs ? '?' + qs : '') + (window.location.hash || ''));
            } catch (e) {}
            window.openDetailV2(deepPostId, false);
          } else if (tries >= 35) {
            clearInterval(timer);
          }
        }, 250);
      }
    } catch (e) {}

    // Periodically refresh bell pulse after posts/auth finish loading
    setTimeout(updateNotifDotB169, 900);
    setTimeout(updateNotifDotB169, 2500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPatchV110);
  } else {
    initPatchV110();
  }
})();

