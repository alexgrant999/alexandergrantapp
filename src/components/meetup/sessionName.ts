const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth']

/**
 * Sessions are named by order, not date, because one session falls on two dates depending on
 * where you are. `short` is "First session", `inSentence` is "the first session". Past the
 * twelfth: "Session 13" and "session 13".
 */
export function sessionName(order: number): { short: string; inSentence: string } {
  const word = ORDINALS[order - 1]
  if (!word) return { short: `Session ${order}`, inSentence: `session ${order}` }
  return { short: `${word.charAt(0).toUpperCase()}${word.slice(1)} session`, inSentence: `the ${word} session` }
}
