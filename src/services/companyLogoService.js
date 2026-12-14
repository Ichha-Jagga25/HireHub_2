import { isSupabaseConfigured, supabase } from './supabaseClient.js';

const MAX_COMPANY_LOGO_BYTES = 2 * 1024 * 1024;
const COMPANY_LOGO_MIME_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

export function validateCompanyLogoFile(file) {
  if (!file) return 'Choose an image to upload.';
  if (file.size > MAX_COMPANY_LOGO_BYTES) return 'Choose an image that is 2 MB or smaller.';
  const extension = file.name.split('.').pop()?.toLowerCase();
  const expectedType = COMPANY_LOGO_MIME_TYPES[extension];
  if (!expectedType || (file.type && file.type !== expectedType)) {
    return 'Choose a PNG, JPG, JPEG, or WebP image.';
  }
  return '';
}

export async function uploadCompanyLogo(file, expectedOwnerId) {
  const validationError = validateCompanyLogoFile(file);
  if (validationError) throw new Error(validationError);
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Company logo uploads require Supabase to be configured.');
  }

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(`Unable to verify your account: ${authError.message}`);
  const ownerId = authData.user?.id;
  if (!ownerId || (expectedOwnerId && expectedOwnerId !== ownerId)) {
    throw new Error('Sign in to upload a company logo.');
  }

  const extension = file.name.split('.').pop().toLowerCase();
  const objectId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const objectPath = `${ownerId}/${objectId}.${extension}`;
  const { error } = await supabase.storage.from('company-logos').upload(objectPath, file, {
    cacheControl: '3600',
    contentType: file.type || COMPANY_LOGO_MIME_TYPES[extension],
    upsert: false,
  });
  if (error) throw new Error(`Unable to upload company logo: ${error.message}`);

  return supabase.storage.from('company-logos').getPublicUrl(objectPath).data.publicUrl;
}

export function readCompanyLogoFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('The selected image could not be read. Choose another file.'));
    };
    reader.onerror = () => reject(new Error('The selected image could not be read. Choose another file.'));
    reader.readAsDataURL(file);
  });
}
