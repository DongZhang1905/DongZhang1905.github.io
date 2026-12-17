import assert from "node:assert/strict";
import test from "node:test";
import { fetchWorks, summarizeCitations } from "../scripts/citations.mjs";

const papers = [
  { date: "2023-01-01", arxiv: "2301.00001" },
  { date: "2024-01-01", arxiv: "2401.00002" },
];
const work = (paper, n) => ({
  id: paper.arxiv, doi: "https://doi.org/10.48550/arxiv." + paper.arxiv,
  cited_by_count: n, counts_by_year: [{ year: 2024, cited_by_count: n }],
});

test("sums per-paper citations, computes h-index and includes years with zero citations", () => {
  const works = [work(papers[0], 2), work(papers[1], 1)];
  works[0].counts_by_year.push({ year: 2026, cited_by_count: 1 });
  works[0].cited_by_count++;
  assert.deepEqual(summarizeCitations(papers, works, "2026-12-16"), {
    updated: "2026-12-16", indexed: 2, supplementalCitations: 0, citations: 4, hIndex: 1,
    years: [{ year: 2023, citations: 0 }, { year: 2024, citations: 3 }, { year: 2025, citations: 0 }, { year: 2026, citations: 1 }],
  });
  works[1] = work(papers[1], 2);
  assert.equal(summarizeCitations(papers, works, "2026-12-16").hIndex, 2);
});

test("counts reference 74 once before and after OpenAlex indexes the citation", () => {
  const listed = ["2612.24697", "2612.20896", "2610.28526"].map(arxiv => ({ arxiv, date: "2026-12-01" }));
  const [source, target, other] = listed.map((p, i) => ({
    ...work(p, i === 2 ? 7 : 0), counts_by_year: [{ year: 2026, cited_by_count: i === 2 ? 7 : 0 }],
    referenced_works: [],
  }));
  function check(works, supplement) {
    const result = summarizeCitations(listed, works, "2026-12-17");
    assert.equal(result.supplementalCitations, supplement);
    assert.equal(result.citations, 8);
    assert.equal(result.hIndex, 1);
    assert.deepEqual(result.years, [{ year: 2026, citations: 8 }]);
  }
  check([target, other], 1);
  check([source, target, other], 1);
  source.referenced_works.push(target.id);
  check([source, target, other], 1);
  target.cited_by_count = target.counts_by_year[0].cited_by_count = 1;
  check([source, target, other], 0);
});

test("OpenReview entries without an arXiv ID do not generate DOI requests", async () => {
  const urls = [];
  await fetchWorks([{ openreview: "al7TXa807t" }, ...papers], async url => {
    urls.push(url.pathname);
    return new Response(null, { status: 404 });
  });
  assert.deepEqual(urls, papers.map(p => "/works/doi:10.48550/arxiv." + p.arxiv));
});

test("a new preprint can be listed before its DOI is indexed", async () => {
  const works = await fetchWorks(papers, async url => url.pathname.endsWith(papers[0].arxiv)
    ? Response.json(work(papers[0], 7)) : new Response(null, { status: 404 }));
  const result = summarizeCitations(papers, works, "2026-12-16");
  assert.equal(result.indexed, 1);
  assert.equal(result.citations, 7);
});

test("rejects failed requests, duplicate DOIs, mismatches and invalid annual data", async () => {
  await assert.rejects(fetchWorks(papers, async () => new Response(null, { status: 429 })), /HTTP 429/);
  await assert.rejects(fetchWorks([papers[0], papers[0]]), /Duplicate/);
  await assert.rejects(fetchWorks(papers, async () => Response.json(work(papers[1], 1))), /Unexpected/);
  assert.throws(() => summarizeCitations(papers, [], "2026-12-16"), /No OpenAlex/);
  assert.throws(() => summarizeCitations(papers, [{ ...work(papers[0], 1), counts_by_year: [] }], "2026-12-16"), /Inconsistent/);
});
