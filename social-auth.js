/* ==========================================================================
   53데시벨 (53dB) v1.2.1 소셜 로그인(카카오·네이버) + 이메일 인증 연동 모듈
   - Cloudflare Workers 중계 서버(decibel-auth) + Firebase Custom Token 인증
   - 기존 index.html 본문을 건드리지 않고 </body> 직전 1줄 연결로 동작
   ========================================================================== */
(function () {
  'use strict';

  const SOCIAL_CONFIG = {
    VERSION: 'v1.2.1',
    WORKER_URL: 'https://decibel-auth.53decibel-official.workers.dev',
    REDIRECT_URI: 'https://53db.kr/app.html',
    KAKAO_REST_API_KEY: 'd96f62f502c3ee1ab40567b45a99e338',
    NAVER_CLIENT_ID: 'iHL8cdni9ndvxNIXnVuj'
  };

  function notify(msg) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg);
    } else {
      alert(msg);
    }
  }

  function randomState(prefix) {
    const rand = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    return prefix + '_' + rand;
  }

  /* 화면 내 버전 표기를 v1.0.0으로 자동 동기화 */
  function syncVersionBadges() {
    if (document.title && document.title.includes('v0.9.6')) {
      document.title = document.title.replace('v0.9.6', SOCIAL_CONFIG.VERSION);
    }
    const selectors = ['.sp-ver-pill', '.ver-mini-tag', '#btn-ver-secret-tap', '#screen-auth span'];
    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (el.childNodes.length === 1 && el.textContent.trim() === 'v0.9.6') {
          el.textContent = SOCIAL_CONFIG.VERSION;
        }
      });
    });
  }

  /* 카카오·네이버 버튼 전용 스타일 주입 */
  function injectSocialStyles() {
    if (document.getElementById('social-auth-style')) return;
    const style = document.createElement('style');
    style.id = 'social-auth-style';
    style.textContent = `
      .btn-social-oauth {
        width: 100%;
        height: 48px;
        border-radius: 12px;
        font-size: 15.5px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 9px;
        cursor: pointer;
        border: none;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
        transition: opacity 0.15s ease;
      }
      .btn-social-oauth:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      .btn-kakao-oauth {
        background: #FEE500;
        color: #191919;
      }
      .btn-naver-oauth {
        background: #03C75A;
        color: #FFFFFF;
      }
      .social-loading-mask {
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: rgba(15, 23, 42, 0.56);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
      }
      .social-loading-box {
        background: #FFFFFF;
        color: #0F172A;
        padding: 20px 24px;
        border-radius: 16px;
        font-size: 15px;
        font-weight: 800;
        text-align: center;
        box-shadow: 0 14px 32px rgba(15, 23, 42, 0.28);
      }
    `;
    document.head.appendChild(style);
  }

  function showLoadingMask(text) {
    hideLoadingMask();
    const mask = document.createElement('div');
    mask.id = 'social-auth-loading';
    mask.className = 'social-loading-mask';
    mask.innerHTML = `<div class="social-loading-box">${text}</div>`;
    document.body.appendChild(mask);
  }

  function hideLoadingMask() {
    const el = document.getElementById('social-auth-loading');
    if (el) el.remove();
  }

  function checkAgreement() {
    const chk = document.getElementById('chk-auth-agree');
    if (chk && !chk.checked) {
      notify('개인정보처리방침 및 위치기반서비스 약관에 동의해 주세요.');
      return false;
    }
    return true;
  }

  function startKakaoLogin() {
    if (!checkAgreement()) return;
    const stateToken = randomState('kakao');
    try {
      sessionStorage.setItem('53db_oauth_provider', 'kakao');
      sessionStorage.setItem('53db_oauth_state', stateToken);
    } catch (e) {}

    const params = new URLSearchParams({
      client_id: SOCIAL_CONFIG.KAKAO_REST_API_KEY,
      redirect_uri: SOCIAL_CONFIG.REDIRECT_URI,
      response_type: 'code',
      state: stateToken
    });
    window.location.href = 'https://kauth.kakao.com/oauth/authorize?' + params.toString();
  }

  function startNaverLogin() {
    if (!checkAgreement()) return;
    const stateToken = randomState('naver');
    try {
      sessionStorage.setItem('53db_oauth_provider', 'naver');
      sessionStorage.setItem('53db_oauth_state', stateToken);
    } catch (e) {}

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: SOCIAL_CONFIG.NAVER_CLIENT_ID,
      redirect_uri: SOCIAL_CONFIG.REDIRECT_URI,
      state: stateToken
    });
    window.location.href = 'https://nid.naver.com/oauth2.0/authorize?' + params.toString();
  }

  /* 로그인 화면(#screen-auth)에 카카오·네이버 버튼 자동 배치 */
  function mountSocialButtons() {
    const googleBtn = document.getElementById('btn-google-login');
    if (!googleBtn || !googleBtn.parentElement) return;
    if (document.getElementById('btn-kakao-login')) return;

    const kakaoBtn = document.createElement('button');
    kakaoBtn.type = 'button';
    kakaoBtn.id = 'btn-kakao-login';
    kakaoBtn.className = 'btn-social-oauth btn-kakao-oauth';
    kakaoBtn.innerHTML = `
      <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#191919" d="M12 3C6.48 3 2 6.58 2 11c0 2.83 1.87 5.31 4.68 6.72-.2.74-.72 2.68-.83 3.1-.13.52.19.51.4.37.16-.11 2.62-1.78 3.68-2.5.67.1 1.37.15 2.07.15 5.52 0 10-3.58 10-8S17.52 3 12 3z"/>
      </svg>
      <span>카카오 계정으로 시작하기</span>
    `;
    kakaoBtn.addEventListener('click', startKakaoLogin);

    const naverBtn = document.createElement('button');
    naverBtn.type = 'button';
    naverBtn.id = 'btn-naver-login';
    naverBtn.className = 'btn-social-oauth btn-naver-oauth';
    naverBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#FFFFFF" d="M16.27 12.84L7.46 2H2v20h5.73V11.16L16.54 22H22V2h-5.73v10.84z"/>
      </svg>
      <span>네이버 계정으로 시작하기</span>
    `;
    naverBtn.addEventListener('click', startNaverLogin);

    googleBtn.parentElement.insertBefore(kakaoBtn, googleBtn);
    googleBtn.parentElement.insertBefore(naverBtn, googleBtn);
  }

  /* OAuth 리다이렉트 복귀 처리 (카카오·네이버 인가 코드 → Cloudflare Worker → Firebase 로그인) */
  async function handleSocialOAuthCallback() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const oauthState = params.get('state') || '';
    const oauthError = params.get('error');
    const fromRootCallback = params.get('from_root') === '1';

    if (!code && !oauthError) return;

    // 새로고침 시 만료된 인가 코드 재전송 방지
    try {
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (e) {}

    if (oauthError) {
      notify('소셜 로그인이 취소되었거나 실패했습니다.');
      if (typeof window.goScreen === 'function') window.goScreen('screen-auth');
      return;
    }

    let provider = '';
    if (oauthState.startsWith('kakao_')) {
      provider = 'kakao';
    } else if (oauthState.startsWith('naver_')) {
      provider = 'naver';
    } else {
      try {
        provider = sessionStorage.getItem('53db_oauth_provider') || '';
      } catch (e) {}
    }

    if (!provider) {
      notify('로그인 공급자 정보를 확인할 수 없습니다. 다시 시도해 주세요.');
      if (typeof window.goScreen === 'function') window.goScreen('screen-auth');
      return;
    }

    const providerLabel = provider === 'kakao' ? '카카오' : '네이버';
    showLoadingMask(`${providerLabel} 계정으로 로그인 중입니다...`);

    try {
      const res = await fetch(SOCIAL_CONFIG.WORKER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          code,
          state: oauthState,
          redirectUri: fromRootCallback ? 'https://53db.kr/' : SOCIAL_CONFIG.REDIRECT_URI
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.customToken) {
        throw new Error(data.error || `${providerLabel} 인증 서버 응답 오류`);
      }

      if (typeof firebase === 'undefined' || !firebase.auth) {
        throw new Error('Firebase 인증 모듈이 준비되지 않았습니다.');
      }

      const cred = await firebase.auth().signInWithCustomToken(data.customToken);
      const fbUser = cred && cred.user;

      // 소셜 프로필 보조 정보 저장 (이메일·제공자 기록)
      if (fbUser && data.user && firebase.firestore) {
        try {
          await firebase.firestore().collection('users').doc(fbUser.uid).set(
            {
              provider: data.user.provider || provider,
              email: data.user.email || '',
              socialName: data.user.displayName || '',
              updatedAt: Date.now()
            },
            { merge: true }
          );
        } catch (dbErr) {
          console.warn('social user profile sync skipped:', dbErr);
        }
      }

      try {
        sessionStorage.removeItem('53db_oauth_provider');
        sessionStorage.removeItem('53db_oauth_state');
      } catch (e) {}

      hideLoadingMask();
      notify(`${providerLabel} 로그인 완료!`);

      if (typeof window.goScreen === 'function') {
        window.goScreen('screen-main');
      }
    } catch (err) {
      console.error('Social OAuth Error:', err);
      hideLoadingMask();
      notify(`${providerLabel} 로그인 실패: ${err && err.message ? err.message : '다시 시도해 주세요.'}`);
      if (typeof window.goScreen === 'function') {
        window.goScreen('screen-auth');
      }
    }
  }


  /* [v1.2.1] 무료 이메일 6자리 본인인증 Worker 연동 (카카오·네이버·구글 전 회원 공통) */
  window.DB53_WORKER_URL = SOCIAL_CONFIG.WORKER_URL;

  window.sendEmailOtpV113 = async function (email, uid) {
    const res = await fetch(SOCIAL_CONFIG.WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'send_email_otp',
        email: String(email || '').trim(),
        uid: String(uid || '').trim()
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || '인증번호 메일 발송에 실패했습니다.');
    }
    return data;
  };

  window.verifyEmailOtpV113 = async function (email, uid, code, otpToken) {
    const res = await fetch(SOCIAL_CONFIG.WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'verify_email_otp',
        email: String(email || '').trim(),
        uid: String(uid || '').trim(),
        code: String(code || '').trim(),
        otpToken: String(otpToken || '').trim()
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok || !data.verified) {
      throw new Error(data.error || '인증번호가 일치하지 않습니다.');
    }
    return data;
  };

  function init() {
    injectSocialStyles();
    syncVersionBadges();
    mountSocialButtons();
    handleSocialOAuthCallback();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
