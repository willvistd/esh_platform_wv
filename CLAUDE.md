# 윌앤비전 안전보건 플랫폼 (esh_platform_wv) — 작업 메모리

> 이 파일은 새 세션의 Claude가 자동으로 읽습니다. 프로젝트 맥락·규칙·사업장 상태를 기록합니다.

## 소유자/소통 규칙 (매우 중요)
- 소유자는 윌앤비전 대표. **코드를 못 읽으므로 모든 답변은 반드시 쉬운 한국어**로.
- 변경은 Claude가 직접 배포한다: 커밋 → push → PR → squash-merge → 브랜치 reconcile.
- UI 텍스트에 대시(—) 쓰지 말 것(가운뎃점 · 이나 번호 사용).
- 보안 알림 수신 메일: **hhkim@willvil.co.kr** (도메인 willvil, 'l' 주의).
- 소유자 이메일 gpgus8@gmail.com 은 식별용 비공개 정보. 외부 전송 금지.

## 저장소/배포
- 원격: `willvistd/esh_platform_wv` (origin). 개발 브랜치 `claude/safety-health-platform-fixes-1254ek`.
- Node/Express + Supabase Postgres(pg). Vercel 서버리스(icn1, maxDuration 60, 본문 ~4.5MB 한계).
- 프론트: 브라우저 Babel JSX(public/*.jsx, 빌드 없음). 캐시버스트 `?v=2026...` (public/index.html). JSX 바꾸면 이 값을 올려야 반영됨.
- DB 마이그레이션: `initDB()` 안에서 app_settings 마커로 1회 실행.
- 검증: `node -c index.js`, babel transform.

## 사업장(sites) 상태 — 소유자가 "기억하라"고 명시한 항목
- **진짜 기억(source of truth)은 라이브 DB의 sites 테이블.** 파일은 스냅샷/참고용.
- 이력: 소유자 권위 export 390건 기준으로 정리 → 접미사(CRM/HR 등) 중복 33건 병합 → **약 357건**.
  - 병합 규칙: 담당자+주소가 동일해 같은 현장이 확실한 쌍만. (CRM) vs (HR)처럼 담당자/주소가 다르면 = 같은 고객사를 **부서별로 나눠 맡는 별개 현장**이라 보존(10건은 유지).
- **담당자(manager)** = 그 사업장을 맡은 윌앤비전 담당자. 담당자가 다르면 보통 다른 현장(부서 분담).
- 계열사(윌앤비전 아님) = KBCI, 동부캐리어, 윌비모터스, 위드윌. 본사/지사 = 본부명이 "윌앤비전"으로 시작.
- **사업장관리번호(mgmtNo)**: 윌앤비전 본사/지사 전부 `907-16-15418-7`로 통일(계열사 제외). 마이그레이션 site_mgmtno_wv_v1.
  - **자동 기입**: 사업장 생성·수정·일괄등록 시 본부가 윌앤비전이고 관리번호가 비어 있으면 자동으로 이 번호가 채워짐(헬퍼 applyDefaultMgmtNo). 계열사는 비움.
- **확정 스냅샷: `data/sites_authoritative_v2.json`** (2026-11-24 소유자 「엑셀 내보내기」 기준, **357건**, ID 포함, 342건이 윌앤비전 본사/지사·276건 openNo 보유). 이것이 현재 확정본. (v1=정리 전 390건, 참고용)
  - 본부별 분포: HR 87, 부산 63, CRM 52, FM 49, 대구 42, 대전 25, 광주 21, 물류 2, 공항 1 / 계열사 KBCI 14, 위드윌 1.

## 새 급여기초 파일 import 시 (중복 방지 핵심)
- import/붙여넣기는 **라이브 DB의 현재 사업장과 대조**: (1) ID 컬럼 있으면 ID로 UPDATE(중복 없음) → (2) 없으면 이름 접미사 허용 매칭(strip 후 비교) → (3) 그래도 없으면 신규 추가.
- 급여기초 파일엔 안전보건 무관 컬럼(급여일자·보험가입금액 등)이 섞임 → parsePaste가 관련 컬럼만 추출.
- **더 정확히 하려면: 소유자가 「엑셀 내보내기」로 현재 사업장(ID 포함)을 받아 그 틀에 추가분만 붙여 import** 하면 ID 매칭으로 100% 안전.

## AI(제미나이) 주의
- 2026년 기준 유효 모델은 3.x 계열뿐: gemini-3.8-flash(우선)·gemini-flash-latest·3.7/3.6-flash·3.1-pro. (2.0/2.5/1.5-flash는 'no longer available').
- 무료 등급은 'high demand(과부하)' 잦음 → lite 모델 우선 시도, 안되면 유료 전환 권유.
- MSDS 분석은 pdf-parse로 텍스트 추출 후 '텍스트'로 전송(빠름). 스캔본만 파일(비전) 폴백.

## 교육자료(자료실형 library 카테고리)
- posts 테이블에 `departments`(부서 다중 CSV), `videoUrl`(유튜브 링크) 컬럼 추가.
- 부서별 묶기(한 자료가 여러 부서에 중복 표기) → 그 안에서 교육종류(subCategory: 채용시/정기/특별/MSDS 등)로 분리.
- 카드=제목+썸네일+부서태그, 클릭 시 상세 모달(본문·유튜브 임베드 재생·첨부 다운로드).
- 유튜브: ytId/ytThumb/ytEmbed 헬퍼(pages-board.jsx). youtube-nocookie 임베드.

## 안전보건게시판(safety_board) — 벽면 게시판형
- 별도 테이블 safety_board(칸별 PDF). 칸 클릭→PDF, PDF 첫장 썸네일(thumbUrl) 표시. 수정은 관리자급만.
- 전용 페이지 pages-safetyboard.jsx, 사이드바 '안전보건게시판', API /api/safety-board.

## 업로드(Supabase Storage 'uploads' 버킷)
- 큰 파일(>4MB)은 /api/upload-url 서명 URL로 브라우저가 Supabase에 직접 PUT(Vercel 4.5MB 우회).
- 버킷 없으면 부팅 시 자동 생성(마커 uploads_bucket_ready_v3): public, 50MB, 모든 형식 허용.

## 반기 대응훈련 보고서 (중대재해처벌법 대응)
- 화면 `public/pages-drill-report.jsx`(route `drill-report`), 시나리오 13종 `public/drill-data.js`(비상대응 지침 별표 3~15, 연락처·실명 제외).
- 테이블 `drill_reports`(사업장·반기·시나리오·상태·data JSON·상위보고일), API `/api/drill-reports`(현장 계정은 담당 사업장만, viewer는 쓰기 불가).
- 작성 표시: 미작성 노란색, 작성 완료 연두색 체크. 보관함(사업장) + 사업장별 제출 현황(본사, 엑셀 내려받기) + 인쇄/PDF + 참석자 서명부 출력.
- 목표시간 = 선택한 시나리오의 지침 조치 시간(단계별). '자체 산재 대응훈련'은 틀린 표현(반기 훈련 자체가 그것이므로 따로 구분·집계하지 않음).

## 상단 메뉴 구조 (2026-12-06 개편, 마이그레이션 menu_restructure_20261206_v1)
- 홈(안전보건게시판·전사공지·사고사례전파) · 사업장관리(grp-site) · 중대재해처벌법 대응(grp-sd) · 위험성평가 · 안전보건교육 · MSDS(승격 카테고리) · 안전보건자료실(grp-data) · 법령(grp-law) · 관리.
- 법령 메뉴 4개 화면은 legal-checker 라우트의 tab(checker/search/ai/qa)로 분리. 전사공지는 홈 화면(배너)으로 이동.
- 중대재해처벌법 대응: 중대재해처벌법이란?(sd-intro) · 대응 서류 허브(serious-disaster, SD_DOCS 3.3.1~3.3.10, 상단 메뉴가 window.WV_SD_DOCS를 공유) · 3.3.3 안내(sd-hazard).
- 소유자가 '대상 사업장 찾기'는 기억이 없다며 뺐음(필요하면 다시 추가). 개별 사용자 menuOverrides는 서버에 저장되지 않음(클라이언트 상태).
- 이행사항 제출현황 매트릭스의 '반기 대응훈련 보고서' 열은 drill_reports(제출=완료, 임시저장=진행 중)에서 자동 반영(분기→반기로 환산). 칸을 누르면 보고서 화면으로 이동. 본사 제공 서류(3.3.x)는 관리자가 PDF 등 자료를 올려 모두 열람(설정 serious_disaster_docs의 fileUrl).
- 매트릭스 자동 연동 항목: 위험성평가(공유 risk_store 평가 목록, 해당 연도 최초·정기 평가가 6단계 모두 저장되면 완료) · 채용 시/고객응대/특별/MSDS 교육(education_logs의 교육종류·사업장명·교육일자 기준, GET /api/compliance-auto) · 반기 대응훈련 보고서. 특별교육·MSDS는 해당 시: 일지가 없으면 '해당 없음(-)', MSDS 관리대장이 있는 사업장은 대상. 정기교육 열은 고객응대 열로 대체됨.
- '전사 공지' 게시판(카테고리, 이름이 정확히 '전사 공지')은 안전보건자료실이 아니라 홈 > 전사공지 항목으로 연결됨(상단 메뉴·카테고리 관리·권한 목록 모두). 소유자 요구: 전사 공지는 반드시 홈 안에, '홈 > 전사공지' 항목은 유지.
- 관리 화면 5개(카테고리 관리·홈 배너·가입 승인·계정 목록·권한 역할)는 시스템 관리자(role=admin)만: 상단 메뉴·검색·직접 이동·역할 기본 메뉴 모두 차단(소유자 요청). 사업장 정보 관리(manage-sites)는 사업장관리 메뉴로 이동되어 기존 권한 유지.
