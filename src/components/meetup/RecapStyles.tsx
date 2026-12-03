// The recap at /meet/<slug>/recap, on top of HubStyles. Each section changes density from the one before:
// airy demos with screenshots, one dense block of tool names, a ledger of costs, a numbered list.
const CSS = `
  .mr-toc { display:flex; flex-wrap:wrap; gap:0 22px; margin-top:22px; padding-top:6px; border-top:1px solid var(--line); }
  .mr-draft { margin:0 0 28px; padding:14px 0; border-top:1px solid var(--ink); border-bottom:1px solid var(--ink); font-weight:600; }

  .mr-demos { list-style:none; margin:24px 0 0; padding:0; border-bottom:3px double var(--ink); }
  .mr-demo { padding:16px 0 34px; border-top:1px solid var(--ink); scroll-margin-top:24px; }
  .mr-demo-by { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:0 16px; min-height:44px; margin:0; }
  .mr-demo-by b { font-weight:600; }
  .mr-demo-by span { color:var(--muted); font-variant-numeric:lining-nums tabular-nums; }
  .mr-h3 { margin:0; font:600 clamp(1.375rem,1.9vw,1.625rem)/1.15 'Besley',serif; letter-spacing:-.01em; overflow-wrap:anywhere; }
  .mr-demo > p { margin:10px 0 0; max-width:60ch; white-space:pre-line; }

  /* Screenshots stay true to colour: no photo filter, a hairline because many have pale edges. */
  .mr-shot { margin:20px 0 0; }
  .mr-shot img { display:block; width:auto; max-width:100%; height:auto; max-height:40rem; background:var(--line); outline:1px solid var(--line); }
  .mr-shot.is-sized img { width:100%; max-height:none; }
  .mr-shot.is-tall { max-width:20rem; }
  .mr-shot figcaption { margin-top:10px; max-width:60ch; font:italic 400 1rem/1.45 'Besley',serif; color:var(--muted); }
  .mr-links { display:flex; flex-wrap:wrap; gap:0 26px; margin-top:8px; }
  .mr-links a { overflow-wrap:anywhere; }

  .mr-tools { margin:20px 0 0; padding:18px 0 20px; border-top:1px solid var(--ink); border-bottom:3px double var(--ink); max-width:40ch; font:600 clamp(1.25rem,1.8vw,1.5rem)/1.55 'Besley',serif; letter-spacing:-.005em; }
  .mr-tools a { color:var(--green); text-decoration:underline; text-underline-offset:5px; text-decoration-thickness:1px; }
  .mr-tools a:hover { text-decoration-thickness:2px; }
  .mr-note { margin:12px 0 0; color:var(--muted); max-width:56ch; }

  /* Links people shared: a tight ruled list, the link left, who and where right. */
  .mr-video { margin:20px 0 0; }
  .mr-video video { display:block; width:100%; height:auto; aspect-ratio:1920 / 1014; background:#111; outline:1px solid var(--line); }
  .mr-video figcaption { margin-top:10px; max-width:60ch; font:italic 400 1rem/1.45 'Besley',serif; color:var(--muted); }
  .mr-watch { margin:12px 0 0; font-weight:600; }
  .mr-shared { list-style:none; margin:20px 0 0; padding:0; border-top:1px solid var(--ink); border-bottom:3px double var(--ink); }
  .mr-shared li { display:flex; flex-wrap:wrap; align-items:center; gap:0 14px; padding:4px 0 8px; }
  .mr-shared li + li { border-top:1px solid var(--line); }
  .mr-shared b { display:inline-flex; align-items:center; min-height:44px; font-weight:600; }
  .mr-shared span { color:var(--muted); overflow-wrap:anywhere; }
  .mr-shared p { flex-basis:100%; margin:0; max-width:60ch; white-space:pre-line; }
  .mr-section .bk-ledger { margin-top:20px; }
  .mr-section .bk-ledger + .bk-ledger { margin-top:28px; }
  .mr-section .bk-ledger th { padding-right:20px; }
  .mr-section .bk-next span { white-space:pre-line; }
  @media (min-width:861px) { .mr-page .bk-aside { position:sticky; top:24px; align-self:start; } }
`

export function RecapStyles() {
  return <style>{CSS}</style>
}
