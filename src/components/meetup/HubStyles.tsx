// The meetup hub's pages (/meet/hub/..., and the recap), on top of the booking pages' paper and ink kit
// (BookingStyles), the poll's chips (PollStyles) and the session page's sections (SessionStyles).
const CSS = `
  .mh-account { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:0 22px; }
  .mh-account p { margin:0; color:var(--muted); }
  .mh-account b { color:var(--ink); font-weight:600; }
  .mh-account form { display:flex; }
  .mh-account .bk-linkbutton { font-size:1.0625rem; }
  .mh-top-link[aria-current="page"] { text-decoration-thickness:2px; }

  /* The folio row as the hub's tabs. The current one sits on a 3px ink rule, like the hero ledger's tabs. */
  .mh-folio { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:0 20px; border-top:1px solid var(--ink); border-bottom:1px solid var(--line); }
  .mh-tabs { display:flex; flex-wrap:wrap; gap:0 26px; margin:0; padding:0; list-style:none; }
  .mh-tabs a { position:relative; display:inline-flex; align-items:center; min-height:46px; font-weight:600; text-decoration:none; }
  .mh-tabs a::after { content:''; position:absolute; left:0; right:0; bottom:-1px; height:3px; background:transparent; transition:background .2s; }
  .mh-tabs a:hover::after { background:var(--muted); }
  .mh-tabs a[aria-current="page"]::after { background:var(--ink); }
  .mh-fact { margin:0; padding:10px 0; color:var(--muted); font-variant-numeric:lining-nums tabular-nums; }

  /* A session's own pages, one quieter row under the tabs. */
  .mh-session { display:flex; flex-wrap:wrap; align-items:center; gap:0 22px; border-bottom:1px solid var(--line); }
  .mh-session > span { color:var(--muted); }
  .mh-session ul { display:flex; flex-wrap:wrap; gap:0 22px; margin:0; padding:0; list-style:none; }
  .mh-session a { display:inline-flex; align-items:center; min-height:44px; color:var(--green); text-decoration:underline; text-underline-offset:5px; text-decoration-thickness:1px; }
  .mh-session a:hover { text-decoration-thickness:2px; }
  .mh-session a[aria-current="page"] { color:var(--ink); font-weight:600; text-decoration:none; }

  .mh-crumbs ol { display:flex; flex-wrap:wrap; align-items:center; margin:0 0 4px; padding:0; list-style:none; color:var(--muted); }
  .mh-crumbs li { display:inline-flex; align-items:center; min-width:0; }
  .mh-crumbs li:not(:last-child)::after { content:'/'; margin:0 10px; }
  .mh-crumbs a { display:inline-flex; align-items:center; min-height:44px; color:var(--green); font-weight:600; text-decoration:underline; text-underline-offset:5px; text-decoration-thickness:1px; }
  .mh-crumbs a:hover { text-decoration-thickness:2px; }
  .mh-crumbs [aria-current="page"] { color:var(--ink); font-weight:600; overflow-wrap:anywhere; }

  /* A ruled block with one bold line: nothing here yet, or not for you yet. */
  .mh-empty { margin:20px 0 0; padding:22px 0 24px; border-top:1px solid var(--ink); border-bottom:3px double var(--ink); }
  .mh-empty b { display:block; font:600 1.375rem/1.2 'Besley',serif; letter-spacing:-.01em; }
  .mh-empty p { margin:8px 0 0; max-width:52ch; }
  .bk-step > .mh-empty:first-child { margin-top:0; }

  /* Ruled list, label left and a quiet fact right. */
  .mh-list { list-style:none; margin:18px 0 0; padding:0; border-top:1px solid var(--ink); }
  .mh-list li { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:0 16px; min-height:48px; padding:4px 0; border-bottom:1px solid var(--line); }
  .mh-list li > span { color:var(--muted); }
  .mh-list b { font-weight:600; }
  .mh-aside-block + .mh-aside-block { margin-top:clamp(36px,4vw,56px); }
  .mh-aside-block .bk-copy { margin-top:12px; }

  /* The hub's list of recaps: a ledger of sessions, the title large, who can see it on the right. */
  .mh-recaps { list-style:none; margin:20px 0 0; padding:0; border-top:1px solid var(--ink); border-bottom:3px double var(--ink); }
  .mh-recaps li { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:0 20px; padding:10px 0 12px; }
  .mh-recaps li + li { border-top:1px solid var(--line); }
  .mh-recaps a { display:inline-flex; align-items:center; min-height:48px; font:600 clamp(1.25rem,1.7vw,1.5rem)/1.2 'Besley',serif; letter-spacing:-.01em; color:var(--green); text-decoration:underline; text-underline-offset:6px; text-decoration-thickness:1px; }
  .mh-recaps a:hover { text-decoration-thickness:2px; }
  .mh-recaps span { color:var(--muted); }

  .bk-step > .bk-form:first-child, .bk-step > .ms-in:first-child { margin-top:0; }
  .mh-after { margin-top:40px; }
  .mh-wait { color:var(--muted); font-variant-numeric:lining-nums tabular-nums; }

  @media (max-width:620px) {
    .mh-tabs { gap:0 20px; }
    .mh-fact { display:none; }
    .mh-account .mh-as { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
  }
`

export function HubStyles() {
  return <style>{CSS}</style>
}
