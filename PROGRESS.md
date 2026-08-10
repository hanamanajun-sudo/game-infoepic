# game.infoepic.com 작업 진행 현황

## 2026-06-24 작업 내용

### 배경
네이버 서치어드바이저 사이트 진단에서 이슈 발견:
- 수집제한 56개 (리다이렉션된 페이지)
- SEO 이슈 5개 (description 누락 1, alt 누락 4)

Google Search Console API로 실제 확인 결과, 같은 페이지가 슬래시 유무로 분리 색인되어 클릭·노출이 분산되고 있음을 확인.

예: 닌텐도 스위치 추리게임 포스트
- `/entry/닌텐도.../` → 34클릭, 104노출
- `/entry/닌텐도...` → 58클릭, 253노출

---

### 오늘 한 일

#### 1. Trailing slash canonical 불일치 수정
**원인**: `trailingSlash: 'never'` 설정으로 canonical은 슬래시 없는 URL을 가리키지만, Cloudflare Pages는 디렉토리 구조 특성상 슬래시 없는 URL을 슬래시 있는 URL로 자동 301 리다이렉트.

**수정 파일 (7개)**:
- `astro.config.mjs`: `trailingSlash: 'never'` → `'always'`
- `src/layouts/PostLayout.astro`: canonical `/entry/${slug}` → `/entry/${slug}/`
- `src/pages/[id].astro`: canonical `/entry/${slug}` → `/entry/${slug}/`
- `src/pages/category/index.astro`: `/category` → `/category/`
- `src/pages/category/[category].astro`: `/category/${cat}` → `/category/${cat}/`
- `src/pages/news.astro`: `/news` → `/news/`
- `src/pages/privacy.astro`: `/privacy` → `/privacy/`

#### 2. 빈 글 삭제 (039-post.md)
- slug `동물의숲한-섬에-몇-명까지-등록동시-섬-인원-섬-여러개`
- 제목·slug 불일치, 본문 H2 하나뿐인 실질적 빈 페이지
- 삭제 → 404 처리 (빈 페이지 색인보다 SEO상 유리)
- **부수 효과**: description 누락 1개 이슈도 이 글이 원인이었으므로 자동 해결

#### 3. 074-post.md frontmatter 오류 수정
- `category: [스위치 공략/팁]` (배열) → `"스위치 공략"` (문자열)
- `numericId` 누락 → `74` 추가
- `date: 2026-06-16` (따옴표 없음) → `"2026-06-16"`

#### 4. Alt 속성 누락 수정 (이미지 9개)
- **045-post.md** (젤다무쌍 대재앙의시대): 이미지 7개 alt 추가
- **049-post.md** (레고 빌더스 조니): 이미지 2개 alt 추가
- **069-post.md** (사이버펑크 게임·넷플릭스 애니 순서): 이미지 2개 alt 추가 (수정 파일에서 수정 후 재확인 완료)

---

### 완료된 항목

- [x] Canonical URL trailing slash 통일 → 구글·네이버 중복 색인 해결
- [x] 빈 글(039) 삭제
- [x] 074 frontmatter 오류 수정 (빌드 에러 해결)
- [x] Alt 속성 누락 9개 이미지 수정
- [x] Description 누락 1개 → 039 삭제로 해결
- [x] 전체 빌드 확인 및 GitHub push 완료

---

### 다음에 할 일

- [ ] 2~4주 후 Google Search Console에서 중복 색인 해소 여부 확인
  - 슬래시 없는 URL(리다이렉션)이 줄고, 슬래시 있는 URL로 통합되는지 확인
- [ ] 네이버 서치어드바이저 수집제한 56개 감소 여부 모니터링
- [ ] 순위 변화 모니터링 (주요 키워드: 닌텐도 스위치 추리게임, 마인크래프트 물 없애기, 젤다 시리즈 순서 등)
- [ ] AdSense 신청 검토 (개인정보처리방침 페이지 이미 존재)

---

## 2026-07-25~26 작업 내용

### 배경
GSC(서치 콘솔) 색인 누락 진단 요청. 페이지 탭의 색인 누락 사유 6종(발견됨-미색인, 크롤링됨-미색인, 적절한 표준 태그가 포함된 대체 페이지, 리디렉션 포함, 중복 페이지, 404) CSV와 실적(클릭·노출) CSV를 전부 받아 분석. 도중에 2026-07-14~22 사이 노출이 8일 이상 0으로 떨어진 급락 구간을 발견해서 진단 범위가 "색인 최적화"에서 "트래픽 절벽 원인 규명"으로 확장됨.

### 오늘 한 일

