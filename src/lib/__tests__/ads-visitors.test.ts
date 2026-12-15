import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { ADS_RANGES } from '@/types/ads'
import {
  adGroupNameFor,
  BOOKING_EVENT,
  buildVisitors,
  clarityRecordingsUrl,
  ga4Requests,
  ga4ServiceAccount,
  ga4Value,
  getAdsVisitors,
  mapClarityInsights,
  mapNextPages,
  mapVisitorRows,
  type Ga4Report,
} from '@/lib/services/ads-visitors'

const row = (dims: string[], metrics: (string | number)[]) => ({ dimensionValues: dims.map(value => ({ value })), metricValues: metrics.map(value => ({ value: String(value) })) })

// The shapes batchRunReports returned for property 478059970 on 2026-12-14, cut down, with a booking and a typed search added.
const REPORTS: Ga4Report[] = [
  {
    rows: [
      row(['(not set)', '(not set)', '/'], [4, 0, 0, 1]),
      row(['ai consulting for small business', 't5-ai-consulting', '/ai-consulting-for-small-business'], [3, 2, 63, 2]),
      row(['class booking software', 't2-studio-booking/204299130844', '/custom-booking-software-for-studios'], [3, 0, 14, 1]),
      row(['ai automation for small business', 't5-ai-consulting', '/book'], [2, 1, 1, 1.5]),
      row(['ghost', 't5-ai-consulting', '/nowhere'], [0, 0, 0, 0]),
    ],
  },
  { rows: [row(['ai automation for small business', 't5-ai-consulting', '/book'], [2]), row(['ai consulting for small business', 't5-ai-consulting', '/ai-consulting-for-small-business'], [1])] },
  { rows: [row(['ai consulting for small business', 't5-ai-consulting', '/ai-consulting-for-small-business'], [1])] },
  {
    rows: [
      row(['/ai-consulting-for-small-business', '/ai-consulting-for-small-business', 't5-ai-consulting'], [12]),
      row(['/ai-consulting-for-small-business', '/', 't5-ai-consulting'], [2]),
      row(['/custom-booking-software-for-studios', '/', 't2-studio-booking/204299130844'], [1]),
      row(['/ai-consulting-for-small-business', '/site-report', 't5-ai-consulting'], [1]),
      row(['/', '/', '(not set)'], [4]),
      row(['/', '(not set)', '(not set)'], [1]),
      row(['/', '/book', '(not set)'], [1]),
    ],
  },
  {
    rows: [
      row(['ai consultant near me', 'ai consulting for small business', 't5-ai-consulting', '/ai-consulting-for-small-business'], [2]),
      row(['small business ai help', 'ai consulting for small business', 't5-ai-consulting', '/ai-consulting-for-small-business'], [1]),
      row(['(not set)', 'class booking software', 't2-studio-booking/204299130844', '/custom-booking-software-for-studios'], [3]),
    ],
  },
]

const LOOKUP = {
  names: new Map([
    ['207873344372', 'T5 AI consulting'],
    ['204299130844', 'T2 studio booking software'],
  ]),
  tags: new Map([['t5-ai-consulting', '207873344372']]),
}

