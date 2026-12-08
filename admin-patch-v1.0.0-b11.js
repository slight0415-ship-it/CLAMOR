/* 53데시벨 관리자 대시보드 경량 패치 (admin-patch-v1.0.0-b11.js)
 * - [v1.0.0+b11 수정] 변호사 매칭 시 승인자(approvedBy) 필드를 제외해 관리자 계정이 타 변호사로 오매칭되는 버그 원천 차단 + 신규 회원 권한 버튼 자동 갱신
 * - [v1.0.0+b10 수정] 관리자 계정(53decibel.official@gmail.com) 순차번호를 '주민1'(residentSeq: 1)로 자동 보정 및 전체 초기화 시 카운터 1로 리셋
 * - [v1.0.0+b9 신규] '🧹 테스트 전체 초기화 (관리자만 유지)' 버튼 추가 (posts·comments·consents·reviews·lawyers·일반회원 users 일괄 삭제)
 * - [v1.0.0+b9 수정] 가입 회원 구성 합계 불일치(겸임 괄호 표기) 및 가입 회원 관리 '관리자 (0)' 카운팅 버그 수정
 * - [v1.0.0+b8 신규] 1클릭 '테스트 소음 데이터 안전 초기화' 버튼 추가 (posts/comments/consents/reviews만 삭제, users·lawyers 100% 보존)
 * - [v1.0.0+b8 신규] 관리자 계정(53decibel.official@gmail.com)도 2호 변호사 겸임 지정·해제 가능 (admin.html 관리자 권한 유지)
 * - [v7 유지] '가입 회원 관리' 탭 회원 구분 뱃지·구분 필터·권한 관리 버튼
 * - admin.html 본문 수정 없이 </body> 위 1줄 연결만으로 동작
 * - 1) [v5 핵심] Firebase Auth 로그인 완료 후 자동 재조회 + 즉시 패널 렌더링 (빈 화면/미표시 원천 차단)
 * - 2) [v5 핵심] 필드명 무관(Deep Scan) 승인 변호사(lawyers) ↔ 가입 회원(users) 자동 매칭·동기화
 * - 3) [v5 핵심] 댓글 서브컬렉션(posts/{id}/comments)까지 포함해 누적 댓글·대댓글 정확 집계
 * - 4) [회원별 활동 현황] 1클릭 '변호사 지정 / 시민으로 변경' 버튼 + 상단·하단 카운트 실시간 동기화
 * - 5) 변호사 매칭 시 연락처 제3자 제공 사전 동의(lawyer_match_consents) 조회 · 1클릭 복사 · CSV 추출
 */
