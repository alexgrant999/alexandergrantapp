export type BookingDraft = {
  values: { name: string; email: string; business: string; need: string; phone: string }
  smsConsent: boolean
  /** When the details step first rendered, so a visitor who comes back with a new time is not read as a bot for pressing Book quickly. */
  startedAt: number
}

// What the visitor has typed on the details step, held in the tab's memory only (never in storage).
// The details form unmounts when they go back to pick another time; this is how their answers are
// still there when it mounts again. Written from effects only, so it stays empty on the server.
let draft: BookingDraft | null = null

export const readBookingDraft = () => draft

export function saveBookingDraft(next: BookingDraft) {
  draft = next
}

export function clearBookingDraft() {
  draft = null
}
