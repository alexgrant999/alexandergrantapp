/**
 * The plan for a meetup session: what the public page at /meet/<slug>/session shows,
 * and the extra host notes the dashboard running sheet adds. Keyed by the poll's slug.
 * A poll with no entry here has no session page.
 */

export type SessionSegment = {
  /** Minutes after the start. */
  start: number
  minutes: number
  title: string
  /** Shown to everyone. */
  summary: string
  /** Host only, from here down. */
  lead: string
  screen: string
  cue: string
}

export type SessionTopic = { title: string; body: string; questions: string[] }
export type SessionStep = { title: string; body: string }
export type SessionNote = { when: string; task: string }

export type SessionPlan = {
  theme: string
  lead: string
  segments: SessionSegment[]
  hostDemo: string
  topicsIntro: string
  topics: SessionTopic[]
  ready: SessionStep[]
  rules: string[]
  /** Host only, from here down. */
  demoSlots: number
  workingQuestions: string[]
  before: SessionNote[]
  after: SessionNote[]
  ifs: SessionNote[]
}

const CLAUDE_AND_SUCH: SessionPlan = {
  theme: 'Many agents, one thread',
  lead: 'One hour for people who already run AI agents all day. Three short demos on real screens, one working conversation about running many agents without losing track, and a few minutes on what it all costs. No slides and nothing to sell.',
  segments: [
    {
      start: 0,
      minutes: 5,
      title: 'Welcome',
      summary: 'How the hour runs, and a quick check that everyone is happy for it to be recorded.',
      lead: 'Alex',
      screen: 'The session page, at the agenda',
      cue: 'Start on time, even if people are still arriving. Say the hour ends on the hour. Ask about recording before you press record. Put the session page and the notes doc in the chat.',
    },
    {
      start: 5,
      minutes: 7,
      title: 'Who’s in the room',
      summary: 'Forty-five seconds each: your name, where you are, what you have running right now, and the one thing that keeps breaking.',
      lead: 'Everyone, called by name',
      screen: 'The notes doc',
      cue: 'Go first, to set the length. Call people by name instead of asking who wants to go. Write each “keeps breaking” answer in the notes, they feed the working session.',
    },
    {
      start: 12,
      minutes: 21,
      title: 'Show and tell',
      summary: 'Three demos, seven minutes each. Five to show something you’ve built on a real screen, two for questions.',
      lead: 'Three presenters',
      screen: 'Each presenter’s own screen',
      cue: 'The order is set before the day. Each presenter shares their screen before they start talking. Warn in the chat at four minutes, open questions at five, move on at seven.',
    },
    {
      start: 33,
      minutes: 15,
      title: 'Working session: many agents, one thread',
      summary: 'Three questions, five minutes each: how many sessions you can really run, when one model should check another, and where shared context lives.',
      lead: 'Alex asks, the room answers',
      screen: 'The notes doc, with the three questions',
      cue: 'Read each question aloud and name the first person to answer. Pick someone whose roll call answer touched on it. By the second question, bring in anyone who has not spoken. Write down every tool and trick that gets named.',
    },
    {
      start: 48,
      minutes: 6,
      title: 'Plans, limits and costs',
      summary: 'One line each: what you pay for, where you hit the wall, and one trick that makes it go further.',
      lead: 'Everyone, same order as the roll call',
      screen: 'The notes doc',
      cue: 'Keep it fast. No debate here. Anything that needs longer goes to the open room after the hour.',
    },
    {
      start: 54,
      minutes: 5,
      title: 'One thing to try',
      summary: 'Everyone names one thing they’ll try before next time. Those open the next session.',
      lead: 'Everyone',
      screen: 'The notes doc',
      cue: 'Write the name and the thing next to it. This list is the opening of session two, so never cut it.',
    },
    {
      start: 59,
      minutes: 1,
      title: 'Next date and close',
      summary: 'A date for the next one. The room stays open after for anyone who wants to keep going.',
      lead: 'Alex',
      screen: 'Camera only',
      cue: 'Offer two dates about a fortnight out, same time of day. Say the notes and a new poll arrive within a day. Stop the recording. End on the hour and stay on for up to fifteen minutes.',
    },
  ],
  hostDemo: 'I’ll open with Conch, the Mac app I built for running Claude Code and Codex sessions side by side and having one review the other’s work.',
  topicsIntro: 'These came from what people ticked when they signed up. They’re the problems this group is in the middle of, so the hour is built around them. We won’t get through all of it in one session. What’s left over sets up the next one.',
  topics: [
    {
      title: 'Keeping track of many sessions',
      body: 'Running one agent is easy. Running six across four projects is a different job. The work is fast, and your attention becomes the thing everything waits on. One session finished twenty minutes ago and nobody noticed. Another is waiting on a yes or a no. A third has wandered off and is confidently doing the wrong thing.',
      questions: [
        'How many sessions can you run before you start losing track?',
        'What tells you which one needs you right now?',
        'Do you plan the work up front, or steer as it goes?',
      ],
    },
    {
      title: 'Getting agents to work together',
      body: 'One agent plans, a few build, one checks. It sounds tidy, and sometimes it is. Other times three agents edit the same file and a fourth reviews work that has already been replaced. The hard part is the handover: what each one is told, what it owns, and how it reports back.',
      questions: [
        'What’s the smallest team of agents that was worth setting up?',
        'How do you stop them treading on each other’s files?',
        'Who writes the brief, you or another agent?',
      ],
    },
    {
      title: 'Models checking each other’s work',
      body: 'A model reviewing its own work tends to agree with itself. A different model, or the same one started clean with no knowledge of the plan, finds different problems. Some of those are real and some are noise, and telling them apart is its own skill.',
      questions: [
        'Has a second model caught something that mattered?',
        'Which pairing works for you, and which way round?',
        'How do you tell a real finding from a confident wrong one?',
      ],
    },
    {
      title: 'Shared context and memory',
      body: 'Every new session starts out knowing nothing. Whatever it needs has to live somewhere: an instructions file in the project, a memory folder, a tracker, or your own head. The more agents you run, the more that somewhere matters.',
      questions: [
        'Where does context live in your setup?',
        'What do you write down for an agent that you’d never write for a person?',
        'How do you stop memory going stale?',
      ],
    },
    {
      title: 'Across platforms, and wiring it up',
      body: 'Most of us use more than one of Claude, ChatGPT, Gemini, Grok and Cursor. Each is good at something, and none of them share anything by default. Connectors, MCP servers and plain APIs are how the tools reach your real data, and they’re often where a setup breaks.',
      questions: [
        'Which tool gets which kind of job, and why?',
        'Which connector earned its place, and which did you take out?',
        'What still needs copy and paste?',
      ],
    },
    {
      title: 'Always-on agents on your own hardware',
      body: 'A machine in the corner that keeps working while you sleep: scheduled jobs, agents watching an inbox or a repo, long tasks that outlast a closed laptop. Useful, and one more thing to keep alive.',
      questions: [
        'What runs when you’re not there?',
        'How do you find out it stopped?',
        'What would you never leave unattended?',
      ],
    },
    {
      title: 'Subscriptions, rate limits and costs',
      body: 'Heavy use runs into walls: a weekly limit, a second subscription to get through Thursday, an API bill for the overflow. Everyone has a different arrangement, and most of us are guessing whether ours is the right one.',
      questions: [
        'What do you pay for each month?',
        'Where do you hit the limit, and what do you do then?',
        'What’s one trick that makes a plan go further?',
      ],
    },
  ],
  ready: [
    { title: 'Put it in your calendar', body: 'The button on this page adds it at the right time for your clock.' },
    { title: 'Pick one thing to show', body: 'Five minutes on a real screen. Something you built, or a setup you rely on. Rough is fine and slides aren’t needed.' },
    { title: 'Bring the thing that keeps breaking', body: 'One problem you haven’t solved yet. Someone in the room has probably met it.' },
    { title: 'Bring one person', body: 'Someone who runs these tools every day and would add to the conversation.' },
  ],
  rules: [
    'Real screens and real work. No slides.',
    'Say what didn’t work. That’s the useful part.',
    'Nothing to sell. Show what you’ve built and skip the pitch.',
    'Recorded only if everyone agrees at the start.',
    'Notes and links go to everyone afterwards.',
    'It ends on the hour. The room stays open after for anyone who wants more.',
  ],
  demoSlots: 3,
  workingQuestions: [
    'How many sessions can you really run before you lose track, and what tells you which one needs you?',
    'When do you have one model check another, and has it caught anything that mattered?',
    'Where does shared context live in your setup: files, memory, a tracker, or your head?',
  ],
  before: [
    { when: 'Three days before', task: 'Put the meeting link on the poll, so it shows on the session page and in the calendar file. Send everyone the settled time and the session page.' },
    { when: 'Two days before', task: 'Confirm the three demos and their order. Ask each presenter for one line on what they’ll show. Run your own demo from a cold start.' },
    { when: 'The day before', task: 'Send the reminder with the join link. Ask each person to bring one guest. Make the notes doc with the agenda headings and the three working session questions.' },
    { when: 'One hour before', task: 'Close everything you don’t need. Open the notes doc, the session page and this sheet. Check the microphone, camera and screen sharing. Turn notifications off.' },
    { when: 'Ten minutes before', task: 'Open the room. Greet people by name as they arrive. Put the session page and the notes doc in the chat.' },
  ],
  after: [
    { when: 'Same day', task: 'Tidy the notes: each demo with its link, every tool that was named, and everyone’s one thing to try. Send them to the group, with the recording if there is one.' },
    { when: 'Next day', task: 'Make the poll for session two with two times about a fortnight out. Send it to this group and ask them to pass it on.' },
    { when: 'A week later', task: 'Ask how the one thing to try went. Line up the next three demos.' },
  ],
  ifs: [
    { when: 'Only three or four people come', task: 'Drop the timer on demos and let each run to ten minutes. Fold the costs round into the working session.' },
    { when: 'More than eight come', task: 'Roll call drops to thirty seconds each. Keep three demos and put the rest on the list for next time. Run the costs round in the chat.' },
    { when: 'A demo breaks', task: 'Two minutes talking through what it does, then move on. Offer them the first slot next time.' },
    { when: 'One person is doing all the talking', task: 'Thank them, name someone else, and put the next question to that person.' },
    { when: 'You’re behind at the 33 minute mark', task: 'Cut the working session to two questions. Keep one thing to try.' },
    { when: 'The meeting link fails', task: 'Text the group a new link. Their numbers are on the poll’s dashboard page.' },
    { when: 'Someone would rather not be recorded', task: 'Don’t record. Take fuller notes instead.' },
  ],
}

const PLANS: Record<string, SessionPlan> = {
  'claude-and-such-online-meetup-5d94d0': CLAUDE_AND_SUCH,
}

export function sessionPlan(slug: string): SessionPlan | null {
  return PLANS[slug] ?? null
}
