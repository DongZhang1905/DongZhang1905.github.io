import assert from "node:assert/strict";
import test from "node:test";
import { fetchLiterature, summarizeCitations } from "../scripts/citations.mjs";

const record = (id, year) => ({ id, metadata: { earliest_date: `${year}-01-01` } });

test("counts citations to each paper, computes h-index, and keeps zero years", () => {
  const sharedCitation = record("c1", 2024);
  const result = summarizeCitations(
    [record("p1", 2023), record("p2", 2024)],
    [[sharedCitation, record("c2", 2026)], [sharedCitation]],
    "2026-11-17",
  );
  assert.deepEqual(result, {
    updated: "2026-11-17", papers: 2, citations: 3, hIndex: 1,
    years: [{ year: 2023, citations: 0 }, { year: 2024, citations: 2 }, { year: 2025, citations: 0 }, { year: 2026, citations: 1 }],
  });
  assert.equal(summarizeCitations([record("p1", 2026), record("p2", 2026)], [[sharedCitation, record("c2", 2026)], [sharedCitation, record("c2", 2026)]], "2026-11-17").hIndex, 2);
});

test("retrieves later INSPIRE pages and rejects failed requests", async () => {
  const pages = [
    { hits: { hits: [record("1", 2026)] }, links: { next: "https://inspirehep.net/api/literature/?page=2" } },
    { hits: { hits: [record("2", 2026)] }, links: {} },
  ];
  const result = await fetchLiterature("a D.Zhang.61", async () => Response.json(pages.shift()));
  assert.equal(result.length, 2);
  await assert.rejects(fetchLiterature("a D.Zhang.61", async () => new Response(null, { status: 503 })), /HTTP 503/);
});

test("does not publish a misleading annual count when a citation has no year", () => {
  assert.throws(() => summarizeCitations([record("p1", 2026)], [[{ id: "c1", metadata: {} }]], "2026-11-17"), /No citation year/);
});
