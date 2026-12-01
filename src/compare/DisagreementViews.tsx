// src/compare/DisagreementViews.tsx
// ------------------------------------------------------------
// THE DISAGREEMENT MAP ON SCREEN (v0.14)
// ------------------------------------------------------------
//
// Responsibility:
// - MapStrip: above the answers: how many points they agree on,
//   differ on, or only one said, and the top differences side by side
// - DifferencesView: every point, grouped, with each answer's value
//
// IMPORTANT:
// - renders a DisagreementMap (pure, from buildMap); no logic here
// - says plainly when there is little to compare, and that the map is
//   worked out on this computer from the answers' text
// ------------------------------------------------------------

import { SITE_LABELS, type SiteId } from "../models/site";
import { FEW_COMPARABLE, type DisagreementMap, type MapRow } from "./disagreement/buildMap";

const TOP = 4;

function Value({ row, site }: { row: MapRow; site: SiteId }) {
  const claim = row.claims[site];
  if (!claim) return <span className="aiw-cmp-muted">not mentioned</span>;
  return <span className={`aiw-map-value aiw-map-value--${row.kind}`}>{claim.raw}</span>;
}

function SiteHeads({ sites }: { sites: SiteId[] }) {
  return (
    <>
      <span />
      {sites.map((site) => (
        <span key={site} className="aiw-map-site">
          <span className={`aiw-cmp-dot aiw-cmp-dot--${site}`} aria-hidden="true" />
          {SITE_LABELS[site]}
        </span>
      ))}
    </>
  );
}

function Rows({ rows, sites }: { rows: MapRow[]; sites: SiteId[] }) {
  return (
    <>
      {rows.map((row, i) => (
        <div key={i} className="aiw-map-row" role="row">
          <span className="aiw-map-label" role="rowheader">
            {row.label}
          </span>
          {sites.map((site) => (
            <span key={site} role="cell">
              <Value row={row} site={site} />
            </span>
          ))}
        </div>
      ))}
    </>
  );
}

export function MapStrip(props: { map: DisagreementMap; sites: SiteId[]; onShowAll: () => void }) {
  const { map, sites } = props;
  const few = map.comparable < FEW_COMPARABLE;
  return (
    <section className="aiw-map" aria-label="Where the answers differ">
      <div className="aiw-map-summary">
        <span className="aiw-map-count aiw-map-count--agree">{map.agree.length} agree</span>
        <span className="aiw-map-count aiw-map-count--differ">{map.differ.length} differ</span>
        <span className="aiw-map-count aiw-map-count--only">{map.only.length} only one said</span>
        <span className="aiw-cmp-grow" />
        {few && <span className="aiw-cmp-muted">Few comparable facts in these answers: read them side by side.</span>}
        <button type="button" className="aiw-button aiw-button--sm" onClick={props.onShowAll}>
          All differences
        </button>
      </div>
      {map.differ.length > 0 && (
        <div
          className="aiw-map-grid"
          role="table"
          aria-label="Top differences"
          style={{ gridTemplateColumns: `minmax(120px, 200px) repeat(${sites.length}, minmax(0, 1fr))` }}
        >
          <SiteHeads sites={sites} />
          <Rows rows={map.differ.slice(0, TOP)} sites={sites} />
        </div>
      )}
    </section>
  );
}

export function DifferencesView(props: { map: DisagreementMap; sites: SiteId[]; onClose: () => void }) {
  const { map, sites } = props;
  const grid = { gridTemplateColumns: `minmax(140px, 220px) repeat(${sites.length}, minmax(0, 1fr))` };
  const section = (title: string, kind: string, rows: MapRow[]) =>
    rows.length > 0 && (
      <section className="aiw-map-section" aria-label={title}>
        <h2 className={`aiw-map-heading aiw-map-heading--${kind}`}>
          {title} · {rows.length}
        </h2>
        <div className="aiw-map-grid" role="table" aria-label={title} style={grid}>
          <SiteHeads sites={sites} />
          <Rows rows={rows} sites={sites} />
        </div>
      </section>
    );
  return (
    <div className="aiw-cmp-sheet" role="dialog" aria-label="All differences">
      <header className="aiw-cmp-head">
        <h1 className="aiw-cmp-title">Where the answers differ</h1>
        <span className="aiw-cmp-grow" />
        <button type="button" className="aiw-button" onClick={props.onClose}>
          Back to the answers
        </button>
      </header>
      <div className="aiw-cmp-sheet__body">
        {section("They differ", "differ", map.differ)}
        {section("Only one said", "only", map.only)}
        {section("All agree", "agree", map.agree)}
        <p className="aiw-cmp-muted">
          Worked out on your computer from the answers' text: amounts, numbers, years and names. It doesn't judge
          reasoning or tone, so read the answers too.
        </p>
      </div>
    </div>
  );
}
