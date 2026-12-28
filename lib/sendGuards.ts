export function canRetrySend(send: { status: string; refunded_at?: string | null; stripe_session?: string | null }): boolean {
  return send.status === "failed" && !send.refunded_at && Boolean(send.stripe_session);
}

export function canRefundSend(send: { status: string; refunded_at?: string | null }): boolean {
  return send.status === "failed" && !send.refunded_at;
}

export function sendWasRefunded(send: { refunded_at?: string | null }, paymentRefunded: boolean): boolean {
  return Boolean(send.refunded_at) || paymentRefunded;
}
