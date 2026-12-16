import { writeFile } from "node:fs/promises";
import papers from "../app/publications.json" with { type: "json" };
import snapshot from "../app/citations.json" with { type: "json" };
import { fetchWorks, summarizeCitations } from "./citations.mjs";

const works = await fetchWorks(papers);
if (works.length < snapshot.indexed) throw new Error("Missing previously indexed OpenAlex works");
const updated = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
const summary = summarizeCitations(papers, works, updated);
await writeFile(new URL("../app/citations.json", import.meta.url), JSON.stringify(summary, null, 2) + "\n");
console.log(`OpenAlex indexed ${summary.indexed}/${papers.length} papers. Total citations ${summary.citations} (including ${summary.supplementalCitations} supplemental), h-index ${summary.hIndex} on ${updated}`);
