// numericId 무결성 점검: 중복 / 결번을 매 발행마다 자동으로 확인한다.
// 배경: 2026-07 n8n 사고(같은 파일이 조용히 반복 덮어써짐, INCIDENT-2026-07-25-numericId-overwrite.md)의
// 재발 방지책. publish-from-notion.js가 충돌 시 에러로 멈추도록 이미 고쳐졌지만(이 스크립트는 별개로),
// "결번이 생겼는데 아무도 모르고 몇 주가 지나는" 것 자체를 막기 위한 상시 점검용.
//
// 사용법: node scripts/check_numericid_integrity.js
// publish-from-notion.js 실행 끝에서도 자동 호출됨 (경고만 출력, 발행 자체를 막지는 않음)
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const POSTS_DIR = path.join(REPO_ROOT, 'src/content/posts');
const BASELINE_FILE = path.join(__dirname, 'numericid_gap_baseline.json');

function loadKnownGapIds() {
  const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
  return new Set([...baseline.confirmedDeleted.ids, ...baseline.neverCommitted.ids]);
}

function wasEverCommitted(filename) {
  try {
    const out = execFileSync(
      'git', ['log', '--all', '--oneline', '--', `src/content/posts/${filename}`],
      { cwd: REPO_ROOT, encoding: 'utf8' }
    );
    return out.trim().length > 0;
  } catch {
    return false; // git 없는 환경 등 — 판단 불가로 처리
  }
}

export function checkNumericIdIntegrity({ verbose = true } = {}) {
  const files = readdirSync(POSTS_DIR).filter(f => /^\d+-post\.md$/.test(f));
  const idToFiles = new Map(); // numericId -> [filename, ...]

  for (const f of files) {
    const content = readFileSync(path.join(POSTS_DIR, f), 'utf8');
    const m = content.match(/^numericId:\s*(\d+)/m);
    if (!m) continue;
    const id = Number(m[1]);
    if (!idToFiles.has(id)) idToFiles.set(id, []);
    idToFiles.get(id).push(f);
  }

  const duplicates = [...idToFiles.entries()].filter(([, fs]) => fs.length > 1);
  const maxId = Math.max(...idToFiles.keys());
  const missing = [];
  for (let i = 0; i <= maxId; i++) if (!idToFiles.has(i)) missing.push(i);

  const knownGapIds = loadKnownGapIds();
  const newUnexplainedGaps = missing.filter(id => !knownGapIds.has(id) && !wasEverCommitted(`${String(id).padStart(3, '0')}-post.md`));

  if (verbose) {
    if (duplicates.length) {
      console.error(`[numericId 무결성] 중복 발견! 즉시 확인 필요: ${duplicates.map(([id, fs]) => `${id}(${fs.join(', ')})`).join(', ')}`);
    }
    if (newUnexplainedGaps.length) {
      console.warn(`[numericId 무결성] 새로 생긴 결번 ${newUnexplainedGaps.length}개(git 이력 없음, 기존 baseline에도 없음) — 확인 권장: ${newUnexplainedGaps.join(', ')}`);
    }
    if (!duplicates.length && !newUnexplainedGaps.length) {
      console.log(`[numericId 무결성] 이상 없음 (파일 ${files.length}개, 범위 0~${maxId}, 결번 ${missing.length}개 전부 설명됨 — baseline ${knownGapIds.size}개 + git 삭제이력)`);
    }
  }

  return { duplicates, missing, newUnexplainedGaps };
}

if (path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1] || '')) {
  checkNumericIdIntegrity();
}
