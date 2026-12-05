/* 53데시벨 v1.0.1 경량 패치 (112 문자 신고 고도화 + PC 위치 오차 방어) */
(function () {
  'use strict';

  const MANUAL_LOC_KEY = '53db_manual_loc_v1';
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

    // 1) 발생 시각 + 반복 패턴
    const dayStr = post.day || '반복 발생';
    const peakH = (metrics && typeof metrics.peakHour === 'number')
      ? metrics.peakHour
      : (typeof post.hour === 'number' ? post.hour : null);
    const hourStr = (peakH !== null)
      ? (typeof formatKoreanHour === 'function' ? formatKoreanHour(peakH) : `${String(peakH).padStart(2, '0')}시`)
      : '';
    const patternStr = hourStr ? ` (패턴: ${dayStr} · ${hourStr} 집중)` : ` (패턴: ${dayStr})`;

    // 2) 출동 가능한 전체 주소 조합 (도로명 + 지번 + 건물명 + 층수)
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

    // 3) AI 규칙 기반 사건 내용 요약 (본문 + 이웃 댓글 키워드 분석)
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

    // 본문 핵심 요약 (호수 직접 표기만 안전하게 순화)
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

    // 편집 가능한 textarea 생성 (기존 #sms-preview-text는 숨겨 호환성 유지)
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

    // 복사 버튼이 수정된 textarea 내용을 복사하도록 덮어쓰기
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

    // 모달이 열릴 때마다 최신 분석 문구로 자동 채우기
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
    // 1) 오차 500m 초과 IP 좌표 차단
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

    // 2) 지도 초기화 후 사용자가 직접 이동한 위치 기억 + PC 재접속 시 복원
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

      // 드래그 이동 종료 시 현재 중심 좌표 저장
      kakao.maps.event.addListener(st.map, 'dragend', () => {
        const c = st.map.getCenter();
        saveManualLocation(c.getLat(), c.getLng());
      });

      // PC 환경: 저장된 수동 위치가 있으면 즉시 복원, 없고 제보가 있으면 첫 제보 위치로 이동
      if (IS_DESKTOP) {
        const saved = loadManualLocation();
        const target = saved || (st.posts && st.posts.length > 0 && st.posts[0].lat && st.posts[0].lng
          ? { lat: st.posts[0].lat, lng: st.posts[0].lng }
          : null);

        if (target) {
          st.centerLat = target.lat;
          st.centerLng = target.lng;
          st.map.setCenter(new kakao.maps.LatLng(target.lat, target.lng));
          if (typeof syncDongLabel === 'function') syncDongLabel(target.lat, target.lng);
          if (typeof renderHome === 'function') renderHome();
        }
      }
    }, 400);

    // 20초 후 폴링 자동 종료
    setTimeout(() => clearInterval(pollMap), 20000);
  }

  function initPatch() {
    setup112Upgrade();
    setupLocationGuard();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPatch);
  } else {
    initPatch();
  }
})();
