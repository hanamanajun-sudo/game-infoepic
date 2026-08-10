// Notion에 쓴 글을 src/content/posts/에 마크다운 파일로 만들고 git commit까지 하는 수동 발행 스크립트.
// n8n 자동화(12시간마다 자동 실행)를 대체함 — 필요할 때 직접 실행하는 방식이라
// 2026-07 numericId 덮어쓰기 사고(자동화가 조용히 000-post.md를 계속 덮어씀) 같은 문제가
// 발생해도 실행하는 사람이 그 자리에서 바로 알아챌 수 있음.
//
// 사용법:
//   node --env-file=.env scripts/publish-from-notion.js              # Published && !Synced 전부 처리
//   node --env-file=.env scripts/publish-from-notion.js <notion페이지ID>  # 특정 글 하나만 처리
//   node --env-file=.env scripts/publish-from-notion.js --push        # 처리 후 git push까지
//
// 필요한 환경변수 (repo 루트에 .env 파일 만들어서 설정, git에는 안 올라감):
//   NOTION_API_KEY=secret_xxx   (Notion 통합(Integration) 토큰, n8n credential 설정할 때 썼던 것과 동일)

import { readdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { checkNumericIdIntegrity } from './check_numericid_integrity.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const POSTS_DIR = path.join(REPO_ROOT, 'src/content/posts');

const NOTION_API_KEY = process.env.NOTION_API_KEY;
const NOTION_DATABASE_ID = process.env.NOTION_DATABASE_ID || '79c1e1c3-b920-4968-a1f1-60e699a44d4a';
const NOTION_VERSION = '2022-06-28';

if (!NOTION_API_KEY) {
  console.error('NOTION_API_KEY 환경변수가 없습니다. .env 파일에 NOTION_API_KEY=secret_xxx 를 추가하고\n  node --env-file=.env scripts/publish-from-notion.js\n로 실행하세요.');
  process.exit(1);
}

const args = process.argv.slice(2);
const doPush = args.includes('--push');
const explicitPageId = args.find(a => !a.startsWith('--'));

async function notionFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${NOTION_API_KEY}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    throw new Error(`Notion API ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

async function getTargetPages() {
  if (explicitPageId) {
    const page = await notionFetch(`https://api.notion.com/v1/pages/${explicitPageId}`);
    return [page];
  }
  const data = await notionFetch(`https://api.notion.com/v1/databases/${NOTION_DATABASE_ID}/query`, {
    method: 'POST',
    body: JSON.stringify({ filter: { property: 'Published', checkbox: { equals: true } }, page_size: 100 })
  });
  return (data.results || []).filter(p => p.properties?.Synced?.checkbox !== true);
}

async function getBlocks(pageId) {
  const data = await notionFetch(`https://api.notion.com/v1/blocks/${pageId}/children?page_size=100`);
  return data.results || [];
}

