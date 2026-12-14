import { useRef, useState } from 'react';
import CompanyLogo from './CompanyLogo.jsx';
import { isSupabaseConfigured } from '../../services/supabaseClient.js';
import { readCompanyLogoFile, uploadCompanyLogo, validateCompanyLogoFile } from '../../services/companyLogoService.js';

export default function CompanyLogoField({ companyName, logo, onChange, deferUpload = false, onFileSelected }) {
  const inputRef = useRef(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  async function chooseFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const validationError = validateCompanyLogoFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setUploading(true);
    try {
      if (isSupabaseConfigured && deferUpload) {
        if (!onFileSelected) throw new Error('This form cannot save a deferred logo upload.');
        onChange(await readCompanyLogoFile(file));
        onFileSelected(file);
      } else if (isSupabaseConfigured) {
        onChange(await uploadCompanyLogo(file));
      } else {
        onChange(await readCompanyLogoFile(file));
      }
    } catch (reason) {
      setError(reason.message || 'The selected image could not be read.');
    } finally {
      setUploading(false);
    }
  }

  return <div className="company-logo-field">
    <input
      ref={inputRef}
      className="company-logo-input"
      type="file"
      accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
      onChange={chooseFile}
      aria-label="Upload Company Logo"
      disabled={uploading}
    />
    <div className="company-logo-preview-row">
      <CompanyLogo companyName={companyName} logo={logo} size={52} className="company-logo-preview" />
      <div className="company-logo-actions">
        <button type="button" className="button button-secondary button-small" onClick={() => inputRef.current?.click()} disabled={uploading}>
          {uploading ? 'Uploading…' : logo ? 'Replace Logo' : 'Upload Company Logo'}
        </button>
        {logo && <button type="button" className="button button-quiet button-small" onClick={() => { onChange(''); onFileSelected?.(null); setError(''); }} disabled={uploading}>
          Remove Logo
        </button>}
      </div>
    </div>
    <p className="field-hint">{deferUpload && isSupabaseConfigured
      ? 'Optional — your validated logo will upload after account setup. PNG, JPG, or WebP up to 2 MB.'
      : isSupabaseConfigured
        ? 'Optional — uploaded logos are stored in company-logos. PNG, JPG, or WebP up to 2 MB.'
        : "Optional — if you don't upload a logo, we'll use your company's initial. PNG, JPG, or WebP up to 2 MB."}</p>
    {error && <p className="form-message error-message" role="alert">{error}</p>}
  </div>;
}