describe('the Analytics requests', () => {
  test('five reports, each limited to google / cpc sessions on the site, with or without www', () => {
    for (const range of ADS_RANGES) {
      const requests = ga4Requests(range, 'alexandergrant.app')
      assert.equal(requests.length, 5)
      for (const request of requests) {
        const filters = JSON.stringify(request.dimensionFilter)
        assert.ok(filters.includes('{"fieldName":"sessionSource","stringFilter":{"matchType":"EXACT","value":"google"}}'))
        assert.ok(filters.includes('{"fieldName":"sessionMedium","stringFilter":{"matchType":"EXACT","value":"cpc"}}'))
        assert.ok(filters.includes('{"fieldName":"hostName","inListFilter":{"values":["alexandergrant.app","www.alexandergrant.app"]}}'))
      }
    }
  })

  test('the long ranges end yesterday, as Google Ads counts them', () => {
    assert.deepEqual(ga4Requests('today', 'a.example')[0].dateRanges, [{ startDate: 'today', endDate: 'today' }])
    assert.deepEqual(ga4Requests('yesterday', 'a.example')[0].dateRanges, [{ startDate: 'yesterday', endDate: 'yesterday' }])
    assert.deepEqual(ga4Requests('7d', 'a.example')[0].dateRanges, [{ startDate: '7daysAgo', endDate: 'yesterday' }])
    assert.deepEqual(ga4Requests('30d', 'a.example')[0].dateRanges, [{ startDate: '30daysAgo', endDate: 'yesterday' }])
  })

  test('the calendar ranges follow the given local date, across a year end', () => {
    assert.deepEqual(ga4Requests('month', 'a.example', '2026-12-14')[0].dateRanges, [{ startDate: '2026-12-01', endDate: 'today' }])
    assert.deepEqual(ga4Requests('last-month', 'a.example', '2026-12-14')[0].dateRanges, [{ startDate: '2026-11-01', endDate: '2026-11-30' }])
    assert.deepEqual(ga4Requests('last-month', 'a.example', '2027-01-03')[0].dateRanges, [{ startDate: '2026-12-01', endDate: '2026-12-31' }])
    assert.deepEqual(ga4Requests('all', 'a.example', '2026-12-14')[0].dateRanges, [{ startDate: '2015-08-14', endDate: 'today' }])
  })

  test('the booking page and the booking event are counted on the same rows, and the typed search is kept apart', () => {
    const [rows, reached, booked, next, searches] = ga4Requests('7d', 'a.example')
    const names = (request: { dimensions: { name: string }[] }) => request.dimensions.map(d => d.name)
    assert.deepEqual(names(rows), ['sessionManualTerm', 'sessionManualAdContent', 'landingPage'])
    assert.deepEqual(names(reached), names(rows))
    assert.deepEqual(names(booked), names(rows))
    assert.ok(JSON.stringify(reached.dimensionFilter).includes('{"fieldName":"pagePath","stringFilter":{"matchType":"EXACT","value":"/book"}}'))
    assert.ok(JSON.stringify(booked.dimensionFilter).includes(`"value":"${BOOKING_EVENT}"`))
    assert.equal(BOOKING_EVENT, 'book_call')
    assert.deepEqual(names(next), ['landingPage', 'pagePath', 'sessionManualAdContent'])
    assert.deepEqual(names(searches), ['sessionGoogleAdsQuery', ...names(rows)])
    assert.equal(names(rows).includes('sessionGoogleAdsQuery'), false)
  })
})

