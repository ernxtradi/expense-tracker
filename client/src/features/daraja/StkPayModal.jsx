import { useEffect, useRef, useState } from 'react';
import { DarajaAPI } from '../../api/client.js';
import { formatKES } from '../../lib/format.js';
import Modal from '../../components/Modal.jsx';

// Initiates an M-Pesa STK push and polls for the async callback result. The
// user gets a PIN prompt on their phone; we poll our own StkPush record (updated
// by Safaricom's callback) until it resolves.
export default function StkPayModal({ amount, accountId, billId, reference, description, onClose, onSuccess }) {
  const [phone, setPhone] = useState('');
  const [state, setState] = useState('form'); // form | waiting | success | failed
  const [message, setMessage] = useState('');
  const pollRef = useRef(null);

  useEffect(() => () => clearInterval(pollRef.current), []);

  async function pay(e) {
    e.preventDefault();
    setMessage('');
    setState('waiting');
    try {
      const { id, customerMessage } = await DarajaAPI.initiate({
        accountId,
        amount: Number(amount),
        phone,
        billId,
        accountReference: reference,
        description,
      });
      setMessage(customerMessage || 'Check your phone and enter your M-PESA PIN.');

      // Poll the push status for ~90s.
      let elapsed = 0;
      pollRef.current = setInterval(async () => {
        elapsed += 3;
        try {
          const { push } = await DarajaAPI.getPush(id);
          if (push.status === 'success') {
            clearInterval(pollRef.current);
            setState('success');
            onSuccess?.();
          } else if (push.status === 'failed') {
            clearInterval(pollRef.current);
            setState('failed');
            setMessage(push.resultDesc || 'Payment was not completed.');
          }
        } catch {
          /* keep polling */
        }
        if (elapsed >= 90) {
          clearInterval(pollRef.current);
          setState('failed');
          setMessage('Timed out waiting for confirmation. Check M-Pesa and refresh.');
        }
      }, 3000);
    } catch (err) {
      setState('failed');
      setMessage(err.message);
    }
  }

  return (
    <Modal title="Pay with M-Pesa" onClose={onClose}>
      <p className="muted">
        Amount: <strong>{formatKES(amount)}</strong>
      </p>

      {state === 'form' && (
        <form onSubmit={pay} className="form">
          <label>
            Phone number (Safaricom)
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="07XX XXX XXX"
              required
            />
          </label>
          <div className="form-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Send STK push
            </button>
          </div>
        </form>
      )}

      {state === 'waiting' && (
        <div className="stk-status">
          <div className="spinner" />
          <p>{message || 'Sending request…'}</p>
        </div>
      )}

      {state === 'success' && (
        <div className="stk-status">
          <p className="ok-big">✓ Payment received</p>
          <button className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      )}

      {state === 'failed' && (
        <div className="stk-status">
          <p className="err-box">{message || 'Payment failed.'}</p>
          <button className="btn-ghost" onClick={() => setState('form')}>
            Try again
          </button>
        </div>
      )}
    </Modal>
  );
}
