import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import rehypeSlug from 'rehype-slug';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 사이트맵 lastmod: 글 frontmatter의 updated(있으면) 또는 date를 쓴다.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const postsDir = path.join(__dirname, 'src/content/posts');
const postRaws = fs.existsSync(postsDir)
  ? fs
      .readdirSync(postsDir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => fs.readFileSync(path.join(postsDir, f), 'utf-8'))
  : [];
const frontmatterOf = (raw) => raw.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
const lastmodBySlug = new Map(
  postRaws
    .map((raw) => frontmatterOf(raw))
    .map((front) => [
      front.match(/^slug:\s*"?([^"\n]+?)"?\s*$/m)?.[1],
      front.match(/^updated:\s*"?([^"\n]+?)"?\s*$/m)?.[1]
        ?? front.match(/^date:\s*"?([^"\n]+?)"?\s*$/m)?.[1],
    ])
    .filter(([slug, iso]) => slug && iso && !Number.isNaN(Date.parse(iso)))
);

export default defineConfig({
  site: 'https://game.infoepic.com',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      serialize(item) {
        const m = item.url.match(/^https:\/\/game\.infoepic\.com\/entry\/([^/]+)\/$/);
        const lastmod = m && lastmodBySlug.get(decodeURIComponent(m[1]));
        if (lastmod) item.lastmod = new Date(lastmod).toISOString();
        return item;
      },
    }),
  ],
  output: 'static',
  markdown: {
    rehypePlugins: [rehypeSlug],
  },
});
