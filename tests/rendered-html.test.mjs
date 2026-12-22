import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders Dong Zhang's academic homepage", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Dong Zhang \| Academic Homepage<\/title>/i);
  assert.match(html, /Dong Zhang/);
  assert.match(html, /张东/);
  assert.match(html, /High-Energy Theory/);
  assert.match(html, /AI for Science/);
  assert.match(html, /Tianjin University/);
  assert.match(html, /ICLR 2027<\/strong>.*?Accepted<\/span>/s);
  assert.ok(html.includes("Finite Teaching, Infinite Horizons: Sharp Guarantees for Min-Aggregation"));
  assert.ok(html.includes("<strong>Dong Zhang</strong>, Yukun Li"));
  assert.ok(html.includes('href="https://openreview.net/forum?id=al7TXa807t"'));
  assert.ok(html.includes('href="https://openreview.net/pdf?id=al7TXa807t"'));
  assert.doesNotMatch(html, /arxiv\.undefined|arxiv\.org\/(?:pdf|abs)\/undefined|arxiv\.org\/(?:pdf|abs)\/2612\.05883/);
  const capacity = html.match(/<article class="publication-entry">.*?<\/article>/gs)
    .find(entry => entry.includes("Storage Capacity and Counting Entropy of the Binary Perceptron at Every Real Margin"));
  assert.match(capacity, /Preprint/);
  assert.match(capacity, /class="publication-authors"><strong>Dong Zhang<\/strong><\/p>/);
  assert.ok(capacity.includes('href="https://hexagonmath.org/2612.05883v1"'));
  assert.ok(capacity.includes('href="https://hexagonmath.org/pdf/2612.05883v1"'));
  assert.match(html, /Query Complexity and Noise Sensitivity Share a Threshold in the Binary Perceptron/);
  assert.match(html, /href="https:\/\/arxiv\.org\/abs\/2612\.24697"/);
  assert.match(html, /href="https:\/\/arxiv\.org\/pdf\/2612\.24697"/);
  assert.match(html, /OpenAlex indexes \d+ papers and reports \d+ citations/);
  const stats = JSON.parse(await readFile(new URL("../app/citations.json", import.meta.url), "utf8"));
  assert.ok(html.includes(`<dt>Citations</dt><dd>${stats.citations}</dd>`));
  assert.ok(html.includes(`<dt>h-index</dt><dd>${stats.hIndex}</dd>`));
  for (const url of ["https://arxiv.org/html/2612.24697v1#bib.bib74", "https://hexagonmath.org/pdf/2612.05883v1#page=46"]) {
    assert.equal(html.includes(`href="${url}"`), stats.supplementalSources.some(source => source.url === url));
  }
  assert.match(html, /href="https:\/\/openalex\.org\/authors\/A5159220679"[^>]*>OpenAlex ↗<\/a>/);
  assert.match(html, /href="https:\/\/api\.openalex\.org\/works\?filter=doi:[^"]+"[^>]*>Citation data/);
  const papers = JSON.parse(await readFile(new URL("../app/publications.json", import.meta.url), "utf8"));
  assert.equal(html.match(/class="publication-entry"/g).length, papers.length);
  assert.ok(html.includes(`<dt>Papers</dt><dd>${papers.length}</dd>`));
  assert.match(html, /The Regular Algorithmic Capacity of the Binary Perceptron/);
  assert.match(html, /<strong>Dong Zhang<\/strong>, Hao Sun/);
  assert.match(html, /href="https:\/\/arxiv\.org\/abs\/2612\.20896"/);
  assert.match(html, /href="https:\/\/arxiv\.org\/pdf\/2612\.20896"/);
  assert.match(html, /MadStree: automated evaluation of tree-level de Sitter correlators/);
  assert.match(html, /Jiaqi Chen, Yi-Xiao Tao, Xinyi Wang, <strong>Dong Zhang<\/strong>/);
  assert.match(html, /href="https:\/\/arxiv\.org\/abs\/2610\.28526"/);
  assert.match(html, /href="https:\/\/arxiv\.org\/pdf\/2610\.28526"/);
  assert.doesNotMatch(html, /No public publications or preprints listed yet/);
  assert.match(html, /Learning Theory/);
  assert.match(html, /Embodied Intelligence/);
  assert.match(html, /href="#contact"/);
  assert.match(html, /id="contact"/);
  assert.match(html, /src="\/images\/tju-emblem\.jpg"/);
  assert.match(html, /src="\/images\/curiosity-studio\.png"/);
  assert.doesNotMatch(html, /zhangdong-cv\.pdf/);
  assert.doesNotMatch(html, /class="eyebrow"/);
  assert.match(html, /href="https:\/\/github\.com\/DongZhang1905"/);
  assert.doesNotMatch(html, /codex-preview|loading skeleton|Starter Project/i);
});

test("keeps the bilingual interface and project assets wired", async () => {
  const [page, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(page, /"use client"/);
  assert.match(page, /type Language = "en" \| "zh"/);
  assert.match(page, /setLanguage\(language === "en" \? "zh" : "en"\)/);
  assert.match(page, /mailto:yanyandreamer@tju\.edu\.cn/);
  assert.match(layout, /title: "Dong Zhang \| Academic Homepage"/);
  assert.doesNotMatch(layout, /codex-preview|Starter Project|_sites-preview/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);

  await assert.rejects(access(new URL("../public/zhangdong-cv.pdf", import.meta.url)));
  await access(new URL("../public/images/curiosity-studio.png", import.meta.url));
  await access(new URL("../public/images/tju-emblem.jpg", import.meta.url));
  await access(new URL("../public/fonts/nunito-latin-variable.woff2", import.meta.url));
  await access(new URL("../public/fonts/dong-rounded-chinese.woff2", import.meta.url));
  await assert.rejects(access(new URL("../app/_sites-preview", import.meta.url)));
});
