const WORDS: Record<string, string> = {
  ACTIVE: 'Approved', PENDING_VERIFICATION: 'Waiting', FLAGGED: 'Flagged', REJECTED: 'Rejected', PAUSED: 'Paused',
  COMPLETED: 'Completed', DRAFT: 'Draft', UPI: 'UPI', RAZORPAY: 'Razorpay', NETBANKING: 'Netbanking', CARD: 'Card',
};

/** Database codes in words a moderator would use. */
export function plain(code?: string): string {
  return code ? WORDS[code.toUpperCase()] ?? code : '';
}
