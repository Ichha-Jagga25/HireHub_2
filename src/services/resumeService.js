import { isSupabaseConfigured, supabase } from './supabaseClient.js';

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const PRIVATE_RESUME_PREFIX = 'storage:resumes/';

export function isPrivateResumeReference(value) {
  return typeof value === 'string' && value.startsWith(PRIVATE_RESUME_PREFIX);
}

export async function validateResumeFile(file) {
  if (!file) return 'Choose a PDF resume to upload.';
  if (file.size > MAX_RESUME_BYTES) return 'Choose a PDF that is 5 MB or smaller.';
  if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf')) {
    return 'Choose a PDF file.';
  }

  const header = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer());
  if (!header.includes('%PDF-')) return 'The selected file does not appear to be a valid PDF.';
  return '';
}

export async function uploadResumeFile(file, expectedOwnerId) {
  const validationError = await validateResumeFile(file);
  if (validationError) throw new Error(validationError);
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('PDF resume uploads require Supabase to be configured.');
  }

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(`Unable to verify your account: ${authError.message}`);
  const ownerId = authData.user?.id;
  if (!ownerId || ownerId !== expectedOwnerId) {
    throw new Error('Sign in as the resume owner to upload this PDF.');
  }

  const objectId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const objectPath = `${ownerId}/${objectId}.pdf`;
  const { error } = await supabase.storage.from('resumes').upload(objectPath, file, {
    cacheControl: '3600',
    contentType: 'application/pdf',
    upsert: false,
  });
  if (error) throw new Error(`Unable to upload resume: ${error.message}`);

  return `${PRIVATE_RESUME_PREFIX}${objectPath}`;
}

export async function getResumeDownloadUrl(reference) {
  if (!isPrivateResumeReference(reference)) return reference || '';
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Private resume access requires Supabase to be configured.');
  }

  const objectPath = reference.slice(PRIVATE_RESUME_PREFIX.length);
  const { data, error } = await supabase.storage.from('resumes').createSignedUrl(objectPath, 60 * 60);
  if (error) throw new Error(`Unable to open resume: ${error.message}`);
  if (!data?.signedUrl) throw new Error('Supabase did not return a resume download link.');
  return data.signedUrl;
}
