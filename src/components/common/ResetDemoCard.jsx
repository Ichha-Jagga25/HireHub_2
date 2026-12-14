import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { isSupabaseConfigured } from '../../services/supabaseClient.js';

export default function ResetDemoCard() {
  const { user, resetDemoData } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  if (isSupabaseConfigured && user?.role !== 'seeker') return null;

  async function handleReset() {
    setBusy(true);
    setStatus('');
    try {
      await resetDemoData();
      setConfirming(false);
      setStatus(isSupabaseConfigured
        ? 'Your Up Skill progress has been reset.'
        : 'Demo accounts, jobs, and applications have been reset to defaults.');
    } catch (error) {
      setStatus(error.message || 'Could not reset demo data.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-card reset-demo-card">
      <div>
        <h2>{isSupabaseConfigured ? 'Reset Up Skill progress' : 'Reset demo workspace'}</h2>
        <p>{isSupabaseConfigured
          ? 'Clear your Up Skill preparation progress. Other account data and other users’ records are not changed.'
          : 'Restore the original 19 jobs, 6 demo accounts, applications, and Up Skill progress in this browser.'}</p>
        {status && <p className="form-message success-message" role="status">{status}</p>}
      </div>
      <div className="reset-demo-actions">
        {confirming ? (
          <>
            <button type="button" className="button button-secondary button-small" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
            <button type="button" className="button button-primary button-small" disabled={busy} onClick={handleReset}>
              {busy ? 'Resetting…' : 'Confirm reset'}
            </button>
          </>
        ) : (
          <button type="button" className="button button-secondary" onClick={() => setConfirming(true)}>
            <RotateCcw size={15} /> {isSupabaseConfigured ? 'Reset my progress' : 'Reset demo data'}
          </button>
        )}
      </div>
    </section>
  );
}
