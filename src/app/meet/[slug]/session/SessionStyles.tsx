// The session page at /meet/<slug>/session, on top of the booking pages' paper and ink kit (BookingStyles) and the poll's chips (PollStyles).
const CSS = `
  .ms-section + .ms-section { margin-top:clamp(48px,6vw,80px); padding-top:clamp(28px,3.5vw,44px); border-top:1px solid var(--ink); }
  .ms-section { scroll-margin-top:24px; }
  .ms-section .bk-copy { max-width:60ch; }

  .ms-run { list-style:none; margin:24px 0 0; padding:0; border-top:1px solid var(--ink); border-bottom:3px double var(--ink); }
  .ms-run li { display:grid; grid-template-columns:6.25rem minmax(0,1fr); gap:0 20px; padding:16px 0; }
  .ms-run li + li { border-top:1px solid var(--line); }
  .ms-when { display:flex; flex-direction:column; font-variant-numeric:lining-nums tabular-nums; }
  .ms-clock { font-weight:600; }
  .ms-mins { color:var(--muted); }
  .ms-run b { display:block; font:600 1.1875rem/1.3 'Besley',serif; }
  .ms-run p { margin:4px 0 0; color:var(--muted); max-width:56ch; }

  .ms-topics { margin-top:24px; border-top:1px solid var(--ink); }
  .ms-topic { padding:24px 0; border-bottom:1px solid var(--line); }
  .ms-topic p { margin:10px 0 0; max-width:60ch; }
  .ms-qs { list-style:none; margin:16px 0 0; padding:2px 0 2px 16px; border-left:3px double var(--red); }
  .ms-qs li { padding:3px 0; font:italic 400 1.0625rem/1.5 'Besley',serif; }

  .ms-rules { list-style:none; margin:18px 0 0; padding:0; border-top:1px solid var(--ink); }
  .ms-rules li { padding:12px 0; border-bottom:1px solid var(--line); max-width:60ch; }

  .ms-invite { margin-top:24px; }
  .ms-invite-text { margin:20px 0 0; padding:16px 0; border-top:1px solid var(--ink); border-bottom:1px solid var(--line); white-space:pre-wrap; overflow-wrap:anywhere; user-select:all; }
  .ms-invite .bk-actions { margin-top:20px; }
  .ms-invite .bk-status { margin:16px 0 0; }
  .ms-links { display:flex; flex-wrap:wrap; gap:0 28px; margin-top:6px; }

  .ms-in { margin:24px 0 0; padding:18px 0; border-top:1px solid var(--ink); border-bottom:3px double var(--ink); }
  .ms-in:focus { outline:none; }
  .ms-in b { display:block; font:600 1.375rem/1.2 'Besley',serif; }
  .ms-in p { margin:8px 0 0; max-width:56ch; }

  @media (max-width:620px) {
    .ms-run li { grid-template-columns:5.25rem minmax(0,1fr); gap:0 14px; }
  }
`

export function SessionStyles() {
  return <style>{CSS}</style>
}
