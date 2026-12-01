/** My Transactions search box expects "Inv 10004795" (no # prefix). */
export function toMyTransactionsInvoiceSearchId(invoiceNumber: string): string {
  const digits = invoiceNumber.replace(/\D/g, '');
  if (!digits) {
    throw new Error(`Invalid invoice number "${invoiceNumber}"`);
  }
  return `Inv ${digits}`;
}

export function parseInvoiceNumberFromHashText(text: string): string {
  const match = text.trim().match(/#?\s*(\d+)/);
  if (!match) {
    throw new Error(`Could not parse invoice number from: ${text}`);
  }
  return match[1];
}