#### 1. 트래픽 절벽 원인 규명 — n8n numericId 버그
- Cloudflare Pages 배포 이력과 git 히스토리를 대조해서, 자동 발행 워크플로(n8n `Notion CMS Sync v5`)가 Notion `NumericId` 필드 공란 시 항상 0으로 폴백하는 버그(`|| 0`)를 발견
- 결과: 새 글 발행할 때마다 매번 같은 파일(`000-post.md`)을 덮어써서, 07-07·07-09·07-14에 발행됐던 글이 다음 발행 시점마다 URL째로 증발함. 07-14 배포일이 트래픽 절벽 시작일과 정확히 일치
- (조사 중간에 "한글 슬러그가 광범위하게 깨졌다"는 오진을 냈다가, Windows Git-Bash의 curl 한글 인코딩 문제 때문이었음을 재검증 후 정정함 — `INCIDENT-2026-07-25-numericId-overwrite.md` 참고)

#### 2. 발행 방식 전환 (n8n 자동화 → 수동 스크립트)
- n8n 워크플로 **비활성화** (재발 방지, 다시 켜지 말 것)
- `scripts/publish-from-notion.js` 신규 작성: Notion → 로컬 파일 생성 → git commit까지 자동, numericId는 로컬 파일 스캔으로 자동 계산(다음 번호), push는 별도 확인 후 `--push` 옵션으로
- GTA6 신규 글로 엔드투엔드 테스트 성공 (numericId 자동 계산 75번 확인)

#### 3. 커스텀 404 페이지 신설
- `src/pages/404.astro` 추가 — 이전엔 존재하지 않는 URL도 전부 홈페이지를 200으로 반환하던 버그. GSC의 "적절한 표준 태그가 포함된 대체 페이지"(75건)·"발견됨-미색인"(35건) 등 다수 색인 누락 사유의 원인이었음

#### 4. GSC 확인
- [보안 및 직접 조치] → 수동 조치 / 보안 문제 **둘 다 "감지된 문제 없음"** 확인 (Google 패널티 가능성 배제)

#### 5. GTA6 신규 글 작성·보강
- 최신 공식 정보(출시일 2026.11.19, 가격, 트레일러) 검색해서 페르소나 문체로 작성 후 발행
- 이후 보강: 북미/한국 가격 환율 비교, 공식 트레일러 1·2차 YouTube 임베드, 락스타 공식 키아트 썸네일(원본 압축)

#### 6. 기존 AI 작성 글 4개 팩트체크
- 마인크래프트 여름 업데이트(Chaos Cubed) 글: 공식 정보와 정확히 일치 확인
- 화면 녹화, 마인크래프트 날씨 코맨드 글: 문제 없음
- **Joy-Con 드리프트 글: 닌텐도 고객센터 전화번호 오류 발견·수정** (`080-822-0024`(실존하지 않음) → `1670-9900`, 운영시간도 정정)
- 결론: 4개 글이 사이트 전체 저품질 판정의 원인일 가능성 낮음 (오류 1건은 지엽적 연락처 오탈자 수준)

#### 7. 기존 글 3개 썸네일 추가
- 마인크래프트 여름 업데이트(공식 minecraft.net 키아트), 마인크래프트 날씨 코맨드(공식 키아트), Joy-Con 드리프트(Nintendo Switch Joy-Con 제품 사진, Wikimedia Commons) — 전부 800x420 센터크롭 + JPEG 압축
- 화면 녹화 글은 기존 썸네일 있어서 제외

---

### 완료된 항목

- [x] GSC 색인 누락 6종 사유 전체 분석
- [x] 트래픽 절벽(07-14~22) 근본 원인 규명 — n8n numericId 덮어쓰기 버그
- [x] n8n 워크플로 비활성화, 대체 스크립트(`scripts/publish-from-notion.js`) 작성·테스트 완료
- [x] 커스텀 404 페이지(`src/pages/404.astro`) 신설·배포
- [x] GSC 수동 조치/보안 문제 없음 확인
- [x] GTA6 신규 글 발행 + 가격비교·트레일러·썸네일 보강
- [x] 기존 AI 작성 글 4개 팩트체크, 오류 1건(Joy-Con 전화번호) 수정
- [x] 기존 글 3개 썸네일 추가
- [x] 인시던트 리포트(`INCIDENT-2026-07-25-numericId-overwrite.md`) 작성 — 다른 세션/AI 인계용

---

### 다음에 할 일

