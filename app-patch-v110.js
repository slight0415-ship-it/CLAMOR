/* 53데시벨 v1.1.0 경량 패치 (분석팝업 사라짐 버그 완벽 수정 + 신뢰지수 NRI 14px 가독성 개선 + 스플래시 고화질/통일 + 변호사 매칭 사전동의 + 112 고도화) */
(function () {
  'use strict';

  const MANUAL_LOC_KEY = '53db_manual_loc_v1';
  const CONSENT_LOC_KEY = '53db_lawyer_consents_v1';
  const NEW_LOGO_SRC = './icon-192.png?v=1.1.0';
  const OLD_LOGO_SIG = 'UklGRkoxAABXRUJQ';
  const IS_DESKTOP = !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  const SPLASH_HD_MAP = {
    2: { png: './splash-2.png?v=1.1.0', jpg: './splash-2.jpg?v=1.1.0', pos: 'top center' },
    3: { png: './splash-3.png?v=1.1.0', jpg: './splash-3.jpg?v=1.1.0', pos: 'center center' },
    4: { png: './splash-4.png?v=1.1.0', jpg: './splash-4.jpg?v=1.1.0', pos: 'top center' }
  };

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
    } catch (err) {
      console.warn('[53dB v1.1.0] UI patch warning:', err);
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
     0-1. 스플래시(온보딩) 1~4번 UI·문구 수정 + 고화질 강제교체 및 크기 100% 통일
     ========================================================================= */
  function isVisibleEl(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  }

  function applyUnifiedPreview(img, slideNum) {
    const cfg = SPLASH_HD_MAP[slideNum];
    if (!img || !cfg) return;
    if (img.dataset.patchedSplashLogoV9) return;

    img.dataset.hdSlide = String(slideNum);

    if (img.dataset.previewStyledV9 !== String(slideNum)) {
      img.dataset.previewStyledV9 = String(slideNum);
      const frame = img.parentElement;
      if (frame && frame.tagName === 'DIV' && frame.querySelectorAll('img').length === 1) {
        setImp(frame, 'width', '244px');
        setImp(frame, 'height', '432px');
        setImp(frame, 'min-width', '244px');
        setImp(frame, 'max-width', '74vw');
        setImp(frame, 'max-height', '52vh');
        setImp(frame, 'margin', '14px auto 0 auto');
        setImp(frame, 'padding', '0');
        setImp(frame, 'overflow', 'hidden');
        setImp(frame, 'border-radius', '24px');
        setImp(frame, 'background', '#FFFFFF');
        setImp(frame, 'border', '1px solid #E2E8F0');
        setImp(frame, 'box-shadow', '0 12px 30px rgba(15, 23, 42, 0.10)');
        setImp(frame, 'display', 'flex');
        setImp(frame, 'align-items', 'flex-start');
        setImp(frame, 'justify-content', 'center');
        setImp(frame, 'box-sizing', 'border-box');
      }

      setImp(img, 'width', '100%');
      setImp(img, 'height', '100%');
      setImp(img, 'max-width', 'none');
      setImp(img, 'max-height', 'none');
      setImp(img, 'object-fit', 'cover');
      setImp(img, 'object-position', cfg.pos);
      setImp(img, 'display', 'block');
      setImp(img, 'border-radius', '0');
      setImp(img, 'margin', '0');
      setImp(img, 'filter', 'none');
    }

    const curSrc = img.getAttribute('src') || '';
    if (curSrc.includes(`splash-${slideNum}.`)) return;
    if (img.dataset.hdLoading === String(slideNum)) return;
    img.dataset.hdLoading = String(slideNum);

    const tryLoad = (url, fallbackUrl) => {
      const tester = new Image();
      tester.onload = () => {
        if (img.dataset.hdSlide === String(slideNum)) {
          img.src = url;
        }
      };
      tester.onerror = () => {
        if (fallbackUrl) tryLoad(fallbackUrl, null);
      };
      tester.src = url;
    };
    tryLoad(cfg.png, cfg.jpg);
  }

  function patchSplashPreviewImages(splashRoot) {
    const allImgs = Array.from(splashRoot.querySelectorAll('img')).filter((img) => {
      if (img.dataset.patchedSplashLogoV9) return false;
      const src = img.getAttribute('src') || '';
      if (src.includes('icon-192') || src.includes('icon-512')) return false;
      return true;
    });

    if (allImgs.length === 0) return;

    if (allImgs.length >= 3) {
      applyUnifiedPreview(allImgs[0], 2);
      applyUnifiedPreview(allImgs[1], 3);
      applyUnifiedPreview(allImgs[2], 4);
      return;
    }

    const fullText = (splashRoot.innerText || splashRoot.textContent || '');
    let activeSlide = 0;
    if (fullText.includes('우리 동네 소음지도')) activeSlide = 2;
    else if (fullText.includes('실시간 소음 패턴 분석')) activeSlide = 3;
    else if (fullText.includes('변호사가 직접 찾아옵니다') || fullText.includes('변호사가 먼저 찾아와')) activeSlide = 4;

    if (activeSlide) {
      const targetImg = allImgs.find(isVisibleEl) || allImgs[0];
      if (targetImg) applyUnifiedPreview(targetImg, activeSlide);
    }
  }

  function patchOnboardingUI() {
    const splashRoot = document.getElementById('screen-splash');
    if (!splashRoot || splashRoot.hidden || !isVisibleEl(splashRoot)) return;

    if (!splashRoot.dataset.bgPatchedV9) {
      splashRoot.dataset.bgPatchedV9 = '1';
      setImp(splashRoot, 'background', '#FFFFFF');
      setImp(splashRoot, 'background-color', '#FFFFFF');
    }

    const allEls = splashRoot.querySelectorAll('div, section, p, h1, h2, h3, span');

    allEls.forEach((el) => {
      const txt = (el.textContent || '').trim();

      if (el.childElementCount === 0 && txt.includes('참지 말고 기록하고')) {
        el.textContent = '더이상 참지마세요.';
        el.style.cssText = 'font-size:16px; font-weight:600; color:#475569; text-align:center; margin-bottom:6px; letter-spacing:-0.02em;';

        const nextEl = el.nextElementSibling;
        if (nextEl && (nextEl.textContent || '').trim() === '53데시벨') {
          nextEl.innerHTML = '주민들과 소음피해를<br>공유하세요.';
          nextEl.style.cssText = 'font-size:22px; font-weight:800; color:#0F172A; text-align:center; line-height:1.35; letter-spacing:-0.03em; margin:0 auto;';
        }
      }

      if (el.childElementCount === 0 && txt === 'WHO 환경소음 가이드라인') {
        if (!el.dataset.patchedWhoV9) {
          el.dataset.patchedWhoV9 = '1';

          setImp(el, 'display', 'inline-block');
          setImp(el, 'margin', '0 0 10px 0');

          const cardBox = el.closest('div[style], div[class]') || el.parentElement;
          if (cardBox) {
            setImp(cardBox, 'background', 'transparent');
            setImp(cardBox, 'background-color', 'transparent');
            setImp(cardBox, 'box-shadow', 'none');
            setImp(cardBox, 'border', 'none');
            setImp(cardBox, 'border-radius', '0');
            setImp(cardBox, 'width', '100%');
            setImp(cardBox, 'max-width', '340px');
            setImp(cardBox, 'box-sizing', 'border-box');
            setImp(cardBox, 'padding', '0 24px');
            setImp(cardBox, 'margin', '44px auto 0 auto');
            setImp(cardBox, 'text-align', 'left');
            setImp(cardBox, 'display', 'flex');
            setImp(cardBox, 'flex-direction', 'column');
            setImp(cardBox, 'align-items', 'flex-start');

            cardBox.querySelectorAll('p, div, span').forEach((child) => {
              if (child !== el) {
                setImp(child, 'text-align', 'left');
                setImp(child, 'word-break', 'keep-all');
              }
            });

            const slideWrap = cardBox.parentElement;
            if (slideWrap) {
              setImp(slideWrap, 'background', '#FFFFFF');
              const centerImg = slideWrap.querySelector('img');
              if (centerImg && !centerImg.dataset.patchedSplashLogoV9) {
                centerImg.dataset.patchedSplashLogoV9 = '1';

                const logoWrap = document.createElement('div');
                logoWrap.style.cssText = 'display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%; margin:24px auto 0 auto;';

                centerImg.parentNode.insertBefore(logoWrap, centerImg);
                logoWrap.appendChild(centerImg);

                centerImg.src = NEW_LOGO_SRC;
                setImp(centerImg, 'width', '76px');
                setImp(centerImg, 'height', '76px');
                setImp(centerImg, 'max-width', '76px');
                setImp(centerImg, 'max-height', '76px');
                setImp(centerImg, 'border-radius', '18px');
                setImp(centerImg, 'box-shadow', '0 6px 18px rgba(11, 27, 68, 0.14)');
                setImp(centerImg, 'display', 'block');
                setImp(centerImg, 'margin', '0 auto 12px auto');

                const brandLabel = document.createElement('div');
                brandLabel.textContent = '53데시벨';
                brandLabel.style.cssText = 'font-size:18px; font-weight:800; color:#0F172A; text-align:center; letter-spacing:-0.02em;';
                logoWrap.appendChild(brandLabel);
              }
            }
          }
        }
      }

      if (el.childElementCount === 0 && txt === '피해주민 수임료 0원') {
        el.textContent = '기록이 모여 시작되는 무료 법률 대응';
      }
      if (el.childElementCount === 0 && txt === '변호사가 먼저 찾아와 해결해요') {
        el.innerHTML = '누적된 피해 사례,<br>변호사가 직접 찾아옵니다';
        el.style.lineHeight = '1.35';
      }
    });

    patchSplashPreviewImages(splashRoot);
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
        policyVersion: 'v1.1.0'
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
     0-3. 신뢰지수(NRI) 카드 가독성 및 레이아웃 전면 개선 (50대+ 시인성 기준 14px 유지)
          - 반드시 최하위 텍스트 요소(120자 이하 · 내부 div/p 없음)만 대상으로 하여
            모달 전체가 숨겨지는 오류를 원천 차단
     ========================================================================= */
  function patchNRICardReadability() {
    const scopes = document.querySelectorAll('[id*="modal"], [class*="modal"], [id*="analysis"], [id*="pattern"], [id*="sheet"]');
    const searchRoots = scopes.length ? scopes : [document.body];

    searchRoots.forEach((root) => {
      if (!root || root.hidden || root.id === 'screen-splash') return;
      const rootTxt = root.textContent || '';
      if (!rootTxt.includes('WHO Lden') || !rootTxt.includes('ISO 1996-1')) return;

      const candidates = root.querySelectorAll('div, p, span');
      candidates.forEach((el) => {
        if (el.dataset.nriPatchedV10) return;

        // 핵심 안전장치 1: 최하위 텍스트 노드(작은 기준 문구 1개)만 정확히 선택
        if (el.querySelectorAll('div, p, section, article, ul, li').length > 0) return;
        const txt = (el.textContent || '').trim();
        if (txt.length === 0 || txt.length > 120) return;
        if (!txt.includes('WHO Lden') || !txt.includes('ISO 1996-1')) return;
        if (Array.from(el.children).some((c) => (c.textContent || '').includes('WHO Lden'))) return;

        // 핵심 안전장치 2: 전체 모달이 아닌 '다크블루 신뢰지수 카드' 내부 컨테이너만 정확히 탐색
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
        if (!foundCard) return;

        el.dataset.nriPatchedV10 = '1';

        // 1) 좁은 우측 칸의 원본 이어쓰기 기준 문구(해당 작은 텍스트 1개만) 숨기기
        setImp(el, 'display', 'none');

        // 2) 우측 점수 합산 박스 가독성 개선 (14px 유지, 항목별 좌·우 정렬)
        const scoreBox = el.parentElement;
        if (scoreBox && scoreBox !== foundCard && !scoreBox.dataset.scoreBoxV10 && (scoreBox.textContent || '').length < 250) {
          scoreBox.dataset.scoreBoxV10 = '1';
          setImp(scoreBox, 'padding', '12px 14px');

          const siblings = Array.from(scoreBox.children).filter((c) => c !== el);
          siblings.forEach((sib) => {
            if (sib.querySelectorAll('div, p').length > 0) return;
            const sTxt = (sib.textContent || '').trim();
            if (sTxt.length > 0 && sTxt.length < 120 && sTxt.includes('충격') && sTxt.includes('+')) {
              const parts = sTxt.split('+').map((p) => p.trim()).filter(Boolean);
              if (parts.length >= 2) {
                sib.innerHTML = parts.map((p) => {
                  const m = p.match(/^(.+?)\s+(\d+.*)$/);
                  if (m) {
                    return `<div style="display:flex; justify-content:space-between; align-items:center; padding:2px 0; font-size:14px; line-height:1.45; color:#F8FAFC;"><span style="color:#CBD5E1; font-weight:500;">${m[1]}</span><span style="font-weight:800; color:#FFFFFF;">${m[2]}</span></div>`;
                  }
                  return `<div style="padding:2px 0; font-size:14px; line-height:1.45; font-weight:700; color:#F8FAFC;">${p}</div>`;
                }).join('');
              } else {
                setImp(sib, 'font-size', '14px');
                setImp(sib, 'line-height', '1.5');
                setImp(sib, 'color', '#F8FAFC');
              }
            }
          });
        }

        // 3) 다크블루 카드 내부에 전체 가로 폭(Full-width) 공신력 기준 독립 박스 삽입 (14px · 3줄 분리)
        if (!foundCard.querySelector('.nri-standards-fullwidth-v10')) {
          const stdBox = document.createElement('div');
          stdBox.className = 'nri-standards-fullwidth-v10';
          stdBox.style.cssText = [
            'width:100%', 'box-sizing:border-box',
            'margin:12px 0 6px 0', 'padding:12px 14px',
            'border-radius:12px',
            'background:rgba(255, 255, 255, 0.08)',
            'border:1px solid rgba(255, 255, 255, 0.14)',
            'text-align:left'
          ].join(';');

          stdBox.innerHTML = [
            '<div style="font-size:13px; font-weight:700; color:#93C5FD; margin-bottom:8px; letter-spacing:-0.01em;">공신력 산출 기준</div>',
            '<div style="display:flex; flex-direction:column; gap:6px; font-size:14px; font-weight:600; color:#F1F5F9; line-height:1.45; letter-spacing:-0.01em;">',
            '  <div><span style="color:#60A5FA; margin-right:6px;">•</span>WHO 환경소음 기준 (Lden 53dB · Lnight)</div>',
            '  <div><span style="color:#60A5FA; margin-right:6px;">•</span>ISO 1996-1 충격음 보정 (K<sub>I</sub>)</div>',
            '  <div><span style="color:#60A5FA; margin-right:6px;">•</span>환경부 야간 소음 기준</div>',
            '</div>'
          ].join('');

          let targetRow = null;
          Array.from(foundCard.children).forEach((child) => {
            if (!targetRow && (child.textContent || '').includes('이웃 교차검증')) {
              targetRow = child;
            }
          });

          if (targetRow) {
            targetRow.insertAdjacentElement('beforebegin', stdBox);
          } else {
            foundCard.appendChild(stdBox);
          }
        }

        // 4) 카드 하단 정보 줄(이웃 교차검증 · 위치 확인)도 14px로 시인성 통일
        Array.from(foundCard.children).forEach((child) => {
          const t = child.textContent || '';
          if (t.includes('이웃 교차검증') || t.includes('위치 확인')) {
            setImp(child, 'font-size', '14px');
            child.querySelectorAll('span, div').forEach((sub) => {
              setImp(sub, 'font-size', '14px');
            });
          }
        });
      });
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
