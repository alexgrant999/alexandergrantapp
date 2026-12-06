// Work that agents and scheduled jobs actually did for clients. Real entries only, taken from change logs and run records.
export type NightShiftEntry = {
  /** YYYY-MM-DD, the day the work happened. */
  date: string
  /** HH:mm in New York time. Only when the source records a time. */
  time?: string
  /** Who it was for, without naming them: "An outdoor apparel store". */
  client: string
  /** One plain sentence in the past tense. */
  did: string
  /** Where the entry came from. Never rendered. */
  source: string
}

export const NIGHT_SHIFT: NightShiftEntry[] = [
  {
    date: '2026-12-05',
    time: '12:05',
    client: "A group of children's art studios",
    did: "Kept ads off children's videos so they reach parents instead.",
    source: 'automation/ads-ops/logs/playday/google-ads-changes-2026-12-05.md:3',
  },
  {
    date: '2026-12-05',
    client: "A group of children's art studios",
    did: 'Built a paused YouTube ad campaign with two short videos, ready for review.',
    source: 'automation/ads-ops/logs/playday/google-ads-changes-2026-12-05.md:52',
  },
  {
    date: '2026-12-05',
    client: 'My own site',
    did: 'Built two paused search ad campaigns, one for software and one for Shopify growth.',
    source: 'automation/ads-ops/logs/alexgrant/google-ads-changes-2026-12-05.md:15',
  },
  {
    date: '2026-12-04',
    time: '13:40',
    client: "A group of children's art studios",
    did: 'Held desk booking emails for two minutes so a mistaken booking can be undone quietly.',
    source: 'playday 1b9d1cd5',
  },
  {
    date: '2026-12-04',
    time: '06:27',
    client: "A group of children's art studios",
    did: 'Paused a search ad campaign whose searches another campaign already covered.',
    source: 'automation/ads-ops/logs/playday/google-ads-changes-2026-12-04.md:3',
  },
  {
    date: '2026-11-30',
    time: '19:09',
    client: "A group of children's art studios",
    did: 'Fixed cancellations so a seat paid with points returns its full value as credit.',
    source: 'playday 2cd13191',
  },
  {
    date: '2026-11-30',
    time: '05:09',
    client: 'A yoga directory',
    did: "Ran the weekly check of the directory's internal links and found two broken.",
    source: 'findyoga-nextjs 02a8aa9',
  },
  {
    date: '2026-11-27',
    time: '11:10',
    client: 'A yoga directory',
    did: "Sent visitors from a closed studio's page to the city's studio list instead.",
    source: 'findyoga-nextjs 22693a4',
  },
  {
    date: '2026-11-26',
    time: '10:38',
    client: 'A yoga directory',
    did: 'Added a top-rated studios section to the yoga pages of larger cities.',
    source: 'findyoga-nextjs cd64647',
  },
  {
    date: '2026-11-23',
    time: '17:27',
    client: "A group of children's art studios",
    did: 'Fixed a camp page button that showed school year prices instead of summer prices.',
    source: 'playday 8e40826e',
  },
  {
    date: '2026-11-01',
    time: '18:12',
    client: 'A coaching check-in service',
    did: 'Stopped coaches getting alerts for texts they sent themselves.',
    source: 'teddycalls c93af4b',
  },
  {
    date: '2026-10-23',
    time: '12:22',
    client: 'A coaching check-in service',
    did: "Made an unanswered check-in call follow up with a text of the day's routine.",
    source: 'teddycalls 0c61e9f',
  },
  {
    date: '2026-10-11',
    time: '11:32',
    client: 'A sewing school',
    did: "Let staff move a student's booking from one class time to another.",
    source: 'sewing-class d697035',
  },
]
