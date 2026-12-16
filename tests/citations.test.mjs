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
    updated: "2026-12-16", indexed: 2, citations: 4, hIndex: 1,
    years: [{ year: 2023, citations: 0 }, { year: 2024, citations: 3 }, { year: 2025, citations: 0 }, { year: 2026, citations: 1 }],
  });
  works[1] = work(papers[1], 2);
  assert.equal(summarizeCitations(papers, works, "2026-12-16").hIndex, 2);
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