function renderRichText(arr) {
  if (!arr || arr.length === 0) return '';
  return arr.map(rt => {
    let text = (rt.plain_text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const a = rt.annotations || {};
    if (a.bold) text = `<b>${text}</b>`;
    if (a.italic) text = `<em>${text}</em>`;
    if (a.underline) text = `<u>${text}</u>`;
    if (a.strikethrough) text = `<del>${text}</del>`;
    if (a.code) text = `<code>${text}</code>`;
    if (rt.href) text = `<a href="${rt.href}" target="_blank" rel="noopener">${text}</a>`;
    return text;
  }).join('');
}

function convertBlocks(blocks) {
  const lines = [];
  let i = 0;
  while (i < blocks.length) {
    const block = blocks[i];
    const type = block.type;
    const data = block[type] || {};
    if (type === 'paragraph') {
      const t = renderRichText(data.rich_text);
      lines.push(t ? `<p>${t}</p>` : '');
    } else if (type === 'heading_1' || type === 'heading_2') {
      lines.push(`<h2>${renderRichText(data.rich_text)}</h2>`);
    } else if (type === 'heading_3') {
      lines.push(`<h3>${renderRichText(data.rich_text)}</h3>`);
    } else if (type === 'bulleted_list_item') {
      const items = [];
      while (i < blocks.length && blocks[i].type === 'bulleted_list_item') {
        items.push(`<li>${renderRichText(blocks[i].bulleted_list_item?.rich_text)}</li>`);
        i++;
      }
      lines.push(`<ul>${items.join('')}</ul>`);
      continue;
    } else if (type === 'numbered_list_item') {
      const items = [];
      while (i < blocks.length && blocks[i].type === 'numbered_list_item') {
        items.push(`<li>${renderRichText(blocks[i].numbered_list_item?.rich_text)}</li>`);
        i++;
      }
      lines.push(`<ol>${items.join('')}</ol>`);
      continue;
    } else if (type === 'quote' || type === 'callout') {
      lines.push(`<blockquote>${renderRichText(data.rich_text)}</blockquote>`);
    } else if (type === 'code') {
      const code = (data.rich_text || []).map(r => r.plain_text).join('');
      lines.push(`<pre><code>${code.replace(/</g, '&lt;')}</code></pre>`);
    } else if (type === 'divider') {
      lines.push('<hr/>');
    } else if (type === 'image') {
      const url = data.file?.url || data.external?.url || '';
      const cap = renderRichText(data.caption);
      lines.push(`<figure class="imageblock alignCenter">\n<img src="${url}" alt="${cap || ''}"/>\n<figcaption>${cap || ''}</figcaption>\n</figure>`);
    } else if (type === 'bookmark') {
      const url = data.url || '';
      lines.push(`<p><a href="${url}" target="_blank" rel="noopener">${renderRichText(data.caption) || url}</a></p>`);
    }
    i++;
  }
  return `<div class="contents_style">\n\n${lines.filter(Boolean).join('\n\n')}\n\n</div>`;
}

function nextAvailableNumericId() {
  const files = existsSync(POSTS_DIR) ? readdirSync(POSTS_DIR) : [];
  const ids = files.filter(n => /^\d+-post\.md$/.test(n)).map(n => parseInt(n.split('-')[0], 10));
  return ids.length ? Math.max(...ids) + 1 : 0;
}

async function processPage(page) {
  const title = page.properties?.Title?.title?.[0]?.plain_text || 'Untitled';
  const slug = page.properties?.Slug?.rich_text?.[0]?.plain_text || '';
  const dateStart = page.properties?.Date?.date?.start || new Date().toISOString().slice(0, 10);
  const category = page.properties?.Category?.select?.name || '스위치게임';
  const tags = (page.properties?.Tags?.multi_select || []).map(t => t.name);
  const description = page.properties?.Description?.rich_text?.[0]?.plain_text || '';
  const thumbnail = page.properties?.Thumbnail?.rich_text?.[0]?.plain_text || '';

  const notionNumericId = page.properties?.NumericId?.number;
  const usingExplicitId = notionNumericId !== null && notionNumericId !== undefined;
  const numericId = usingExplicitId ? notionNumericId : nextAvailableNumericId();

  const paddedId = String(numericId).padStart(3, '0');
  const filename = `${paddedId}-post.md`;
  const filePath = path.join(POSTS_DIR, filename);

  // 안전장치: Notion에 명시적으로 적힌 번호가 이미 다른 글이 쓰고 있는 파일이면
  // 예전 사고(다른 글을 조용히 덮어씀)처럼 되지 않도록 여기서 멈춤.
  if (usingExplicitId && existsSync(filePath)) {
    const existingSlug = readFileSync(filePath, 'utf8').match(/^slug:\s*"([^"]*)"/m)?.[1];
    if (existingSlug && existingSlug !== slug) {
      console.error(`[건너뜀] "${title}" — numericId ${numericId}는 이미 다른 글(slug: ${existingSlug})이 쓰고 있습니다. Notion의 NumericId 값을 확인하세요.`);
      return null;
    }
  }

  const blocks = await getBlocks(page.id);
  const body = convertBlocks(blocks);
  const tagsYaml = tags.length ? tags.map(t => `"${t}"`).join(', ') : '';
  const frontmatter = `---\ntitle: "${title.replace(/"/g, '\\"')}"\ndate: "${dateStart}"\ncategory: "${category}"\ntags: [${tagsYaml}]\nslug: "${slug}"\nnumericId: ${numericId}\ndescription: "${description.replace(/"/g, '\\"').slice(0, 160)}"\nthumbnail: "${thumbnail}"\n---`;
  const fileContent = `${frontmatter}\n\n${body}`;

  writeFileSync(filePath, fileContent, 'utf8');
  execFileSync('git', ['add', filePath], { cwd: REPO_ROOT });
  execFileSync('git', ['commit', '-m', `feat: ${title}`], { cwd: REPO_ROOT });

  await notionFetch(`https://api.notion.com/v1/pages/${page.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ properties: { Synced: { checkbox: true } } })
  });

  console.log(`[완료] ${filename} — ${title}`);
  return filePath;
}

async function main() {
  const pages = await getTargetPages();
  if (pages.length === 0) {
    console.log('발행할 새 글이 없습니다 (Published && !Synced 조건에 맞는 Notion 페이지 없음).');
    return;
  }
  console.log(`${pages.length}개 글 처리 시작...`);
  const written = [];
  for (const page of pages) {
    const result = await processPage(page);
    if (result) written.push(result);
  }
  if (written.length === 0) {
    console.log('실제로 커밋된 글이 없습니다.');
    return;
  }
  if (doPush) {
    execFileSync('git', ['push'], { cwd: REPO_ROOT, stdio: 'inherit' });
    console.log('git push 완료.');
  } else {
    console.log('\n로컬에 커밋만 했습니다. 확인 후 git push로 직접 배포하세요 (또는 --push 옵션으로 재실행).');
  }

  checkNumericIdIntegrity();
}

main().catch(err => {
  console.error('에러:', err.message);
  process.exit(1);
});
