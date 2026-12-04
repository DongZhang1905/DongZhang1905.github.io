import { writeFile } from "node:fs/promises";
import { fetchLiterature, summarizeCitations } from "./citations.mjs";

// Stable INSPIRE author identifier, confirmed against the homepage and TJU email.
const papers = await fetchLiterature("a Dong.Zhang.1");
const citingByPaper = [];
for (const paper of papers) {
  citingByPaper.push(await fetchLiterature(`refersto:recid:${paper.id}`));
}
const updated = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
const summary = summarizeCitations(papers, citingByPaper, updated);
await writeFile(new URL("../app/citations.json", import.meta.url), `${JSON.stringify(summary, null, 2)}\n`);
console.log(`INSPIRE: ${summary.papers} papers, ${summary.citations} citations; updated ${updated}`);
