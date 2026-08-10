// 티스토리 플랫폼 공통 URL 패턴(모바일/댓글/카테고리) 리다이렉트를 public/_redirects에 추가한다.
// 참고: 티스토리_클라우드플레어_이전_지시어.md v3 요약 7번
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POSTS_DIR = path.join(__dirname, '..', 'src', 'content', 'posts');
const REDIRECTS_FILE = path.join(__dirname, '..', 'public', '_redirects');

function encodePath(slug) {
  return encodeURIComponent(slug);
}

const files = fs.readdirSync(POSTS_DIR).filter(f => f.endsWith('.md'));
const slugs = [];
for (const f of files) {
  const content = fs.readFileSync(path.join(POSTS_DIR, f), 'utf-8');
  const m = content.match(/^slug:\s*"?([^"\n]+)"?/m);
  if (m) slugs.push(m[1].trim());
}
slugs.sort();

const lines = [];
lines.push('');
lines.push('# === 티스토리 레거시 URL 패턴 (모바일/댓글) — gen_legacy_redirects.js 자동생성 ===');
for (const slug of slugs) {
  const enc = encodePath(slug);
  lines.push(`/m/entry/${enc}    /entry/${enc}/    301`);
  lines.push(`/entry/${enc}/comments    /entry/${enc}/    301`);
  lines.push(`/m/entry/${enc}/comments    /entry/${enc}/    301`);
}
lines.push('');
lines.push('# === 티스토리 레거시 카테고리/모바일루트 ===');
lines.push('/m/category/*    /category/    301');
lines.push('/m    /    301');
lines.push('');

fs.appendFileSync(REDIRECTS_FILE, lines.join('\n'));
console.log(`추가된 슬러그: ${slugs.length}개, 총 리다이렉트 라인: ${slugs.length * 3 + 2}줄`);
