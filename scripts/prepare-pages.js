import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const distAssetsDir = path.join(distDir, 'assets');
const rootAssetsDir = path.join(rootDir, 'assets');

console.log('[prepare-pages] Preparing repository for GitHub Pages (main & / root)...');

// 1. Ensure root assets directory exists
if (!fs.existsSync(rootAssetsDir)) {
  fs.mkdirSync(rootAssetsDir, { recursive: true });
}

// 2. Copy all files and subdirectories from dist/assets to root assets/
if (fs.existsSync(distAssetsDir)) {
  fs.cpSync(distAssetsDir, rootAssetsDir, { recursive: true });
  console.log('[prepare-pages] Copied dist/assets recursively to root assets/');
}

// 3. Copy dist/index.html to root index.html
const distHtml = path.join(distDir, 'index.html');
const rootHtml = path.join(rootDir, 'index.html');
if (fs.existsSync(distHtml)) {
  fs.copyFileSync(distHtml, rootHtml);
  console.log('[prepare-pages] Updated root index.html with production bundle');

  // 4. Create 404.html SPA fallback at root
  const root404 = path.join(rootDir, '404.html');
  fs.copyFileSync(distHtml, root404);
  console.log('[prepare-pages] Created root 404.html fallback');
}

// 5. Ensure .nojekyll exists at root
const nojekyll = path.join(rootDir, '.nojekyll');
if (!fs.existsSync(nojekyll)) {
  fs.writeFileSync(nojekyll, '');
  console.log('[prepare-pages] Created root .nojekyll');
}

console.log('[prepare-pages] Repository is now 100% ready for GitHub Pages: Branch "main" and Folder "/ (root)"!');