describe('reading Analytics rows', () => {
  test('missing values are null', () => {
    for (const blank of ['(not set)', '(not provided)', '(Not Set)', '', '  ', undefined]) assert.equal(ga4Value(blank), null, String(blank))
    assert.equal(ga4Value(' class booking '), 'class booking')
  })

  test('rows carry the keyword, the ad group, engagement and both booking counts', () => {
    const rows = mapVisitorRows(REPORTS, LOOKUP)
    assert.deepEqual(rows.map(r => r.sessions), [4, 3, 3, 2])
    assert.deepEqual(rows[1], {
      keyword: 'ai consulting for small business',
      searchTerm: 'ai consultant near me, small business ai help',
      adGroupName: 'T5 AI consulting',
      landingPage: '/ai-consulting-for-small-business',
      sessions: 3,
      engagedSessions: 2,
      avgEngagementSeconds: 21,
      pagesPerSession: 2,
      reachedBooking: 1,
      booked: 1,
      recordingsUrl: null,
    })
    assert.deepEqual([rows[0].keyword, rows[0].adGroupName, rows[0].searchTerm, rows[0].avgEngagementSeconds], [null, null, null, 0])
    assert.deepEqual([rows[2].adGroupName, rows[2].searchTerm, rows[2].reachedBooking, rows[2].booked], ['T2 studio booking software', null, 0, 0])
    assert.deepEqual([rows[3].landingPage, rows[3].reachedBooking, rows[3].pagesPerSession], ['/book', 2, 1.5])
  })

  test('the ad group is the real name when Google Ads knows the tag or the id, otherwise the tag as sent', () => {
    assert.equal(adGroupNameFor('t5-ai-consulting', LOOKUP), 'T5 AI consulting')
    assert.equal(adGroupNameFor('anything/204299130844', LOOKUP), 'T2 studio booking software')
    assert.equal(adGroupNameFor('t9-unknown', LOOKUP), 't9-unknown')
    assert.equal(adGroupNameFor('t9-unknown/123456789012', LOOKUP), 't9-unknown')
    assert.equal(adGroupNameFor('t5-ai-consulting', null), 't5-ai-consulting')
    assert.equal(adGroupNameFor(null, LOOKUP), null)
  })

  test('empty or short reports give no rows rather than throwing', () => {
    assert.deepEqual(mapVisitorRows([], null), [])
    assert.deepEqual(mapVisitorRows([{}], null), [])
    assert.deepEqual(mapVisitorRows([{ rows: [{}] }], null), [])
  })

  test('next pages leave out the landing page itself and add up across landing pages', () => {
    assert.deepEqual(mapNextPages(REPORTS[3]), [
      { path: '/', sessions: 3 },
      { path: '/book', sessions: 1 },
      { path: '/site-report', sessions: 1 },
    ])
    assert.deepEqual(mapNextPages(undefined), [])
  })

  test('rows and next pages narrow to the ad groups a tag names, by tag or by id', () => {
    const t5 = new Set(['207873344372'])
    const t2 = new Set(['204299130844'])
    assert.deepEqual(mapVisitorRows(REPORTS, LOOKUP, t5).map(r => [r.adGroupName, r.sessions]), [['T5 AI consulting', 3], ['T5 AI consulting', 2]])
    assert.deepEqual(mapVisitorRows(REPORTS, LOOKUP, t2).map(r => [r.keyword, r.sessions]), [['class booking software', 3]])
    assert.deepEqual(mapNextPages(REPORTS[3], LOOKUP, t5), [{ path: '/', sessions: 2 }, { path: '/site-report', sessions: 1 }])
    assert.deepEqual(mapNextPages(REPORTS[3], LOOKUP, t2), [{ path: '/', sessions: 1 }])
    assert.deepEqual(mapVisitorRows(REPORTS, LOOKUP, new Set(['999'])), [])
    // Without the tag lookup only the id form can be placed.
    assert.deepEqual(mapVisitorRows(REPORTS, null, t5), [])
    assert.equal(mapVisitorRows(REPORTS, null, t2).length, 1)
  })
})

describe('Clarity', () => {
  test('the recordings link is the project page, and only for a plain project id', () => {
    assert.equal(clarityRecordingsUrl('zsm6kawkcx'), 'https://clarity.microsoft.com/projects/view/zsm6kawkcx/impressions')
    for (const bad of [null, '', 'abc', 'a/b/../c', 'zsm6kawkcx?x=1']) assert.equal(clarityRecordingsUrl(bad), null, String(bad))
  })

  test('insights are the google / cpc row of each metric, and unknown shapes give nothing', () => {
    const body = [
      {
        metricName: 'Traffic',
        information: [
          { totalSessionCount: '9554', totalBotSessionCount: '8369', distantUserCount: '189733', PagesPerSessionPercentage: 1.0931, Source: 'bing', Medium: 'organic' },
          { totalSessionCount: '14', totalBotSessionCount: '1', distantUserCount: '12', PagesPerSessionPercentage: 1.4286, Source: 'Google', Medium: 'CPC' },
        ],
      },
      { metricName: 'ScrollDepth', information: [{ averageScrollDepth: 41.26, Source: 'google', Medium: 'cpc' }] },
      { metricName: 'DeadClickCount', information: [{ sessionsCount: '2', sessionsWithMetricPercentage: 14.29, Source: 'google', Medium: 'cpc' }] },
      { metricName: 'RageClickCount', information: [{ somethingElse: 1, Source: 'google', Medium: 'cpc' }] },
      { metricName: 'QuickbackClick', information: 'not a list' },
      null,
    ]
    assert.deepEqual(mapClarityInsights(body), [
      { label: 'Sessions recorded', value: '14' },
      { label: 'Pages per session', value: '1.43' },
      { label: 'Average scroll depth', value: '41.3%' },
      { label: 'Sessions with dead clicks', value: '14.3%' },
    ])
    assert.deepEqual(mapClarityInsights({ error: 'nope' }), [])
    assert.deepEqual(mapClarityInsights([{ metricName: 'Traffic', information: [{ totalSessionCount: '5', Source: 'google', Medium: 'organic' }] }]), [])
  })
})