- [ ] **최신 GSC 실적 CSV로 트래픽 실제 회복 여부 확인** (마지막으로 받은 데이터는 07-22까지) — 다음 세션 최우선
- [ ] 회복 안 됐을 경우 플랜B: GSC URL 검사로 개별 재크롤 요청 / status.search.google.com에서 구글 쪽 장애 확인 / 코어 업데이트 여부 확인 / GSC 백링크 점검 / GA 있으면 대조
- [x] (2026-07-30 해결) `origin/master` 기준 실제 포스트 파일 53개 vs 과거 numericId 최대 74 격차 원인 — 아래 세션 참고
- [ ] 새 글 발행 시 `scripts/publish-from-notion.js` 사용법 숙지 — Notion `NumericId` 필드는 이제 비워둬도 됨
- [ ] (완료됨, 재제안 불필요) `switch-sd-card-replace` 콘텐츠 유실, 사라진 글 2개(젤다 DLC 루머·포켓몬 레전드 Z-A) — 둘 다 복구 안 하기로 사용자가 결정함

---

## 2026-07-30 — infoepic/happy.infoepic 교훈 반영 + numericId 격차 원인 규명

### 배경
infoepic.com·mansoo.infoepic·happy.infoepic 이전 과정에서 나온 공통 SEO 문제들이 game.infoepic에도 있는지 점검 요청. 동시에 위 "53개 vs 74" 미해결 격차도 같이 규명.

### 오늘 한 일

1. **numericId 격차 22개 전수 규명** — `git log --diff-filter=D`로 삭제 이력 대조 + `git log --all`로 파일 존재 여부 확인
   - 15개(1,4,5,6,7,8,9,14,26,39,41,42,43,63,70): 커밋 기록으로 삭제 확인됨 — 전부 테스트/빈 글/스팸/광고 빈 포스트 정리(2026-05-29, 2026-06-24 커밋), 의도된 정리, 복구 불필요
   - 7개(11,17,34,36,38,54,57): git 이력에 전혀 존재하지 않음 — Notion 초안이 발행 전 폐기됐거나 번호만 예약되고 실제 파일로 만들어진 적이 없는 것으로 추정. 라이브 URL이 존재한 적이 없어 색인/링크 유실 위험 없음
   - **결론: 22개 전부 콘텐츠 유실 아님, 추가 조치 불필요** (기존에 "추정"이라 남겨뒀던 게 확정됨)

2. **재발 방지: `scripts/check_numericid_integrity.js` 신설**
   - 중복 numericId(파일 두 개가 같은 번호를 씀) 및 "새로 생긴" 결번(baseline에도 없고 git 이력도 없는 번호)을 매 발행마다 자동 경고
   - 오늘 규명한 22개는 `scripts/numericid_gap_baseline.json`에 기록해서 매번 같은 경고가 반복되지 않도록 처리(baseline에 없는 새 이상만 경고)
   - `publish-from-notion.js` 실행 끝에서 자동 호출되도록 연결 (발행을 막지는 않고 경고만 출력)

3. **티스토리 레거시 URL 리다이렉트 5종 추가** — 라이브 curl 실측으로 전부 404 확인 후 조치
   - `/m/entry/[slug]`, `/entry/[slug]/comments`, `/m/entry/[slug]/comments` — 54개 slug 전부 명시 나열로 `public/_redirects`에 추가 (`scripts/gen_legacy_redirects.js` 신설)
   - `/m/category/*` → `/category/`, 단독 `/m` → `/` 추가
   - `www.game.infoepic.com`은 DNS 미사용 확인 → 조치 불필요

4. **애드센스 대비 필수 페이지 신설** — `about.astro`, `contact.astro`, `disclaimer.astro` 추가 (기존엔 `privacy.astro`만 있었음). 쿠팡 파트너스 제휴 링크 고지 포함. Footer 네비게이션에도 반영
   - `ads.txt`는 실제 AdSense pub-id가 있어야 채울 수 있어서 보류 — 신청 전에 pub-id 확보 필요

### 완료된 항목

- [x] numericId 결번 22개 원인 전수 규명 (콘텐츠 유실 없음 확정)
- [x] numericId 무결성 자동 점검 스크립트 신설 + 발행 스크립트에 연결
- [x] 티스토리 레거시 URL 리다이렉트 5종 추가 (54 slug × 3패턴 + 카테고리 + 모바일루트)
- [x] about/contact/disclaimer 페이지 신설, Footer 링크 추가
- [x] 로컬 빌드 확인 (`npm run build` 성공, 121 페이지)

### 다음에 할 일

- [ ] **아직 git push 안 함** — 로컬 커밋까지만 진행, 라이브 배포는 확인 후 진행
- [ ] `ads.txt`에 넣을 실제 AdSense pub-id 확보 (애드센스 신청 검토 시점에)
- [ ] 새 `_redirects` 규칙 배포 후 curl로 실제 301 동작 재검증 (mansoo/happy에서 배포 후 재검증 안 하면 놓치는 경우 있었음)
