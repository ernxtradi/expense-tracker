// Parses the Safaricom STK callback body into a flat shape.
// Shape: { Body: { stkCallback: { MerchantRequestID, CheckoutRequestID,
//   ResultCode, ResultDesc, CallbackMetadata?: { Item: [{Name,Value}] } } } }
// CallbackMetadata is present only on success (ResultCode 0).

// "20260805123456" -> Date
function parseDarajaDate(v) {
  const s = String(v || '');
  if (!/^\d{14}$/.test(s)) return null;
  const [y, mo, d, h, mi, se] = [
    s.slice(0, 4),
    s.slice(4, 6),
    s.slice(6, 8),
    s.slice(8, 10),
    s.slice(10, 12),
    s.slice(12, 14),
  ].map(Number);
  return new Date(y, mo - 1, d, h, mi, se);
}

export function parseStkCallback(body) {
  const cb = body?.Body?.stkCallback;
  if (!cb) return null;
  const meta = {};
  for (const item of cb.CallbackMetadata?.Item || []) {
    meta[item.Name] = item.Value;
  }
  return {
    merchantRequestId: cb.MerchantRequestID,
    checkoutRequestId: cb.CheckoutRequestID,
    resultCode: Number(cb.ResultCode),
    resultDesc: cb.ResultDesc,
    amount: meta.Amount,
    mpesaReceipt: meta.MpesaReceiptNumber,
    phone: meta.PhoneNumber,
    transactionDate: parseDarajaDate(meta.TransactionDate),
  };
}