describe('the visitors answer', () => {
  test('notes say what is missing, and leave the Clarity filter steps to the screen', () => {
    const noSearches = buildVisitors(REPORTS.slice(0, 4), '2026-12-14T12:00:00.000Z', LOOKUP, { projectId: 'zsm6kawkcx', insights: null })
    assert.equal(noSearches.rows.length, 4)
    assert.equal(noSearches.clarity.recordingsUrl, 'https://clarity.microsoft.com/projects/view/zsm6kawkcx/impressions')
    assert.equal(noSearches.clarity.insights, null)
    assert.ok(noSearches.notes.some(note => note.startsWith('The typed search is blank')))
    // The screen prints the Clarity filter steps beside its link, so the notes do not repeat them.
    assert.equal(noSearches.notes.some(note => note.includes('Source: google')), false)
    assert.ok(noSearches.rows.every(r => r.recordingsUrl === null))

    const withSearches = buildVisitors(REPORTS, '2026-12-14T12:00:00.000Z', LOOKUP, { projectId: null, insights: [{ label: 'Sessions recorded', value: '14' }] })
    assert.equal(withSearches.notes.some(note => note.startsWith('The typed search is blank')), false)
    assert.equal(withSearches.clarity.recordingsUrl, null)
    assert.equal(withSearches.notes.some(note => note.includes('Source: google')), false)
    assert.ok(withSearches.notes.some(note => note.includes('last 3 days')))

    const empty = buildVisitors([], '2026-12-14T12:00:00.000Z', null, { projectId: null, insights: null })
    assert.deepEqual(empty.rows, [])
    assert.equal(empty.notes[0], 'Google Analytics has no visits from Google ads in this range')
    assert.deepEqual([noSearches.covers, withSearches.covers, empty.covers], ['account', 'account', 'account'])
    for (const note of [...noSearches.notes, ...withSearches.notes, ...empty.notes]) assert.doesNotMatch(note, /[\u2013\u2014]/)
  })

  const AT = '2026-12-14T12:00:00.000Z'
  const NO_CLARITY = { projectId: null, insights: null }
  const scope = (adGroupId: string | null, adGroupName: string | null) => ({ campaignId: '24594727086', campaignName: 'AG Software, US', channel: 'Search', adGroupId, adGroupName })

  test('an ad group: its rows only, and the visits with no tag are counted out loud', () => {
    const visitors = buildVisitors(REPORTS, AT, LOOKUP, { projectId: null, insights: [{ label: 'Sessions recorded', value: '14' }] }, { scope: scope('207873344372', 'T5 AI consulting'), adGroupIds: ['207873344372'] })
    assert.equal(visitors.covers, 'adGroup')
    assert.deepEqual(visitors.rows.map(r => [r.adGroupName, r.sessions]), [['T5 AI consulting', 3], ['T5 AI consulting', 2]])
    assert.deepEqual(visitors.nextPages, [{ path: '/', sessions: 2 }, { path: '/site-report', sessions: 1 }])
    assert.ok(visitors.notes.includes('4 paid visits in this range carried no ad group tag, so they could not be placed and are left out'))
    assert.ok(visitors.notes.includes('The Clarity figures cover all paid visits over the last 3 days, whatever is selected and whatever range is chosen above'))
  })

  test('a campaign: the rows of every ad group in it', () => {
    const visitors = buildVisitors(REPORTS, AT, LOOKUP, NO_CLARITY, { scope: scope(null, null), adGroupIds: ['207873344372', '204299130844', '200433494297'] })
    assert.equal(visitors.covers, 'campaign')
    assert.deepEqual(visitors.rows.map(r => r.sessions), [3, 3, 2])
  })

  test('a selection with tagged visits elsewhere but none of its own is empty and says so', () => {
    const visitors = buildVisitors(REPORTS, AT, LOOKUP, NO_CLARITY, { scope: scope('200433494297', 'T4 made-to-measure software'), adGroupIds: ['200433494297'] })
    assert.deepEqual([visitors.covers, visitors.rows, visitors.nextPages], ['adGroup', [], []])
    assert.equal(visitors.notes[0], 'Google Analytics has no visits tagged with this ad group in this range')
  })

  test('a selection Analytics cannot separate comes back account-wide, with a note', () => {
    // Performance Max: a campaign with no ad groups for a tag to name.
    const pmax = buildVisitors(REPORTS, AT, LOOKUP, NO_CLARITY, { scope: { ...scope(null, null), channel: 'Performance Max' }, adGroupIds: [] })
    assert.deepEqual([pmax.covers, pmax.rows.length, pmax.nextPages.length], ['account', 4, 3])
    assert.match(pmax.notes[0], /^Google Analytics cannot tell this campaign's visits from the rest/)

    // No visit in the range carries a tag at all.
    const untagged: Ga4Report[] = [{ rows: [row(['(not set)', '(not set)', '/'], [4, 0, 0, 1])] }]
    const none = buildVisitors(untagged, AT, LOOKUP, NO_CLARITY, { scope: scope('207873344372', 'T5 AI consulting'), adGroupIds: ['207873344372'] })
    assert.deepEqual([none.covers, none.rows.length], ['account', 1])
    assert.match(none.notes[0], /^Google Analytics cannot tell this ad group's visits from the rest/)

    // Google Ads could not be read, so the selection could not even be looked up.
    const unreadable = buildVisitors(REPORTS, AT, null, NO_CLARITY, 'unreadable')
    assert.deepEqual([unreadable.covers, unreadable.rows.length], ['account', 4])
    assert.equal(unreadable.notes[0], 'Google Ads could not be read to find the selection, so these are all paid visits')
    for (const note of [...pmax.notes, ...none.notes, ...unreadable.notes]) assert.doesNotMatch(note, /[\u2013\u2014]/)
  })
})

describe('credentials and accounts', () => {
  const NAMES = ['GA4_SERVICE_ACCOUNT_JSON', 'GOOGLE_SERVICE_ACCOUNT_EMAIL', 'GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY']
  function withEnv(values: Record<string, string>, run: () => void | Promise<void>) {
    const saved = NAMES.map(name => [name, process.env[name]] as const)
    for (const name of NAMES) delete process.env[name]
    Object.assign(process.env, values)
    const restore = () => {
      for (const [name, value] of saved) {
        if (value === undefined) delete process.env[name]
        else process.env[name] = value
      }
    }
    return Promise.resolve(run()).finally(restore)
  }

  test('the key file JSON wins, the calendar pair is the fallback, and literal \\n in the key becomes a newline', async t => {
    t.mock.method(console, 'error', () => {})
    await withEnv({}, () => assert.equal(ga4ServiceAccount(), null))
    await withEnv({ GOOGLE_SERVICE_ACCOUNT_EMAIL: 'cal@p.iam.gserviceaccount.com', GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'line1\\nline2' }, () =>
      assert.deepEqual(ga4ServiceAccount(), { clientEmail: 'cal@p.iam.gserviceaccount.com', privateKey: 'line1\nline2' }),
    )
    await withEnv({ GOOGLE_SERVICE_ACCOUNT_EMAIL: 'cal@p.iam.gserviceaccount.com' }, () => assert.equal(ga4ServiceAccount(), null))
    await withEnv(
      { GA4_SERVICE_ACCOUNT_JSON: JSON.stringify({ type: 'service_account', client_email: 'ga@p.iam.gserviceaccount.com', private_key: 'KEY' }), GOOGLE_SERVICE_ACCOUNT_EMAIL: 'cal@p.iam.gserviceaccount.com', GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'x' },
      () => assert.deepEqual(ga4ServiceAccount(), { clientEmail: 'ga@p.iam.gserviceaccount.com', privateKey: 'KEY' }),
    )
    await withEnv({ GA4_SERVICE_ACCOUNT_JSON: '{not json', GOOGLE_SERVICE_ACCOUNT_EMAIL: 'cal@p.iam.gserviceaccount.com', GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'x' }, () => assert.equal(ga4ServiceAccount(), null))
  })

  test('unknown account, an account with no analytics, and missing credentials each say so without a request', async t => {
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
      throw new Error('no network in tests')
    })
    await withEnv({}, async () => {
      assert.deepEqual(await getAdsVisitors('nobody', '7d'), { ok: false, error: 'Unknown account' })
      assert.deepEqual(await getAdsVisitors('playday', '7d'), { ok: false, error: 'Google Analytics is not connected for this account, so there is nothing to show about its visitors' })
      assert.deepEqual(await getAdsVisitors('alexgrant', '7d'), { ok: false, error: 'Google Analytics is not connected' })
    })
    assert.equal(fetchMock.mock.callCount(), 0)
  })
})