(function () {
  'use strict';

  const PANEL_ID = 'admin-patch-engagement-panel';
  const STYLE_ID = 'admin-patch-b11-style';
  const ADMIN_EMAILS = ['53decibel.official@gmail.com'];

  let cachedData = {
    users: [],
    posts: [],
    lawyers: [],
    consents: [],
    activeTab: 'activity',
    membersRoleFilter: 'all',
    lastUpdated: null,
    loading: true,
    errorMsg: '',
    lawyerColName: 'lawyers',
    unlinkedApprovedLawyers: [],
    syncStatusMsg: ''
  };

  let isLoadingNow = false;
  let isMutatingDom = false;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toMillis(ts) {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts;
    if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
    if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  function fmtTime(ts) {
    const ms = toMillis(ts);
    if (!ms) return '-';
    const d = new Date(ms);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function collectStringsDeep(obj, depth) {
    const out = [];
    if (!obj || typeof obj !== 'object' || (depth || 0) > 2) return out;
    Object.keys(obj).forEach((k) => {
      const v = obj[k];
      if (typeof v === 'string' && v.trim()) {
        out.push(v.trim());
      } else if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.toMillis !== 'function') {
        collectStringsDeep(v, (depth || 0) + 1).forEach((s) => out.push(s));
      }
    });
    return out;
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      `#${PANEL_ID} {`,
      '  background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px;',
      '  padding: 20px 22px; margin: 20px 0; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);',
      '  font-family: inherit; color: #0F172A; box-sizing: border-box;',
      '}',
      `#${PANEL_ID} .ap-head {`,
      '  display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px;',
      '}',
      `#${PANEL_ID} .ap-title { font-size: 16px; font-weight: 800; color: #0F172A; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }`,
      `#${PANEL_ID} .ap-ver { font-size: 11.5px; font-weight: 800; color: #166534; background: #DCFCE7; border: 1px solid #86EFAC; padding: 2px 9px; border-radius: 999px; }`,
      `#${PANEL_ID} .ap-sub { font-size: 12.5px; color: #64748B; margin-top: 3px; }`,
      `#${PANEL_ID} .ap-sync-ok {`,
      '  background: #F0FDF4; border: 1px solid #BBF7D0; color: #166534; border-radius: 11px;',
      '  padding: 9px 13px; margin-bottom: 14px; font-size: 12.5px; font-weight: 700;',
      '}',
      `#${PANEL_ID} .ap-alert {`,
      '  display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;',
      '  background: #FFFBEB; border: 1px solid #FDE68A; color: #92400E; border-radius: 12px;',
      '  padding: 11px 14px; margin-bottom: 14px; font-size: 13px; font-weight: 600;',
      '}',
      `#${PANEL_ID} .ap-kpis {`,
      '  display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 16px;',
      '}',
      `#${PANEL_ID} .ap-kpi {`,
      '  background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 14px;',
      '}',
      `#${PANEL_ID} .ap-kpi-lbl { font-size: 12px; font-weight: 700; color: #64748B; margin-bottom: 4px; }`,
      `#${PANEL_ID} .ap-kpi-val { font-size: 22px; font-weight: 900; color: #0F172A; line-height: 1.2; }`,
      `#${PANEL_ID} .ap-kpi-desc { font-size: 12px; color: #475569; margin-top: 4px; }`,
      `#${PANEL_ID} .ap-tabs {`,
      '  display: flex; gap: 8px; flex-wrap: wrap; border-bottom: 1px solid #E2E8F0; padding-bottom: 10px; margin-bottom: 14px;',
      '}',
      `#${PANEL_ID} .ap-tab {`,
      '  border: 1px solid #CBD5E1; background: #FFFFFF; color: #475569; border-radius: 999px;',
      '  padding: 6px 14px; font-size: 13px; font-weight: 700; cursor: pointer;',
      '}',
      `#${PANEL_ID} .ap-tab.active { background: #1E3A8A; border-color: #1E3A8A; color: #FFFFFF; }`,
      `#${PANEL_ID} .ap-btn {`,
      '  border: 1px solid #CBD5E1; background: #FFFFFF; color: #1E293B; border-radius: 8px;',
      '  padding: 6px 12px; font-size: 12.5px; font-weight: 700; cursor: pointer;',
      '}',
      `#${PANEL_ID} .ap-btn-primary { background: #1E3A8A; border-color: #1E3A8A; color: #FFFFFF; }`,
      `#${PANEL_ID} .ap-btn-purple { background: #6D28D9; border-color: #6D28D9; color: #FFFFFF; }`,
      `#${PANEL_ID} .ap-btn-danger { background: #FFF1F2; border-color: #FECDD3; color: #BE123C; }`,
      `#${PANEL_ID} .ap-btn-danger:hover { background: #FFE4E6; }`,
      `#${PANEL_ID} .ap-head-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }`,
      `#${PANEL_ID} .ap-table-wrap { overflow-x: auto; }`,
      `#${PANEL_ID} table { width: 100%; border-collapse: collapse; font-size: 13px; }`,
      `#${PANEL_ID} th {`,
      '  text-align: left; padding: 9px 10px; background: #F8FAFC; color: #475569;',
      '  font-weight: 700; border-bottom: 1px solid #E2E8F0; white-space: nowrap;',
      '}',
      `#${PANEL_ID} td {`,
      '  padding: 10px; border-bottom: 1px solid #F1F5F9; color: #1E293B; vertical-align: middle;',
      '}',
      `#${PANEL_ID} .ap-badge {`,
      '  display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 700; white-space: nowrap;',
      '}',
      `#${PANEL_ID} .ap-b-blue { background: #DBEAFE; color: #1E40AF; }`,
      `#${PANEL_ID} .ap-b-green { background: #DCFCE7; color: #166534; }`,
      `#${PANEL_ID} .ap-b-purple { background: #F3E8FF; color: #6B21A8; }`,
      `#${PANEL_ID} .ap-b-amber { background: #FEF3C7; color: #92400E; }`,
      `#${PANEL_ID} .ap-b-gray { background: #F1F5F9; color: #475569; }`,
      `#${PANEL_ID} .ap-empty { padding: 26px 12px; text-align: center; color: #94A3B8; font-size: 13.5px; }`,
      /* v7: 가입 회원 관리 탭 회원 구분 뱃지 · 필터 바 · 강조 스타일 */
      '#ap7-members-filter-bar {',
      '  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;',
      '  gap: 8px; padding: 10px 14px; margin-bottom: 12px; background: #F8FAFC;',
      '  border: 1px solid #E2E8F0; border-radius: 12px; box-sizing: border-box;',
      '}',
      '.ap7-filter-group { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }',
      '.ap7-filter-btn {',
      '  border: 1px solid #CBD5E1; background: #FFFFFF; color: #475569; border-radius: 999px;',
      '  padding: 5px 13px; font-size: 12.5px; font-weight: 700; cursor: pointer; transition: all 0.14s;',
      '}',
      '.ap7-filter-btn.active { background: #1E3A8A; border-color: #1E3A8A; color: #FFFFFF; }',
      '.ap7-filter-btn.active-lawyer { background: #6D28D9; border-color: #6D28D9; color: #FFFFFF; }',
      '.ap7-role-badge {',
      '  display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 999px;',
      '  font-size: 12px; font-weight: 800; white-space: nowrap; letter-spacing: -0.02em;',
      '}',
      '.ap7-b-purple { background: #F3E8FF; color: #6D28D9; border: 1px solid #DDD6FE; }',
      '.ap7-b-amber { background: #FEF3C7; color: #92400E; border: 1px solid #FDE68A; }',
      '.ap7-b-blue { background: #EFF6FF; color: #1E40AF; border: 1px solid #BFDBFE; }',
      '.ap7-b-gray { background: #F1F5F9; color: #334155; border: 1px solid #CBD5E1; }',
      '.ap7-role-sub { font-size: 11.5px; font-weight: 700; color: #5B21B6; margin-top: 3px; white-space: nowrap; }',
      '.ap7-role-sub.muted { color: #64748B; font-weight: 600; }',
      'tr.ap7-lawyer-row { background-color: #FAF5FF !important; }',
      'tr.ap7-admin-row { background-color: #F8FAFC !important; }',
      '.ap7-act-btn {',
      '  border: 1px solid #CBD5E1; background: #FFFFFF; color: #334155; border-radius: 8px;',
      '  padding: 5px 10px; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap;',
      '}',
      '.ap7-act-btn.promote { background: #6D28D9; border-color: #6D28D9; color: #FFFFFF; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function getDbInstance() {
    try {
      if (typeof db !== 'undefined' && db && typeof db.collection === 'function') return db;
    } catch (e) {}
    try {
      if (typeof firebase !== 'undefined' && firebase.firestore) return firebase.firestore();
    } catch (e) {}
    return null;
  }

  function getAuthInstance() {
    try {
      if (typeof auth !== 'undefined' && auth && typeof auth.onAuthStateChanged === 'function') return auth;
    } catch (e) {}
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) return firebase.auth();
    } catch (e) {}
    return null;
  }

  async function safeGetCollectionWithName(dbInst, names) {
    for (let i = 0; i < names.length; i++) {
      try {
        const snap = await dbInst.collection(names[i]).get();
        if (snap && snap.docs && snap.docs.length > 0) {
          return {
            name: names[i],
            docs: snap.docs.map((d) => Object.assign({ _id: d.id }, d.data() || {}))
          };
        }
      } catch (e) {}
    }
    return { name: names[0], docs: [] };
  }

  function isApprovedLawyerDoc(l) {
    if (!l) return false;
    const st = String(l.status || l.state || l.approvalStatus || '').toLowerCase();
    return l.approved === true || l.isApproved === true || l.verified === true || !!l.approvedAt ||
      st === 'approved' || st === 'active' || st === 'verified' || st === 'complete' || st === 'completed' || st === 'ok' ||
      st.includes('승인');
  }

  function isAdminUser(u) {
    const role = String(u.role || u.userType || u.type || '').toLowerCase();
    const email = String(u.email || '').toLowerCase().trim();
    return role.includes('admin') || role.includes('master') || u.isAdmin === true || ADMIN_EMAILS.includes(email);
  }

  function normalizeName(s) {
    return String(s || '').replace(/변호사/g, '').replace(/\s+/g, '').trim().toLowerCase();
  }

  const LAWYER_OWNER_UID_KEYS = ['ownerUid', 'uid', 'userId', 'applicantUid', 'lawyerUid', 'createdByUid'];
  const LAWYER_OWNER_EMAIL_KEYS = ['ownerEmail', 'email', 'userEmail', 'applicantEmail', 'lawyerEmail'];

  function getLawyerOwnerIdentity(l) {
    if (!l || typeof l !== 'object') return { uids: [], emails: [] };
    const uids = LAWYER_OWNER_UID_KEYS.map((k) => String(l[k] || '').trim()).filter((v) => v.length >= 6);
    const emails = LAWYER_OWNER_EMAIL_KEYS.map((k) => String(l[k] || '').toLowerCase().trim()).filter((v) => v.includes('@'));
    return { uids, emails };
  }

  function matchLawyerToUser(l, u) {
    if (!l || !u) return false;
    const uIds = [u._id, u.uid, u.userId].filter(Boolean).map((x) => String(x).trim());
    const uEmail = String(u.email || '').toLowerCase().trim();
    const owner = getLawyerOwnerIdentity(l);

    for (let i = 0; i < uIds.length; i++) {
      if (uIds[i].length >= 6 && owner.uids.includes(uIds[i])) return true;
    }
    if (uEmail && uEmail.includes('@') && owner.emails.includes(uEmail)) return true;

    // 명시적 소유자 UID/이메일이 다른 계정으로 존재하는 경우 이름 일치 폴백 금지
    if (owner.uids.length > 0 || owner.emails.length > 0) return false;

    const lName = normalizeName(l.name || l.lawyerName || l.applicantName);
    const uNames = [u.name, u.displayName, u.nickname].filter(Boolean).map(normalizeName);
    if (lName && lName.length >= 2 && uNames.includes(lName)) return true;

    return false;
  }

  async function syncApprovedLawyersToUsers(dbInst, users, lawyers) {
    const approvedLawyers = lawyers.filter(isApprovedLawyerDoc);
    const unlinked = [];
    const linkedNames = [];

    for (let i = 0; i < approvedLawyers.length; i++) {
      const l = approvedLawyers[i];
      const lName = l.name || l.lawyerName || l.applicantName || '승인 변호사';
      // 관리자 계정(53decibel.official@gmail.com)도 2호 변호사 겸임 매칭 허용
      const matchedUser = users.find((u) => matchLawyerToUser(l, u));

      if (matchedUser) {
        linkedNames.push(`${lName} (${matchedUser.email || matchedUser.nickname || matchedUser._id})`);
        const isAdm = isAdminUser(matchedUser);
        const targetRole = isAdm ? (matchedUser.role || 'admin') : 'lawyer';
        const curRole = String(matchedUser.role || '').toLowerCase();
        const needsUpdate =
          (!isAdm && curRole !== 'lawyer') ||
          matchedUser.isLawyer !== true ||
          matchedUser.lawyerApproved !== true ||
          matchedUser.lawyerId !== l._id;

        matchedUser.role = targetRole;
        matchedUser.isLawyer = true;
        matchedUser.lawyerApproved = true;
        matchedUser.lawyerId = l._id;
        matchedUser.lawyerName = lName;

        if (needsUpdate && dbInst) {
          try {
            const payload = {
              role: targetRole,
              isLawyer: true,
              lawyerApproved: true,
              lawyerId: l._id,
              lawyerName: lName,
              updatedAt: new Date().toISOString()
            };
            if (isAdm) payload.isAdmin = true;
            await dbInst.collection('users').doc(matchedUser._id).set(payload, { merge: true });
          } catch (err) {
            console.warn('[admin-patch v1.0.0+b11] user role sync warning:', err);
          }
        }
      } else {
        unlinked.push(l);
      }
    }

    // 기존 버그(approvedBy 오매칭)로 타인 변호사 문서에 잘못 연결된 관리자 계정 자동 복구
    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      if (!isAdminUser(u)) continue;
      if (!u.isLawyer && !u.lawyerApproved && !u.lawyerId) continue;
      const linkedDoc = lawyers.find((l) => l._id === u.lawyerId || matchLawyerToUser(l, u));
      if (linkedDoc && !matchLawyerToUser(linkedDoc, u)) {
        u.isLawyer = false;
        u.lawyerApproved = false;
        u.lawyerId = '';
        u.lawyerName = '';
        u.role = 'admin';
        if (dbInst) {
          try {
            await dbInst.collection('users').doc(u._id).set({
              role: 'admin',
              isAdmin: true,
              isLawyer: false,
              lawyerApproved: false,
              lawyerId: '',
              lawyerName: '',
              updatedAt: new Date().toISOString()
            }, { merge: true });
          } catch (err) {}
        }
      }
    }

    cachedData.unlinkedApprovedLawyers = unlinked;
    cachedData.syncStatusMsg = linkedNames.length > 0
      ? `✓ 승인 변호사 권한 동기화 완료: ${linkedNames.join(', ')}`
      : '';
  }

  async function toggleUserLawyerRole(userDocId, makeLawyer) {
    const dbInst = getDbInstance();
    if (!dbInst) return;
    const u = cachedData.users.find((x) => String(x._id) === String(userDocId));
    if (!u) {
      alert('가입 회원(users) 문서가 있는 계정만 등급을 변경할 수 있습니다.');
      return;
    }

    const isAdm = isAdminUser(u);
    const approvedLawyers = cachedData.lawyers.filter(isApprovedLawyerDoc);
    // 이미 다른 회원과 연결되지 않은 승인 변호사 문서를 우선 선택 (1호·2호 변호사 충돌 방지)
    const directMatched = approvedLawyers.find((l) => matchLawyerToUser(l, u)) || null;
    const unlinkedFirst = cachedData.unlinkedApprovedLawyers[0] || null;
    const targetLawyer = directMatched || unlinkedFirst || null;

    if (makeLawyer) {
      const lName = targetLawyer ? (targetLawyer.name || targetLawyer.lawyerName || '승인 변호사') : (u.lawyerName || '입점 변호사');
      const admNote = isAdm ? '\n※ 관리자 센터(admin.html) 운영 권한은 그대로 유지되며 앱에서 변호사 2호로 활동할 수 있습니다.' : '';
      if (!confirm(`[${u.nickname || u.name || u.email}] 계정을 변호사(${lName}) 권한으로 지정하시겠습니까?\n지정 즉시 해당 계정으로 로그인 시 변호사 전용 맵 접근이 허용됩니다.${admNote}`)) return;

      try {
        const payload = {
          role: isAdm ? (u.role || 'admin') : 'lawyer',
          isLawyer: true,
          lawyerApproved: true,
          lawyerId: targetLawyer ? targetLawyer._id : (u.lawyerId || ''),
          lawyerName: lName,
          updatedAt: new Date().toISOString()
        };
        if (isAdm) payload.isAdmin = true;
        await dbInst.collection('users').doc(u._id).set(payload, { merge: true });

        if (targetLawyer && targetLawyer._id) {
          await dbInst.collection(cachedData.lawyerColName || 'lawyers').doc(targetLawyer._id).set({
            uid: u._id,
            userId: u._id,
            userEmail: u.email || '',
            approved: true,
            status: 'approved'
          }, { merge: true });
        }
        alert('변호사 권한 지정 및 계정 연결이 완료되었습니다.');
        await loadAllData();
      } catch (err) {
        alert('권한 저장 중 오류가 발생했습니다: ' + (err && err.message ? err.message : err));
      }
    } else {
      const revokeLabel = isAdm ? '변호사 겸임 권한을 해제(관리자 유지)' : '일반 시민으로 변경';
      if (!confirm(`[${u.nickname || u.name || u.email}] 계정의 ${revokeLabel}하시겠습니까?`)) return;
      try {
        const payload = {
          role: isAdm ? 'admin' : 'citizen',
          isLawyer: false,
          lawyerApproved: false,
          lawyerId: '',
          lawyerName: '',
          updatedAt: new Date().toISOString()
        };
        if (isAdm) payload.isAdmin = true;
        await dbInst.collection('users').doc(u._id).set(payload, { merge: true });
        alert(isAdm ? '변호사 겸임이 해제되었습니다. (관리자 권한 유지)' : '일반 시민으로 변경되었습니다.');
        await loadAllData();
      } catch (err) {
        alert('권한 변경 중 오류가 발생했습니다: ' + (err && err.message ? err.message : err));
      }
    }
  }

  /* =========================================================================
     b8 신규: 테스트 소음 데이터 안전 초기화 (users · lawyers 100% 보존)
     ========================================================================= */
  async function deleteCollectionWithSubcomments(dbInst, colName, hasCommentsSub) {
    let deleted = 0;
    try {
      const snap = await dbInst.collection(colName).get();
      if (!snap || !snap.docs || snap.docs.length === 0) return 0;
      for (let i = 0; i < snap.docs.length; i++) {
        const doc = snap.docs[i];
        if (hasCommentsSub) {
          try {
            const subSnap = await dbInst.collection(colName).doc(doc.id).collection('comments').get();
            if (subSnap && subSnap.docs) {
              for (let j = 0; j < subSnap.docs.length; j++) {
                await subSnap.docs[j].ref.delete();
                deleted++;
              }
            }
          } catch (e) {}
        }
        await doc.ref.delete();
        deleted++;
      }
    } catch (e) {
      console.warn('[admin-patch v1.0.0+b11] delete collection warning:', colName, e);
    }
    return deleted;
  }

  async function resetTestNoiseDataSafe() {
    const dbInst = getDbInstance();
    if (!dbInst) {
      alert('Firestore 연결을 확인할 수 없습니다.');
      return;
    }

    const msg1 = [
      '⚠️ 테스트 소음 데이터를 안전 초기화합니다.',
      '',
      '[삭제 대상]',
      '• 소음 제보 (posts 및 하위 댓글 comments)',
      '• 변호사 매칭 연락처 동의 (lawyer_match_consents)',
      '• 변호사 만족도 후기 (lawyer_reviews)',
      '',
      '[100% 보존 대상]',
      '• 가입 회원 6명 (users) — 절대 삭제 안 됨',
      '• 입점 변호사 (lawyers) — 절대 삭제 안 됨',
      '',
      '계속 진행하시겠습니까?'
    ].join('\n');

    if (!confirm(msg1)) return;

    const typed = prompt('실수 방지를 위해 아래 입력칸에 "초기화" 세 글자를 정확히 입력해 주세요.');
    if (typed !== '초기화') {
      alert('초기화가 취소되었습니다.');
      return;
    }

    const btn = document.getElementById('ap-btn-reset-data');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '초기화 진행 중...';
    }

    try {
      let totalDeleted = 0;
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'posts', true);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'noise_posts', true);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'reports', true);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'comments', false);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'lawyer_match_consents', false);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'lawyer_reviews', false);

      // 브라우저 로컬 테스트 캐시도 동시 정리
      try {
        [
          '53db_lawyer_consents_v1',
          '53db_lawyer_claims_v1',
          '53db_lawyer_reviews_v1',
          '53db_legal_votes_v1',
          '53db_strict_vote_b137'
        ].forEach((k) => localStorage.removeItem(k));
      } catch (e) {}

      alert(`✅ 테스트 소음 데이터 초기화 완료! (총 ${totalDeleted}건 삭제)\n\n• 가입 회원(users) 및 입점 변호사(lawyers)는 안전하게 보존되었습니다.\n• 페이지 새로고침 후 깨끗한 상태에서 데이터를 새로 입력해 주세요.`);
      await loadAllData();
      try {
        const refTop = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').trim().includes('새로고침'));
        if (refTop) refTop.click();
      } catch (e) {}
    } catch (err) {
      alert('초기화 중 오류가 발생했습니다: ' + (err && err.message ? err.message : err));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '🗑️ 테스트 데이터 초기화';
      }
    }
  }


  async function resetAllTestDataExceptAdminB9() {
    const dbInst = getDbInstance();
    if (!dbInst) {
      alert('Firestore 연결을 확인할 수 없습니다.');
      return;
    }

    const msg1 = [
      '⚠️ [전체 초기화] 관리자 계정 1개만 남기고 모든 테스트 데이터를 영구 삭제합니다.',
      '',
      '[삭제 대상]',
      '• 소음 제보 (posts 및 하위 댓글 comments)',
      '• 변호사 매칭 연락처 동의 (lawyer_match_consents)',
      '• 변호사 만족도 후기 (lawyer_reviews)',
      '• 입점 변호사 전체 (lawyers)',
      '• 관리자(53decibel.official@gmail.com)를 제외한 가입 회원 전체 (users)',
      '',
      '[유지 대상]',
      '• 플랫폼 관리자 계정 1개 (53decibel.official@gmail.com) — 순수 관리자로 정리',
      '',
      '정말 진행하시겠습니까?'
    ].join('\n');

    if (!confirm(msg1)) return;

    const typed = prompt('실수 방지를 위해 아래 입력칸에 "전체초기화" 다섯 글자를 정확히 입력해 주세요.');
    if (typed !== '전체초기화') {
      alert('전체 초기화가 취소되었습니다.');
      return;
    }

    const btn = document.getElementById('ap-btn-reset-all');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '전체 초기화 중...';
    }

    try {
      let totalDeleted = 0;
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'posts', true);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'noise_posts', true);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'reports', true);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'comments', false);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'lawyer_match_consents', false);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'lawyer_reviews', false);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'lawyers', false);
      totalDeleted += await deleteCollectionWithSubcomments(dbInst, 'lawyer_applications', false);

      // users 컬렉션: 관리자(53decibel.official@gmail.com) 제외 전원 삭제 + 관리자는 순수 관리자 상태로 초기화
      try {
        const uSnap = await dbInst.collection('users').get();
        if (uSnap && uSnap.docs) {
          for (let i = 0; i < uSnap.docs.length; i++) {
            const doc = uSnap.docs[i];
            const data = doc.data() || {};
            const email = String(data.email || '').toLowerCase().trim();
            if (ADMIN_EMAILS.includes(email)) {
              await doc.ref.set({
                role: 'admin',
                isAdmin: true,
                isLawyer: false,
                lawyerApproved: false,
                lawyerId: '',
                lawyerName: '',
                residentSeq: 1,
                seq: 1,
                updatedAt: new Date().toISOString()
              }, { merge: true });
            } else {
              await doc.ref.delete();
              totalDeleted++;
            }
          }
        }
      } catch (e) {
        console.warn('[admin-patch v1.0.0+b11] users reset warning:', e);
      }

      try {
        [
          '53db_lawyer_consents_v1',
          '53db_lawyer_claims_v1',
          '53db_lawyer_reviews_v1',
          '53db_legal_votes_v1',
          '53db_strict_vote_b137'
        ].forEach((k) => localStorage.removeItem(k));
      } catch (e) {}

      alert(`✅ 테스트 전체 초기화 완료! (총 ${totalDeleted}건 삭제)\n\n• 관리자(53decibel.official@gmail.com) 1개만 남기고 소음 제보·입점 변호사·테스트 회원이 모두 삭제되었습니다.\n• 이메일/구글 로그인 테스트 계정까지 완전히 지우시려면 우측 상단 [Firebase Auth 콘솔 ↗]에서도 관리자 외 계정을 삭제해 주세요.`);
      await loadAllData();
      try {
        const refTop = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').trim().includes('새로고침'));
        if (refTop) refTop.click();
      } catch (e) {}
    } catch (err) {
      alert('전체 초기화 중 오류가 발생했습니다: ' + (err && err.message ? err.message : err));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '🧹 전체 초기화 (관리자만 유지)';
      }
    }
  }

  function isLawyerUser(u, approvedLawyers) {
    const role = String(u.role || u.userType || u.type || '').toLowerCase();
    if (role.includes('lawyer') || role.includes('변호사') || u.isLawyer === true || u.lawyerApproved === true) return true;
    return approvedLawyers.some((l) => matchLawyerToUser(l, u));
  }

  function computeAnalytics() {
    const { users, posts, lawyers, consents } = cachedData;
    const approvedLawyers = lawyers.filter(isApprovedLawyerDoc);

    let citizenCount = 0;
    let lawyerUserCount = 0;
    let adminCount = 0;
    let dualAdminLawyerCount = 0;

    const memberMap = new Map();
    const ensureMember = (key, fallbackName, fallbackEmail, userDocId) => {
      const k = String(key || '').trim();
      if (!k) return null;
      if (!memberMap.has(k)) {
        memberMap.set(k, {
          key: k,
          userDocId: userDocId || '',
          name: fallbackName || '주민',
          email: fallbackEmail || '',
          role: '시민',
          posts: 0,
          comments: 0,
          empathy: 0,
          legal: 0,
          consent: false,
          lastActive: 0
        });
      }
      return memberMap.get(k);
    };

    users.forEach((u) => {
      const uid = String(u._id || u.uid || u.email || '');
      const m = ensureMember(uid, u.nickname || u.displayName || u.name || '가입 회원', u.email || '', u._id);
      if (!m) return;
      const isAdm = isAdminUser(u);
      const isLaw = isLawyerUser(u, approvedLawyers);
      m.isAdmin = isAdm;
      m.isLawyer = isLaw;
      if (isAdm && isLaw) {
        m.role = '관리자·변호사';
        adminCount++;
        lawyerUserCount++;
        dualAdminLawyerCount++;
      } else if (isAdm) {
        m.role = '관리자';
        adminCount++;
      } else if (isLaw) {
        m.role = '변호사';
        lawyerUserCount++;
      } else {
        m.role = '시민';
        citizenCount++;
      }
      m.lastActive = Math.max(m.lastActive, toMillis(u.lastLoginAt || u.updatedAt || u.createdAt));
    });

    const activities = [];
    const activeCitizenSet = new Set();
    let totalComments = 0;
    let totalEmpathy = 0;
    let totalLegal = 0;

    const findMemberKey = (uid, name) => {
      if (uid && memberMap.has(String(uid))) return String(uid);
      if (name) {
        for (const [k, v] of memberMap.entries()) {
          if (v.name === name) return k;
        }
      }
      return String(uid || name || '');
    };

    posts.forEach((p) => {
      const postTitle = p.title || p.category || p.bldgName || '소음 제보';
      const postLoc = [p.adminDong, p.bldgName].filter(Boolean).join(' · ') || p.roadAddr || '-';
      const authorKey = findMemberKey(p.uid || p.authorUid || p.userId, p.author || p.nickname);
      const authorName = p.author || p.nickname || '제보 주민';

      if (authorKey) {
        const m = ensureMember(authorKey, authorName, '', '');
        if (m) {
          m.posts++;
          m.lastActive = Math.max(m.lastActive, toMillis(p.createdAt || p.ts || p.timestamp));
          if (m.role === '시민') activeCitizenSet.add(m.key);
        }
      }

      activities.push({
        ts: toMillis(p.createdAt || p.ts || p.timestamp),
        actor: authorName,
        type: '소음 제보',
        badge: 'ap-b-blue',
        target: `${postLoc} (${postTitle})`,
        summary: String(p.content || p.category || '').slice(0, 55)
      });

      const comments = Array.isArray(p._mergedComments)
        ? p._mergedComments
        : (Array.isArray(p.comments) ? p.comments : []);
      comments.forEach((c) => {
        totalComments++;
        const isReply = !!(c.parentId || c.replyTo || c.isReply || String(c.text || '').trim().startsWith('@'));
        const cName = c.author || c.authorName || c.nickname || c.userName || '참여 주민';
        const cKey = findMemberKey(c.uid || c.authorUid || c.userId, cName);
        const cTs = toMillis(c.createdAt || c.ts || c.timestamp || p.updatedAt);

        if (cKey) {
          const m = ensureMember(cKey, cName, '', '');
          if (m) {
            m.comments++;
            m.lastActive = Math.max(m.lastActive, cTs);
            if (m.role === '시민') activeCitizenSet.add(m.key);
          }
        }

        activities.push({
          ts: cTs,
          actor: cName,
          type: c.isOppose ? '반대의견' : (isReply ? '대댓글' : '댓글'),
          badge: c.isOppose ? 'ap-b-amber' : 'ap-b-green',
          target: `${postLoc} (${postTitle})`,
          summary: String(c.text || c.content || '').slice(0, 60)
        });
      });

      const emList = Array.isArray(p.empathyUsers) ? p.empathyUsers
        : (Array.isArray(p.heardUsers) ? p.heardUsers
        : (Array.isArray(p.likes) ? p.likes : []));
      if (emList.length > 0) {
        totalEmpathy += emList.length;
        emList.forEach((uItem) => {
          const uId = typeof uItem === 'string' ? uItem : (uItem.uid || uItem.id || '');
          const uName = typeof uItem === 'string' ? '' : (uItem.nickname || uItem.name || '');
          const k = findMemberKey(uId, uName);
          if (k) {
            const m = ensureMember(k, uName || '참여 주민', '', '');
            if (m) {
              m.empathy++;
              if (m.role === '시민') activeCitizenSet.add(m.key);
            }
          }
        });
      } else if (typeof p.empathyCount === 'number' || typeof p.heardCount === 'number') {
        totalEmpathy += (p.empathyCount || p.heardCount || 0);
      }

      const legalList = Array.isArray(p.legalUsers) ? p.legalUsers
        : (Array.isArray(p.legalAgreeUsers) ? p.legalAgreeUsers
        : (Array.isArray(p.agreeUsers) ? p.agreeUsers : []));
      if (legalList.length > 0) {
        totalLegal += legalList.length;
        legalList.forEach((uItem) => {
          const uId = typeof uItem === 'string' ? uItem : (uItem.uid || uItem.id || '');
          const uName = typeof uItem === 'string' ? '' : (uItem.nickname || uItem.name || '');
          const k = findMemberKey(uId, uName);
          if (k) {
            const m = ensureMember(k, uName || '참여 주민', '', '');
            if (m) {
              m.legal++;
              if (m.role === '시민') activeCitizenSet.add(m.key);
            }
          }
        });
      } else if (typeof p.legalCount === 'number' || typeof p.legalAgreeCount === 'number') {
        totalLegal += (p.legalCount || p.legalAgreeCount || 0);
      }
    });

    consents.forEach((cs) => {
      const k = findMemberKey(cs.uid, cs.nickname);
      if (k) {
        const m = ensureMember(k, cs.nickname || '동의 주민', '', '');
        if (m) {
          m.consent = true;
          if (m.role === '시민') activeCitizenSet.add(m.key);
        }
      }
      activities.push({
        ts: toMillis(cs.agreedAt),
        actor: cs.nickname || '동의 주민',
        type: '연락처 동의',
        badge: 'ap-b-purple',
        target: `${[cs.adminDong, cs.bldgName].filter(Boolean).join(' · ') || cs.postId} (${cs.postTitle || '소음'})`,
        summary: `변호사 매칭 시 연락처 제공 사전 동의 완료`
      });
    });

    activities.sort((a, b) => b.ts - a.ts);

    const members = Array.from(memberMap.values()).sort((a, b) => {
      const roleOrder = { '관리자·변호사': 4, '관리자': 3, '변호사': 2, '시민': 1 };
      if (roleOrder[b.role] !== roleOrder[a.role]) return roleOrder[b.role] - roleOrder[a.role];
      const scoreA = a.posts * 5 + a.comments * 3 + a.empathy + a.legal * 2 + (a.consent ? 2 : 0);
      const scoreB = b.posts * 5 + b.comments * 3 + b.empathy + b.legal * 2 + (b.consent ? 2 : 0);
      return scoreB - scoreA;
    });

    return {
      totalUsers: users.length,
      citizenCount,
      lawyerUserCount,
      approvedLawyerCount: approvedLawyers.length,
      adminCount,
      dualAdminLawyerCount,
      activeCitizens: activeCitizenSet.size,
      totalComments,
      totalEmpathy,
      totalLegal,
      consentCount: consents.length,
      activities,
      members
    };
  }

  function updateExistingUserKpiCard(stats) {
    if (!cachedData.lastUpdated) return;
    const els = document.querySelectorAll('div, p, span');
    const targetTxt = stats.dualAdminLawyerCount > 0
      ? `시민 ${stats.citizenCount}명 · 변호사 ${stats.lawyerUserCount}명 (관리자 ${stats.dualAdminLawyerCount}명 겸임)`
      : `시민 ${stats.citizenCount}명 · 변호사 ${stats.lawyerUserCount}명 · 관리자 ${stats.adminCount}명`;
    els.forEach((el) => {
      if (el.children.length > 0) return;
      const t = (el.textContent || '').trim();
      if (t === 'Firestore users 기준' || /^시민\s*\d+명\s*·\s*변호사\s*\d+명/.test(t) || el.dataset.apUserSub === '1') {
        el.dataset.apUserSub = '1';
        if (el.textContent !== targetTxt) {
          el.textContent = targetTxt;
        }
      }
    });
  }

  function copyConsentReport(postId) {
    const list = postId
      ? cachedData.consents.filter((c) => String(c.postId) === String(postId))
      : cachedData.consents;

    if (!list.length) {
      alert('복사할 사전 동의 연락처가 없습니다.');
      return;
    }

    const lines = [
      '[53데시벨 변호사 수임 매칭 — 사전 동의 주민 연락처 리포트]',
      `추출 일시: ${fmtTime(Date.now())}`,
      `총 동의 인원: ${list.length}명`,
      '----------------------------------------'
    ];
    list.forEach((c, idx) => {
      const loc = [c.adminDong, c.bldgName, c.roadAddr].filter(Boolean).join(' / ');
      lines.push(`${idx + 1}. ${c.nickname || '참여 주민'} | 연락처: ${c.contact || '-'} | 사건: ${c.postTitle || c.postId} (${loc}) | 동의일시: ${fmtTime(c.agreedAt)}`);
    });
    lines.push('----------------------------------------');
    lines.push('※ 본 연락처는 피해 주민의 사전 제3자 제공 동의에 따라 무료 법률 대응 매칭 용도로만 제공됩니다.');

    const text = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => alert('변호사 전달용 동의 연락처 리포트가 복사되었습니다.'));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      alert('변호사 전달용 동의 연락처 리포트가 복사되었습니다.');
    }
  }

  function downloadConsentsCSV() {
    if (!cachedData.consents.length) {
      alert('다운로드할 사전 동의 데이터가 없습니다.');
      return;
    }
    const headers = ['사건ID', '사건명', '행정동', '건물명', '도로명주소', '닉네임', '연락처', '동의일시'];
    const rows = cachedData.consents.map((c) => [
      c.postId || '', c.postTitle || '', c.adminDong || '', c.bldgName || '',
      c.roadAddr || '', c.nickname || '', c.contact || '', fmtTime(c.agreedAt)
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));

    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `53db_lawyer_consents_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function findInsertAnchor() {
    const shell = document.getElementById('admin-shell') || document.body;
    const headings = shell.querySelectorAll('h1, h2, h3, h4, div, span');
    for (let i = 0; i < headings.length; i++) {
      const el = headings[i];
      if (el.closest('#' + PANEL_ID)) continue;
      if (el.children.length > 1) continue;
      const t = (el.textContent || '').trim();
      if (t.length > 45 || !t.includes('최근 소음 제보 및 NRI 신뢰지수 현황')) continue;

      let card = el;
      for (let d = 0; d < 6 && card && card.parentElement && card.parentElement !== document.body; d++) {
        if (card.id === 'admin-shell') break;
        const style = window.getComputedStyle(card);
        if (style.backgroundColor === 'rgb(255, 255, 255)' && parseFloat(style.borderRadius) >= 8) {
          return card;
        }
        card = card.parentElement;
      }
    }
    return null;
  }

  function renderPanel() {
    if (isMutatingDom) return;
    isMutatingDom = true;
    try {
      injectStyles();
      const anchor = findInsertAnchor();
      if (!anchor || !anchor.parentElement) return;

      let panel = document.getElementById(PANEL_ID);
      if (!panel) {
        panel = document.createElement('section');
        panel.id = PANEL_ID;
        anchor.insertAdjacentElement('beforebegin', panel);
      } else if (panel.parentElement !== anchor.parentElement) {
        anchor.insertAdjacentElement('beforebegin', panel);
      }

      const stats = computeAnalytics();
      updateExistingUserKpiCard(stats);

      const tab = cachedData.activeTab;

      let statusBannerHtml = '';
      if (cachedData.errorMsg) {
        statusBannerHtml = `<div class="ap-alert"><span>⚠️ ${esc(cachedData.errorMsg)}</span></div>`;
      } else if (cachedData.unlinkedApprovedLawyers.length > 0 && stats.lawyerUserCount < stats.approvedLawyerCount) {
        const names = cachedData.unlinkedApprovedLawyers.map((l) => l.name || l.lawyerName || '승인 변호사').join(', ');
        statusBannerHtml = `
          <div class="ap-alert">
            <span>⚠️ 승인 변호사(<b>${esc(names)}</b>)의 가입 계정이 자동 매칭되지 않았습니다. 아래 <b>[회원별 활동 현황]</b> 탭에서 <b>[변호사 지정]</b> 버튼으로 바로 연결할 수 있습니다.</span>
            <button type="button" class="ap-btn ap-btn-purple" id="ap-btn-go-members">회원 목록에서 바로 지정 →</button>
          </div>`;
      } else if (cachedData.syncStatusMsg) {
        statusBannerHtml = `<div class="ap-sync-ok">${esc(cachedData.syncStatusMsg)}</div>`;
      }

      let tabBody = '';
      if (cachedData.loading && !cachedData.lastUpdated) {
        tabBody = '<div class="ap-empty">Firestore 데이터를 불러오는 중입니다...</div>';
      } else if (tab === 'activity') {
        if (!stats.activities.length) {
          tabBody = '<div class="ap-empty">아직 집계된 시민 참여 활동이 없습니다.</div>';
        } else {
          const rows = stats.activities.slice(0, 30).map((a) => (
            `<tr>
              <td style="white-space:nowrap; color:#64748B;">${esc(fmtTime(a.ts))}</td>
              <td style="font-weight:700; white-space:nowrap;">${esc(a.actor)}</td>
              <td><span class="ap-badge ${a.badge}">${esc(a.type)}</span></td>
              <td style="white-space:nowrap;">${esc(a.target)}</td>
              <td style="color:#475569;">${esc(a.summary || '-')}</td>
            </tr>`
          )).join('');
          tabBody = `<div class="ap-table-wrap"><table><thead><tr><th>일시</th><th>참여 시민</th><th>활동 유형</th><th>대상 소음</th><th>내용 요약</th></tr></thead><tbody>${rows}</tbody></table></div>`;
        }
      } else if (tab === 'members') {
        if (!stats.members.length) {
          tabBody = '<div class="ap-empty">가입 회원 데이터가 없습니다.</div>';
        } else {
          const rows = stats.members.map((m) => {
            const roleBadge = m.isLawyer ? 'ap-b-purple' : (m.isAdmin ? 'ap-b-gray' : 'ap-b-blue');
            const consentHtml = m.consent ? '<span class="ap-badge ap-b-green">동의 완료</span>' : '<span style="color:#94A3B8;">-</span>';
            let actionHtml = '<span style="color:#94A3B8; font-size:12px;">-</span>';
            if (m.userDocId) {
              if (m.isLawyer) {
                actionHtml = `<button type="button" class="ap-btn" data-role-toggle="${esc(m.userDocId)}" data-make-lawyer="0">${m.isAdmin ? '변호사 해제' : '시민으로 변경'}</button>`;
              } else {
                actionHtml = `<button type="button" class="ap-btn ap-btn-purple" data-role-toggle="${esc(m.userDocId)}" data-make-lawyer="1">변호사 지정</button>`;
              }
            }
            return `<tr>
              <td><div style="font-weight:700;">${esc(m.name)}</div>${m.email ? `<div style="font-size:11.5px; color:#64748B;">${esc(m.email)}</div>` : ''}</td>
              <td><span class="ap-badge ${roleBadge}">${esc(m.role)}</span></td>
              <td><b>${m.posts}</b>건</td>
              <td><b>${m.comments}</b>건</td>
              <td>공감 ${m.empathy} · 찬성 ${m.legal}</td>
              <td>${consentHtml}</td>
              <td>${actionHtml}</td>
            </tr>`;
          }).join('');
          tabBody = `<div class="ap-table-wrap"><table><thead><tr><th>회원 (닉네임/이메일)</th><th>구분</th><th>소음 제보</th><th>댓글·대댓글</th><th>공감·찬성</th><th>연락처 동의</th><th>권한 연결</th></tr></thead><tbody>${rows}</tbody></table></div>`;
        }
      } else {
        if (!cachedData.consents.length) {
          tabBody = '<div class="ap-empty">아직 변호사 매칭 연락처 사전 동의 내역이 없습니다.<br><span style="font-size:12px;">주민이 상세 화면에서 [법적 대응 찬성] 후 연락처 제공에 동의하면 이곳에 실시간 표시됩니다.</span></div>';
        } else {
          const rows = cachedData.consents.map((c) => {
            const loc = [c.adminDong, c.bldgName].filter(Boolean).join(' · ') || c.roadAddr || '-';
            return `<tr>
              <td style="white-space:nowrap; color:#64748B;">${esc(fmtTime(c.agreedAt))}</td>
              <td><div style="font-weight:700;">${esc(c.postTitle || '소음 제보')}</div><div style="font-size:11.5px; color:#64748B;">${esc(loc)}</div></td>
              <td style="font-weight:700;">${esc(c.nickname || '참여 주민')}</td>
              <td style="font-weight:800; color:#1E3A8A;">${esc(c.contact || '-')}</td>
              <td><button type="button" class="ap-btn" data-copy-post="${esc(c.postId)}">이 사건만 복사</button></td>
            </tr>`;
          }).join('');
          tabBody = `
            <div style="display:flex; justify-content:flex-end; gap:8px; margin-bottom:10px;">
              <button type="button" class="ap-btn ap-btn-primary" id="ap-btn-copy-all">변호사 전달용 전체 복사</button>
              <button type="button" class="ap-btn" id="ap-btn-csv">동의 연락처 CSV</button>
            </div>
            <div class="ap-table-wrap"><table><thead><tr><th>동의 일시</th><th>대상 사건 / 위치</th><th>참여 주민</th><th>연락처</th><th>전달</th></tr></thead><tbody>${rows}</tbody></table></div>`;
        }
      }

      panel.innerHTML = `
        <div class="ap-head">
          <div>
            <div class="ap-title">👥 시민 참여 · 회원 활동 · 변호사 매칭 연락처 관제 <span class="ap-ver">v1.0.0+b11 적용됨</span></div>
            <div class="ap-sub">제보 미작성 참여자와 변호사 권한 동기화·매칭 동의 연락처를 한눈에 관리합니다. (최근 갱신: ${esc(fmtTime(cachedData.lastUpdated))})</div>
          </div>
          <div class="ap-head-actions">
            <button type="button" class="ap-btn ap-btn-danger" id="ap-btn-reset-all">🧹 전체 초기화 (관리자만 유지)</button>
            <button type="button" class="ap-btn ap-btn-danger" id="ap-btn-reset-data">🗑️ 소음만 초기화</button>
            <button type="button" class="ap-btn" id="ap-btn-refresh">↻ 참여 데이터 갱신</button>
          </div>
        </div>
        ${statusBannerHtml}
        <div class="ap-kpis">
          <div class="ap-kpi">
            <div class="ap-kpi-lbl">가입 회원 구성</div>
            <div class="ap-kpi-val">${stats.totalUsers}명</div>
            <div class="ap-kpi-desc">${stats.dualAdminLawyerCount > 0 ? `시민 <b>${stats.citizenCount}</b> · 변호사 <b>${stats.lawyerUserCount}</b> (관리자 ${stats.dualAdminLawyerCount} 겸임)` : `시민 <b>${stats.citizenCount}</b> · 변호사 <b>${stats.lawyerUserCount}</b> · 관리자 <b>${stats.adminCount}</b>`}</div>
          </div>
          <div class="ap-kpi">
            <div class="ap-kpi-lbl">실제 활동 시민 (중복 제외)</div>
            <div class="ap-kpi-val" style="color:#1E3A8A;">${stats.activeCitizens}명</div>
            <div class="ap-kpi-desc">제보·댓글·공감·찬성 1회 이상 참여</div>
          </div>
          <div class="ap-kpi">
            <div class="ap-kpi-lbl">누적 댓글 · 대댓글</div>
            <div class="ap-kpi-val" style="color:#0F766E;">${stats.totalComments}건</div>
            <div class="ap-kpi-desc">공감 ${stats.totalEmpathy}건 · 법적찬성 ${stats.totalLegal}건</div>
          </div>
          <div class="ap-kpi">
            <div class="ap-kpi-lbl">변호사 매칭 연락처 동의</div>
            <div class="ap-kpi-val" style="color:#7C3AED;">${stats.consentCount}명</div>
            <div class="ap-kpi-desc">수임 시 변호사 전달 가능 인원</div>
          </div>
        </div>
        <div class="ap-tabs">
          <button type="button" class="ap-tab ${tab === 'activity' ? 'active' : ''}" data-ap-tab="activity">최근 시민 참여 활동 (${stats.activities.length})</button>
          <button type="button" class="ap-tab ${tab === 'members' ? 'active' : ''}" data-ap-tab="members">회원별 활동 현황 (${stats.members.length})</button>
          <button type="button" class="ap-tab ${tab === 'consents' ? 'active' : ''}" data-ap-tab="consents">변호사 매칭 동의 연락처 (${stats.consentCount})</button>
        </div>
        <div>${tabBody}</div>
      `;

      panel.querySelectorAll('[data-ap-tab]').forEach((btn) => {
        btn.onclick = () => {
          cachedData.activeTab = btn.dataset.apTab;
          renderPanel();
        };
      });

      const goMemBtn = panel.querySelector('#ap-btn-go-members');
      if (goMemBtn) {
        goMemBtn.onclick = () => {
          cachedData.activeTab = 'members';
          renderPanel();
        };
      }

      panel.querySelectorAll('[data-role-toggle]').forEach((btn) => {
        btn.onclick = () => {
          toggleUserLawyerRole(btn.dataset.roleToggle, btn.dataset.makeLawyer === '1');
        };
      });

      const refBtn = panel.querySelector('#ap-btn-refresh');
      if (refBtn) refBtn.onclick = () => loadAllData();

      const resetAllBtn = panel.querySelector('#ap-btn-reset-all');
      if (resetAllBtn) resetAllBtn.onclick = () => resetAllTestDataExceptAdminB9();

      const resetBtn = panel.querySelector('#ap-btn-reset-data');
      if (resetBtn) resetBtn.onclick = () => resetTestNoiseDataSafe();

      const copyAllBtn = panel.querySelector('#ap-btn-copy-all');
      if (copyAllBtn) copyAllBtn.onclick = () => copyConsentReport(null);

      const csvBtn = panel.querySelector('#ap-btn-csv');
      if (csvBtn) csvBtn.onclick = () => downloadConsentsCSV();

      panel.querySelectorAll('[data-copy-post]').forEach((btn) => {
        btn.onclick = () => copyConsentReport(btn.dataset.copyPost);
      });
    } finally {
      isMutatingDom = false;
    }
  }


  /* =========================================================================
     v7. '가입 회원 관리' 탭 회원 구분(변호사/시민/관리자) 뱃지 · 필터 · 권한 관리
     ========================================================================= */
  function resolveMemberRowRole(emailText, uidText) {
    const cleanEmail = String(emailText || '').replace(/^-$/, '').trim().toLowerCase();
    const cleanUid = String(uidText || '').replace(/^-$/, '').trim();

    const matchedUser = cachedData.users.find((u) => {
      const uId = String(u._id || u.uid || '').trim();
      const uEmail = String(u.email || '').trim().toLowerCase();
      if (cleanUid && uId && uId === cleanUid) return true;
      if (cleanEmail && cleanEmail.includes('@') && uEmail === cleanEmail) return true;
      return false;
    }) || null;

    const isAdm = Boolean(
      (cleanEmail && ADMIN_EMAILS.includes(cleanEmail)) ||
      (matchedUser && isAdminUser(matchedUser))
    );

    // lawyers 컬렉션에서 실제 신청자/소유자 UID·이메일로만 매칭 (승인자 approvedBy 제외)
    const matchedLawyer = cachedData.lawyers.find((l) => {
      if (matchedUser && matchLawyerToUser(l, matchedUser)) return true;
      const owner = getLawyerOwnerIdentity(l);
      if (cleanUid && cleanUid.length >= 6 && owner.uids.includes(cleanUid)) return true;
      if (cleanEmail && cleanEmail.includes('@') && owner.emails.includes(cleanEmail)) return true;
      return false;
    }) || null;

    const userMarkedLawyer = !!(
      matchedUser && (
        String(matchedUser.role || '').toLowerCase().includes('lawyer') ||
        String(matchedUser.role || '').includes('변호사') ||
        matchedUser.isLawyer === true ||
        matchedUser.lawyerApproved === true
      )
    );

    if (matchedLawyer) {
      const lName = String(matchedLawyer.name || matchedLawyer.lawyerName || matchedLawyer.applicantName || '').trim();
      const lFirm = String(matchedLawyer.firm || matchedLawyer.lawFirm || matchedLawyer.office || '').trim();
      const subText = [lName, lFirm].filter(Boolean).join(' · ');
      const st = String(matchedLawyer.status || matchedLawyer.state || '').toLowerCase();

      if (isApprovedLawyerDoc(matchedLawyer) || userMarkedLawyer) {
        return {
          roleKey: 'lawyer',
          label: isAdm ? '⚖️ 변호사 (승인 · 관리자)' : '⚖️ 변호사 (승인)',
          badgeClass: 'ap7-b-purple',
          subText: subText || (isAdm ? '운영자 · 입점 변호사 겸임' : '입점 승인 변호사'),
          subMuted: false,
          isApprovedLawyer: true,
          isAdmin: isAdm,
          userDocId: matchedUser ? matchedUser._id : ''
        };
      }
      if (st.includes('reject') || st.includes('반려')) {
        return {
          roleKey: 'lawyer',
          label: isAdm ? '관리자 · 변호사(반려)' : '⚖️ 변호사 (반려)',
          badgeClass: 'ap7-b-amber',
          subText: subText || '입점 반려',
          subMuted: true,
          isApprovedLawyer: false,
          isAdmin: isAdm,
          userDocId: matchedUser ? matchedUser._id : ''
        };
      }
      return {
        roleKey: 'lawyer',
        label: isAdm ? '⚖️ 변호사 대기 (관리자)' : '⚖️ 변호사 (승인 대기)',
        badgeClass: 'ap7-b-amber',
        subText: subText || '입점 심사 대기',
        subMuted: false,
        isApprovedLawyer: false,
        isAdmin: isAdm,
        userDocId: matchedUser ? matchedUser._id : ''
      };
    }

    if (userMarkedLawyer) {
      const lName = String((matchedUser && matchedUser.lawyerName) || '').trim();
      return {
        roleKey: 'lawyer',
        label: isAdm ? '⚖️ 변호사 (승인 · 관리자)' : '⚖️ 변호사 (승인)',
        badgeClass: 'ap7-b-purple',
        subText: lName || (isAdm ? '운영자 · 변호사 겸임' : '변호사 권한 계정'),
        subMuted: false,
        isApprovedLawyer: true,
        isAdmin: isAdm,
        userDocId: matchedUser ? matchedUser._id : ''
      };
    }

    if (isAdm) {
      return {
        roleKey: 'admin',
        label: '관리자',
        badgeClass: 'ap7-b-gray',
        subText: '플랫폼 운영자',
        subMuted: true,
        isApprovedLawyer: false,
        isAdmin: true,
        userDocId: matchedUser ? matchedUser._id : ''
      };
    }

    return {
      roleKey: 'citizen',
      label: '일반 시민',
      badgeClass: 'ap7-b-blue',
      subText: '',
      subMuted: true,
      isApprovedLawyer: false,
      isAdmin: false,
      userDocId: matchedUser ? matchedUser._id : ''
    };
  }

  function findMembersManagementTable() {
    const shell = document.getElementById('admin-shell') || document.body;
    const tables = shell.querySelectorAll('table');
    for (let i = 0; i < tables.length; i++) {
      const tbl = tables[i];
      if (tbl.closest('#' + PANEL_ID)) continue;
      const thead = tbl.querySelector('thead');
      if (!thead) continue;
      const ht = (thead.textContent || '').replace(/\s+/g, '');
      if (ht.includes('순차번호') && ht.includes('이메일') && ht.includes('UID')) {
        return tbl;
      }
    }
    return null;
  }

  function enhanceMembersManagementTab() {
    if (isMutatingDom) return;
    const tbl = findMembersManagementTable();
    if (!tbl) return;

    isMutatingDom = true;
    try {
      injectStyles();

      const theadRow = tbl.querySelector('thead tr');
      if (theadRow) {
        if (!theadRow.querySelector('[data-ap7-th="role"]')) {
          const thRole = document.createElement('th');
          thRole.setAttribute('data-ap7-th', 'role');
          thRole.textContent = '회원 구분';
          const firstTh = theadRow.children[0];
          if (firstTh && firstTh.nextSibling) {
            theadRow.insertBefore(thRole, firstTh.nextSibling);
          } else {
            theadRow.appendChild(thRole);
          }
        }
        if (!theadRow.querySelector('[data-ap7-th="action"]')) {
          const thAct = document.createElement('th');
          thAct.setAttribute('data-ap7-th', 'action');
          thAct.textContent = '권한 관리';
          theadRow.appendChild(thAct);
        }
      }

      const tbody = tbl.querySelector('tbody');
      if (!tbody) return;

      const counts = { all: 0, lawyer: 0, citizen: 0, admin: 0 };
      const rows = Array.from(tbody.querySelectorAll('tr'));
      const dataSig = String(cachedData.lastUpdated || 0);

      rows.forEach((tr) => {
        // 원본 셀만 추출 (패치로 삽입한 셀 제외)
        const origCells = Array.from(tr.children).filter((td) => !td.hasAttribute('data-ap7-td'));
        if (origCells.length < 3) return;

        // 이메일과 UID 추출
        const emailText = (origCells[1] ? origCells[1].textContent : '').trim();
        const uidText = (origCells[origCells.length - 1] ? origCells[origCells.length - 1].textContent : '').trim();

        const info = resolveMemberRowRole(emailText, uidText);
        if (info.isAdmin && origCells[0] && (origCells[0].textContent || '').trim() !== '주민1') {
          origCells[0].textContent = '주민1';
        }
        counts.all++;
        if (counts[info.roleKey] !== undefined) counts[info.roleKey]++;
        if (info.isAdmin && info.roleKey !== 'admin') counts.admin++;

        // 행 강조 스타일
        tr.dataset.ap7Role = info.roleKey;
        tr.classList.toggle('ap7-lawyer-row', info.roleKey === 'lawyer');
        tr.classList.toggle('ap7-admin-row', info.roleKey === 'admin');

        // 1) '회원 구분' 셀 삽입/갱신 (순차번호 바로 오른쪽)
        let tdRole = tr.querySelector('[data-ap7-td="role"]');
        if (!tdRole) {
          tdRole = document.createElement('td');
          tdRole.setAttribute('data-ap7-td', 'role');
          const firstTd = origCells[0];
          if (firstTd && firstTd.nextSibling) {
            tr.insertBefore(tdRole, firstTd.nextSibling);
          } else {
            tr.appendChild(tdRole);
          }
        }

        const roleRenderSig = `${dataSig}_${info.roleKey}_${info.label}_${info.subText}`;
        if (tdRole.dataset.ap7Sig !== roleRenderSig) {
          tdRole.dataset.ap7Sig = roleRenderSig;
          tdRole.innerHTML = [
            `<span class="ap7-role-badge ${info.badgeClass}">${esc(info.label)}</span>`,
            info.subText ? `<div class="ap7-role-sub ${info.subMuted ? 'muted' : ''}">${esc(info.subText)}</div>` : ''
          ].join('');
        }

        // 2) '권한 관리' 셀 삽입/갱신 (맨 오른쪽)
        let tdAct = tr.querySelector('[data-ap7-td="action"]');
        if (!tdAct) {
          tdAct = document.createElement('td');
          tdAct.setAttribute('data-ap7-td', 'action');
          tr.appendChild(tdAct);
        }

        const actRenderSig = `${dataSig}_${info.roleKey}_${info.isApprovedLawyer ? 1 : 0}_${info.userDocId}`;
        if (tdAct.dataset.ap7Sig !== actRenderSig) {
          tdAct.dataset.ap7Sig = actRenderSig;
          if (info.userDocId) {
            if (info.isApprovedLawyer) {
              tdAct.innerHTML = `<button type="button" class="ap7-act-btn" data-ap7-toggle="${esc(info.userDocId)}" data-ap7-make="0">${info.isAdmin ? '변호사 해제' : '시민 변경'}</button>`;
            } else {
              tdAct.innerHTML = `<button type="button" class="ap7-act-btn promote" data-ap7-toggle="${esc(info.userDocId)}" data-ap7-make="1">변호사 지정</button>`;
            }
            const btn = tdAct.querySelector('[data-ap7-toggle]');
            if (btn) {
              btn.onclick = () => toggleUserLawyerRole(btn.dataset.ap7Toggle, btn.dataset.ap7Make === '1');
            }
          } else {
            tdAct.innerHTML = '<span style="color:#94A3B8; font-size:12px;">-</span>';
            if (uidText && uidText.length >= 6 && !isLoadingNow && (Date.now() - (cachedData.lastUpdated || 0) > 2500)) {
              setTimeout(loadAllData, 300);
            }
          }
        }

        // 3) 필터 적용
        const curFilter = cachedData.membersRoleFilter || 'all';
        const showRow = curFilter === 'all' || info.roleKey === curFilter || (curFilter === 'admin' && info.isAdmin);
        const targetDisp = showRow ? '' : 'none';
        if (tr.style.display !== targetDisp) {
          tr.style.display = targetDisp;
        }
      });

      // 4) 테이블 상단 '회원 구분 필터 바' 배치
      let mountTarget = tbl;
      if (tbl.parentElement && window.getComputedStyle(tbl.parentElement).overflowX === 'auto') {
        mountTarget = tbl.parentElement;
      }
      let filterBar = document.getElementById('ap7-members-filter-bar');
      if (!filterBar && mountTarget.parentElement) {
        filterBar = document.createElement('div');
        filterBar.id = 'ap7-members-filter-bar';
        mountTarget.insertAdjacentElement('beforebegin', filterBar);
      }

      if (filterBar) {
        const f = cachedData.membersRoleFilter || 'all';
        const barSig = `${f}_${counts.all}_${counts.lawyer}_${counts.citizen}_${counts.admin}`;
        if (filterBar.dataset.ap7Sig !== barSig) {
          filterBar.dataset.ap7Sig = barSig;
          filterBar.innerHTML = [
            '<div class="ap7-filter-group">',
            `  <button type="button" class="ap7-filter-btn ${f === 'all' ? 'active' : ''}" data-ap7-filter="all">전체 (${counts.all})</button>`,
            `  <button type="button" class="ap7-filter-btn ${f === 'lawyer' ? 'active-lawyer' : ''}" data-ap7-filter="lawyer">⚖️ 변호사 (${counts.lawyer})</button>`,
            `  <button type="button" class="ap7-filter-btn ${f === 'citizen' ? 'active' : ''}" data-ap7-filter="citizen">일반 시민 (${counts.citizen})</button>`,
            `  <button type="button" class="ap7-filter-btn ${f === 'admin' ? 'active' : ''}" data-ap7-filter="admin">관리자 (${counts.admin})</button>`,
            '</div>',
            '<span style="font-size:12px; color:#64748B; font-weight:600;">변호사 입점·승인 현황과 실시간 연동됨</span>'
          ].join('');

          filterBar.querySelectorAll('[data-ap7-filter]').forEach((b) => {
            b.onclick = () => {
              cachedData.membersRoleFilter = b.dataset.ap7Filter;
              enhanceMembersManagementTab();
            };
          });
        }
      }
    } finally {
      isMutatingDom = false;
    }
  }

  function flattenCommentsRecursive(arr) {
    const out = [];
    if (!Array.isArray(arr)) return out;
    arr.forEach((c) => {
      if (!c || typeof c !== 'object') return;
      out.push(c);
      if (Array.isArray(c.replies) && c.replies.length > 0) {
        c.replies.forEach((r) => {
          if (r && typeof r === 'object') {
            out.push(Object.assign({ isReply: true }, r));
          }
        });
      }
      if (Array.isArray(c.children) && c.children.length > 0) {
        c.children.forEach((r) => {
          if (r && typeof r === 'object') {
            out.push(Object.assign({ isReply: true }, r));
          }
        });
      }
    });
    return out;
  }

  async function enrichPostComments(dbInst, postColName, posts) {
    let topComments = [];
    try {
      const cSnap = await dbInst.collection('comments').get();
      if (cSnap && cSnap.docs && cSnap.docs.length > 0) {
        topComments = cSnap.docs.map((d) => Object.assign({ _id: d.id }, d.data() || {}));
      }
    } catch (e) {}

    await Promise.all(posts.map(async (p) => {
      const inlineList = Array.isArray(p.comments) && p.comments.length > 0 ? p.comments
        : (Array.isArray(p.replies) && p.replies.length > 0 ? p.replies
        : (Array.isArray(p.commentList) && p.commentList.length > 0 ? p.commentList
        : (Array.isArray(p.threads) && p.threads.length > 0 ? p.threads : null)));

      if (inlineList) {
        p._mergedComments = flattenCommentsRecursive(inlineList);
        return;
      }

      const pid = String(p._id || p.id || '');
      const matchedTop = topComments.filter((c) => String(c.postId || c.reportId || '') === pid);
      if (matchedTop.length > 0) {
        p._mergedComments = flattenCommentsRecursive(matchedTop);
        return;
      }

      try {
        const subSnap = await dbInst.collection(postColName).doc(p._id).collection('comments').get();
        if (subSnap && subSnap.docs && subSnap.docs.length > 0) {
          p._mergedComments = flattenCommentsRecursive(subSnap.docs.map((d) => Object.assign({ _id: d.id }, d.data() || {})));
          return;
        }
      } catch (e) {}
      p._mergedComments = [];
    }));
  }

  async function loadAllData() {
    if (isLoadingNow) return;
    const dbInst = getDbInstance();
    if (!dbInst) return;

    isLoadingNow = true;
    cachedData.loading = true;
    cachedData.errorMsg = '';
    renderPanel();

    try {
      const [uRes, pRes, lRes, cRes] = await Promise.all([
        safeGetCollectionWithName(dbInst, ['users']),
        safeGetCollectionWithName(dbInst, ['posts', 'noise_posts', 'reports']),
        safeGetCollectionWithName(dbInst, ['lawyers', 'lawyer_applications', 'lawyerApplications', 'lawyer_apps']),
        safeGetCollectionWithName(dbInst, ['lawyer_match_consents'])
      ]);
      cachedData.lawyerColName = lRes.name || 'lawyers';
      await enrichPostComments(dbInst, pRes.name || 'posts', pRes.docs);
      // 관리자 계정이 주민1(residentSeq: 1)이 아닌 경우 자동 보정
      for (let i = 0; i < uRes.docs.length; i++) {
        const u = uRes.docs[i];
        const em = String(u.email || '').toLowerCase().trim();
        if (ADMIN_EMAILS.includes(em) && Number(u.residentSeq || u.seq || 0) !== 1) {
          u.residentSeq = 1;
          u.seq = 1;
          try {
            await dbInst.collection('users').doc(u._id).set({ residentSeq: 1, seq: 1 }, { merge: true });
          } catch (e) {}
        }
      }
      await syncApprovedLawyersToUsers(dbInst, uRes.docs, lRes.docs);
      cachedData.users = uRes.docs;
      cachedData.posts = pRes.docs;
      cachedData.lawyers = lRes.docs;
      cachedData.consents = cRes.docs;
      cachedData.lastUpdated = Date.now();
    } catch (err) {
      cachedData.errorMsg = 'Firestore 조회 중 오류: ' + (err && err.message ? err.message : String(err));
      console.warn('[admin-patch v1.0.0+b11.0.0] Firestore load warning:', err);
    } finally {
      cachedData.loading = false;
      isLoadingNow = false;
      renderPanel();
      enhanceMembersManagementTab();
    }
  }

  function hookAdminButtons() {
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!btn) return;
      const t = (btn.textContent || '').trim();
      if (t.includes('새로고침') || t.includes('승인')) {
        setTimeout(loadAllData, 700);
      } else if (t.includes('가입 회원') || t.includes('대시보드')) {
        setTimeout(() => {
          renderPanel();
          enhanceMembersManagementTab();
        }, 120);
      }
    }, true);
  }

  function boot() {
    hookAdminButtons();

    // Auth 로그인 완료 직후 반드시 1회 재조회 (로그인 전 빈 조회 문제 원천 차단)
    const authInst = getAuthInstance();
    if (authInst) {
      try {
        authInst.onAuthStateChanged((user) => {
          if (user) {
            setTimeout(loadAllData, 350);
          }
        });
      } catch (e) {}
    }

    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      const hasDb = !!getDbInstance();
      const hasAnchor = !!findInsertAnchor() || !!findMembersManagementTable();
      if (hasDb && hasAnchor) {
        clearInterval(timer);
        renderPanel();
        enhanceMembersManagementTab();
        loadAllData();
      } else if (tries > 50) {
        clearInterval(timer);
      }
    }, 400);

    const obs = new MutationObserver(() => {
      if (isMutatingDom) return;
      if (findInsertAnchor() && !document.getElementById(PANEL_ID)) {
        renderPanel();
      } else if (cachedData.lastUpdated) {
        const stats = computeAnalytics();
        updateExistingUserKpiCard(stats);
      }
      if (findMembersManagementTable()) {
        enhanceMembersManagementTab();
      }
    });
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
