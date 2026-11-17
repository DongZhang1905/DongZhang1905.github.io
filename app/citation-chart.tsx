import data from "./citations.json";

export default function CitationChart({ language }: { language: "en" | "zh" }) {
  const zh = language === "zh";
  const ceiling = Math.max(2, Math.ceil(Math.max(...data.years.map((entry) => entry.citations)) / 2) * 2);
  const rows = [
    [zh ? "论文" : "Papers", data.papers],
    [zh ? "总被引" : "Citations", data.citations],
    ["h-index", data.hIndex],
  ] as const;

  return (
    <div className="citation-panel" aria-labelledby="citations-title">
      <div className="citation-heading">
        <h3 id="citations-title">{zh ? "引用统计" : "Citation statistics"}</h3>
        <span>{zh ? "更新于" : "Updated"} <time dateTime={data.updated}>{data.updated}</time></span>
      </div>
      <dl className="citation-metrics">
        {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <figure className="citation-figure">
        <figcaption>{zh ? "每年被引次数" : "Citations by year"}</figcaption>
        <div className="citation-chart" role="img" aria-label={`${zh ? "每年被引次数" : "Citations by year"}: ${data.years.map(({ year, citations }) => `${year}: ${citations}`).join("; ")}`}>
          <div className="citation-ticks" aria-hidden="true"><span>{ceiling}</span><span>{ceiling / 2}</span><span>0</span></div>
          <div className="citation-plot" aria-hidden="true">
            <div className="citation-grid"><i /><i /><i /></div>
            <div className="citation-bars">
              {data.years.map(({ year, citations }) => (
                <div className="citation-column" key={year}>
                  <div className="citation-bar" style={{ height: `${citations / ceiling * 100}%` }}><span>{citations}</span></div>
                  <span className="citation-year">{year}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </figure>
      <div className="citation-sources">
        <p>{zh ? "数据来源：" : "Data source: "}<a href="https://inspirehep.net/authors/3229214" target="_blank" rel="noreferrer">INSPIRE ↗</a><span aria-hidden="true"> · </span><a href="https://scholar.google.com/citations?user=ImMJNPgAAAAJ&hl=zh-CN" target="_blank" rel="noreferrer">Google Scholar ↗</a></p>
      </div>
    </div>
  );
}
