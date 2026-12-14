import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { demoAccounts, seedApplications, seedJobs } from '../data/seedData.js';
import { hashPassword, readStorage, verifyPassword, writeStorage } from '../services/storageService.js';
import { uploadCompanyLogo } from '../services/companyLogoService.js';
import { isSupabaseConfigured, setSupabaseSessionPersistence, supabase } from '../services/supabaseClient.js';
import { resetUserPreparationState } from '../services/preparationService.js';

const AppContext = createContext(null);
const KEYS = { accounts: 'hirehub-accounts', jobs: 'hirehub-jobs', applications: 'hirehub-applications' };
const seedLogosByCompany = new Map(seedJobs.map((job) => [job.company, job.companyLogo]));

function toPublicUser(account) {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    googleVerified: account.profile?.googleVerified === true,
    onboardingComplete: account.profile?.onboardingComplete !== false,
  };
}

function mapProfileRowToAccount(authUser, profileRow) {
  const metadata = authUser.user_metadata || {};
  return {
    id: authUser.id,
    name: profileRow.name || metadata.name || metadata.full_name || authUser.email || '',
    email: profileRow.email || authUser.email || '',
    role: profileRow.role === 'recruiter' ? 'recruiter' : 'seeker',
    savedJobIds: [],
    profile: {
      phone: profileRow.phone || '',
      college: profileRow.college || '',
      degree: profileRow.degree || '',
      branch: profileRow.branch || '',
      graduationYear: profileRow.graduation_year || '',
      semester: profileRow.semester || '',
      cgpa: profileRow.cgpa || '',
      preferredLocation: profileRow.preferred_location || '',
      skills: profileRow.skills || [],
      projects: profileRow.projects || '',
      internships: profileRow.internships || '',
      certifications: profileRow.certifications || '',
      resume: profileRow.resume_url || '',
      github: profileRow.github_url || '',
      linkedin: profileRow.linkedin_url || '',
      portfolio: profileRow.portfolio_url || '',
      companyName: profileRow.company_name || '',
      companyLogo: profileRow.company_logo || '',
      officePhone: profileRow.office_phone || '',
      contactEmail: profileRow.contact_email || '',
      googleVerified: profileRow.google_verified === true,
      onboardingComplete: profileRow.onboarding_complete === true,
    },
  };
}

function getDemoProfileRow(demoAccount) {
  const profile = demoAccount.profile || {};
  return {
    name: demoAccount.name,
    email: demoAccount.email,
    role: demoAccount.role,
    phone: profile.phone || '',
    college: profile.college || '',
    degree: profile.degree || '',
    branch: profile.branch || '',
    graduation_year: profile.graduationYear || '',
    semester: profile.semester || '',
    cgpa: profile.cgpa || '',
    preferred_location: profile.preferredLocation || '',
    skills: profile.skills || [],
    projects: profile.projects || '',
    internships: profile.internships || '',
    certifications: profile.certifications || '',
    resume_url: profile.resume || '',
    github_url: profile.github || '',
    linkedin_url: profile.linkedin || '',
    portfolio_url: profile.portfolio || '',
    company_name: profile.companyName || '',
    company_logo: profile.companyLogo || '',
    office_phone: profile.officePhone || '',
    contact_email: profile.contactEmail || '',
  };
}

async function loadSupabaseAccount(authUser) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();
  if (error) throw new Error(`Unable to load your profile: ${error.message}`);
  if (!data) throw new Error('Your HireHub profile could not be found. Please contact support.');
  return mapProfileRowToAccount(authUser, data);
}

function createRecordId(prefix) {
  const uuid = window.crypto?.randomUUID?.();
  return `${prefix}-${uuid || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`}`;
}

function normalizeJobRecord(job) {
  const ownerId = job.ownerId || job.recruiterId || null;
  const companyLogo = job.companyLogo || seedLogosByCompany.get(job.company);
  const normalized = {
    ...job,
    ownerId,
    ...(!ownerId ? { ownershipState: job.ownershipState || 'legacy-unassigned' } : {}),
    ...(companyLogo && companyLogo !== job.companyLogo ? { companyLogo } : {}),
  };
  delete normalized.recruiterId;
  if (ownerId) delete normalized.ownershipState;
  return normalized;
}

function mapJobRow(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    company: row.company,
    companyLogo: row.company_logo || '',
    location: row.location,
    mode: row.mode,
    category: row.category,
    type: row.type,
    level: row.level,
    salary: row.salary,
    skills: row.skills || [],
    preferredSkills: row.preferred_skills || [],
    branches: row.branches || [],
    minYear: row.min_year,
    description: row.description,
    responsibilities: row.responsibilities || [],
    eligibility: row.eligibility || [],
    selection: row.selection || [],
    benefits: row.benefits || [],
    deadline: row.deadline || '',
    postedAt: row.posted_at,
    visibility: row.visibility,
    status: row.status,
  };
}

function mapJobToRow(job, ownerId, companyLogo = '') {
  return {
    id: job.id,
    owner_id: ownerId,
    title: job.title,
    company: job.company,
    company_logo: job.companyLogo || companyLogo,
    location: job.location,
    mode: job.mode,
    category: job.category,
    type: job.type,
    level: job.level,
    salary: job.salary,
    skills: job.skills || [],
    preferred_skills: job.preferredSkills || [],
    branches: job.branches || ['Any branch'],
    min_year: Number(job.minYear || new Date().getFullYear()),
    description: job.description,
    responsibilities: job.responsibilities || [],
    eligibility: job.eligibility || [],
    selection: job.selection || [],
    benefits: job.benefits || [],
    deadline: job.deadline || null,
    posted_at: job.postedAt || new Date().toISOString().slice(0, 10),
    visibility: job.visibility || 'public',
    status: job.status || 'published',
  };
}

function mapApplicationRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    jobId: row.job_id,
    status: row.status,
    appliedAt: row.applied_at,
    interviewAt: row.interview_at || '',
    coverNote: row.cover_note || '',
    ...(Object.hasOwn(row, 'recruiter_note') ? { recruiterNote: row.recruiter_note || '' } : {}),
  };
}

function mapProfileRowToCandidate(row) {
  return mapProfileRowToAccount(
    { id: row.id, email: row.email, user_metadata: { name: row.name } },
    row
  );
}

function readSession() {
  try {
    const value = sessionStorage.getItem('hirehub-session') || localStorage.getItem('hirehub-session');
    return value ? JSON.parse(value) : null;
  } catch (error) {
    console.error('Unable to restore the HireHub session.', error);
    return null;
  }
}

export function AppProvider({ children }) {
  const [accounts, setAccounts] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [notificationReads, setNotificationReads] = useState(() => (
    isSupabaseConfigured ? {} : readStorage('hirehub-notification-reads', {})
  ));
  const [remoteCandidateAccounts, setRemoteCandidateAccounts] = useState([]);
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  const accountsRef = useRef(accounts);
  const jobsRef = useRef(jobs);
  const applicationsRef = useRef(applications);
  accountsRef.current = accounts;
  jobsRef.current = jobs;
  applicationsRef.current = applications;

  async function loadSupabaseJobs() {
    const { data, error } = await supabase.from('jobs').select('*').order('posted_at', { ascending: false });
    if (error) throw new Error(`Unable to load jobs: ${error.message}`);
    const mappedJobs = (data || []).map(mapJobRow);
    jobsRef.current = mappedJobs;
    setJobs(mappedJobs);
  }

  async function loadSupabaseUserData(activeUser) {
    if (!activeUser) {
      applicationsRef.current = [];
      setApplications([]);
      setRemoteCandidateAccounts([]);
      return;
    }
    setRemoteCandidateAccounts([]);

    const applicationQuery = activeUser.role === 'recruiter'
      ? supabase.rpc('get_recruiter_applications')
      : supabase.from('applications')
        .select('id,job_id,user_id,status,applied_at,interview_at,cover_note,created_at,updated_at');
    const [applicationResult, savedResult, readResult] = await Promise.all([
      applicationQuery,
      activeUser.role === 'seeker'
        ? supabase.from('saved_jobs').select('job_id').eq('user_id', activeUser.id)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('notification_reads').select('application_id').eq('user_id', activeUser.id),
    ]);
    if (applicationResult.error) throw new Error(`Unable to load applications: ${applicationResult.error.message}`);
    if (savedResult.error) throw new Error(`Unable to load saved jobs: ${savedResult.error.message}`);
    if (readResult.error) throw new Error(`Unable to load notification reads: ${readResult.error.message}`);

    const mappedApplications = (applicationResult.data || []).map(mapApplicationRow);
    applicationsRef.current = mappedApplications;
    setApplications(mappedApplications);
    if (activeUser.role === 'seeker') {
      const savedJobIds = (savedResult.data || []).map((row) => row.job_id);
      const nextAccounts = accountsRef.current.map((item) => item.id === activeUser.id
        ? { ...item, savedJobIds }
        : item);
      accountsRef.current = nextAccounts;
      setAccounts(nextAccounts);
      setRemoteCandidateAccounts([]);
    } else {
      const applicantIds = [...new Set(mappedApplications.map((application) => application.userId))];
      if (!applicantIds.length) {
        setRemoteCandidateAccounts([]);
      } else {
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select('*')
          .in('id', applicantIds);
        if (profilesError) throw new Error(`Unable to load applicant profiles: ${profilesError.message}`);
        setRemoteCandidateAccounts((profiles || []).map(mapProfileRowToCandidate));
      }
    }
    setNotificationReads((current) => ({
      ...current,
      [activeUser.id]: (readResult.data || []).map((row) => row.application_id),
    }));
  }

  async function loadAndNormalizeWorkspace() {
    const previousAccounts = readStorage(KEYS.accounts, null);
    const usedAccountIds = new Set();
    const existingAccounts = (previousAccounts || []).map((account) => {
      const id = account.id && !usedAccountIds.has(account.id) ? account.id : createRecordId('user');
      usedAccountIds.add(id);
      return id === account.id ? account : { ...account, id };
    });
    const missingDemoAccounts = demoAccounts.filter((demoAccount) => !existingAccounts.some((account) => (
      account.id === demoAccount.id || account.email.toLowerCase() === demoAccount.email.toLowerCase()
    )));
    const seededDemoAccounts = await Promise.all(missingDemoAccounts.map(async ({ password, ...account }) => {
      const credentials = await hashPassword(password);
      return { ...account, ...credentials };
    }));
    const storedAccounts = [...existingAccounts, ...seededDemoAccounts];
    const accountsWithDemoData = storedAccounts.map((account) => {
      const demoAccount = demoAccounts.find((item) => item.id === account.id);
      if (!demoAccount) return account;
      return {
        ...account,
        profile: {
          ...demoAccount.profile,
          ...(account.profile || {}),
          phone: account.profile?.phone || demoAccount.profile?.phone || '',
          github: account.profile?.github || demoAccount.profile?.github || '',
          linkedin: account.profile?.linkedin || demoAccount.profile?.linkedin || '',
          portfolio: account.profile?.portfolio || demoAccount.profile?.portfolio || '',
          resume: account.profile?.resume || demoAccount.profile?.resume || '',
          ...(demoAccount.role === 'recruiter'
            ? { companyName: account.profile?.companyName || demoAccount.profile?.companyName, companyLogo: account.profile?.companyLogo || demoAccount.profile?.companyLogo || '' }
            : {}),
        },
      };
    });
    const accountsWithCredentials = await Promise.all(accountsWithDemoData.map(async (account) => {
      const demoAccount = demoAccounts.find((d) => d.id === account.id || d.email.toLowerCase() === account.email.toLowerCase());
      if (demoAccount && (!account.salt || !account.hash)) {
        const creds = await hashPassword(demoAccount.password);
        return { ...account, ...creds };
      }
      return account;
    }));

    if (!previousAccounts || JSON.stringify(accountsWithCredentials) !== JSON.stringify(previousAccounts)) {
      writeStorage(KEYS.accounts, accountsWithCredentials);
    }
    const previousJobs = readStorage(KEYS.jobs, null);
    const storedJobs = previousJobs
      ? [
        ...previousJobs.map((job) => {
          const seeded = seedJobs.find((item) => item.id === job.id);
          const normalized = normalizeJobRecord(job);
          if (!normalized.ownerId && seeded?.ownerId) {
            normalized.ownerId = seeded.ownerId;
            delete normalized.ownershipState;
          }
          if (!normalized.companyLogo && seeded?.companyLogo) {
            normalized.companyLogo = seeded.companyLogo;
          }
          return normalized;
        }),
        ...seedJobs.filter((job) => !previousJobs.some((stored) => stored.id === job.id)).map(normalizeJobRecord),
      ]
      : seedJobs.map(normalizeJobRecord);
    const previousApplications = readStorage(KEYS.applications, null);
    const storedApplications = previousApplications
      ? [
        ...previousApplications.map((application) => {
          const seeded = seedApplications.find((item) => item.id === application.id);
          const normalized = {
            ...application,
            ...(application.userId ? {} : application.applicantId ? { userId: application.applicantId } : {}),
            ...(seeded?.interviewAt && (!application.interviewAt || application.interviewAt === '2026-10-27T10:30:00')
              ? { interviewAt: seeded.interviewAt }
              : {}),
            ...(seeded?.coverNote && !application.coverNote ? { coverNote: seeded.coverNote } : {}),
          };
          delete normalized.applicantId;
          return normalized;
        }),
        ...seedApplications.filter((application) => !previousApplications.some((stored) => stored.id === application.id)),
      ]
      : seedApplications;
    if (!previousJobs || JSON.stringify(storedJobs) !== JSON.stringify(previousJobs)) writeStorage(KEYS.jobs, storedJobs);
    if (!previousApplications || JSON.stringify(storedApplications) !== JSON.stringify(previousApplications)) writeStorage(KEYS.applications, storedApplications);
    return { accountsWithCredentials, storedJobs, storedApplications };
  }

  useEffect(() => {
    let active = true;
    let subscription;
    let sessionRevision = 0;

    async function syncSupabaseSession(session) {
      const currentRevision = ++sessionRevision;
      if (!session?.user) {
        if (active && currentRevision === sessionRevision) {
          setUser(null);
          setReady(true);
        }
        return;
      }

      try {
        const account = await loadSupabaseAccount(session.user);
        if (!active || currentRevision !== sessionRevision) return;
        activateSupabaseAccount(account);
        setReady(true);
        await loadSupabaseJobs();
        if (!active || currentRevision !== sessionRevision) return;
        await loadSupabaseUserData(account);
      } catch (error) {
        console.error('HireHub could not load the signed-in profile.', error);
        if (active && currentRevision === sessionRevision) {
          setNotice(error.message || 'HireHub could not load your profile.');
          setReady(true);
        }
      }
    }

    async function initialize() {
      if (isSupabaseConfigured) {
        sessionStorage.removeItem('hirehub-session');
        localStorage.removeItem('hirehub-session');
        await loadSupabaseJobs();
        if (!active) return;

        const { data: authData } = supabase.auth.onAuthStateChange((_event, session) => {
          Promise.resolve().then(() => syncSupabaseSession(session));
        });
        subscription = authData.subscription;

        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        await syncSupabaseSession(data.session);
        return;
      }

      const { accountsWithCredentials, storedJobs, storedApplications } = await loadAndNormalizeWorkspace();
      if (!active) return;
      accountsRef.current = accountsWithCredentials;
      jobsRef.current = storedJobs;
      applicationsRef.current = storedApplications;
      setAccounts(accountsWithCredentials);
      setJobs(storedJobs);
      setApplications(storedApplications);

      const savedSession = readSession();
      const matchingAccount = savedSession && accountsWithCredentials.find((account) => account.id === savedSession.id);
      setUser(matchingAccount ? toPublicUser(matchingAccount) : null);
      setReady(true);
    }

    initialize().catch((error) => {
      console.error('HireHub could not initialize authentication and local demo data.', error);
      if (active) {
        setNotice(error.message || 'HireHub could not initialize.');
        setReady(true);
      }
    });

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  function saveAccounts(next) {
    accountsRef.current = next;
    if (!isSupabaseConfigured) writeStorage(KEYS.accounts, next);
    setAccounts(next);
  }

  function saveJobs(next) {
    jobsRef.current = next;
    if (!isSupabaseConfigured) writeStorage(KEYS.jobs, next);
    setJobs(next);
  }

  function saveApplications(next) {
    applicationsRef.current = next;
    if (!isSupabaseConfigured) writeStorage(KEYS.applications, next);
    setApplications(next);
  }

  function activateSupabaseAccount(account, demoAccount = null) {
    const existingAccount = accountsRef.current.find((item) => item.email.toLowerCase() === account.email.toLowerCase());
    const activeAccount = {
      ...account,
      savedJobIds: isSupabaseConfigured
        ? []
        : account.savedJobIds.length
          ? account.savedJobIds
          : existingAccount?.savedJobIds || demoAccount?.savedJobIds || [],
    };
    const nextAccounts = accountsRef.current.some((item) => item.id === activeAccount.id)
      ? accountsRef.current.map((item) => item.id === activeAccount.id ? activeAccount : item)
      : [...accountsRef.current, activeAccount];
    accountsRef.current = nextAccounts;
    setAccounts(nextAccounts);

    if (!isSupabaseConfigured && demoAccount) {
      if (jobsRef.current.some((job) => job.ownerId === demoAccount.id)) {
        saveJobs(jobsRef.current.map((job) => job.ownerId === demoAccount.id ? { ...job, ownerId: activeAccount.id } : job));
      }
      if (applicationsRef.current.some((application) => application.userId === demoAccount.id)) {
        saveApplications(applicationsRef.current.map((application) => application.userId === demoAccount.id
          ? { ...application, userId: activeAccount.id }
          : application));
      }
    }

    setUser(toPublicUser(activeAccount));
    setNotice('');
    return activeAccount;
  }

  async function login(email, password, remember = false) {
    const normalizedEmail = email.trim().toLowerCase();
    const demoAccount = demoAccounts.find((item) => item.email.toLowerCase() === normalizedEmail);

    if (isSupabaseConfigured) {
      setSupabaseSessionPersistence(remember);
      const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });

      if (error) {
        console.error('Supabase sign-in failed.', error);
        if (!demoAccount || password !== demoAccount.password || !error.message.toLowerCase().includes('invalid login credentials')) {
          throw new Error(error.message);
        }

        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password: demoAccount.password,
          options: {
            data: {
              name: demoAccount.name,
              role: demoAccount.role,
              company_name: demoAccount.profile.companyName || '',
              company_logo: demoAccount.profile.companyLogo || '',
            },
          },
        });
        if (signUpError) {
          console.error('Supabase demo account sign-up failed.', signUpError);
          throw new Error(signUpError.message);
        }
        if (!signUpData.user || !signUpData.session) {
          throw new Error('Demo account created, but no session was returned. Turn off email confirmation in Supabase and try again.');
        }

        const { error: profileError } = await supabase
          .from('profiles')
          .update(getDemoProfileRow(demoAccount))
          .eq('id', signUpData.user.id);
        if (profileError) throw new Error(`Demo account was created, but its profile could not be populated: ${profileError.message}`);

        const account = await loadSupabaseAccount(signUpData.user);
        return toPublicUser(activateSupabaseAccount(account, demoAccount));
      }

      if (!data.user) throw new Error('Supabase did not return a signed-in user.');
      const account = await loadSupabaseAccount(data.user);
      return toPublicUser(activateSupabaseAccount(account, demoAccount));
    }

    const currentAccounts = accounts.length ? accounts : (readStorage(KEYS.accounts, null) || []);
    let account = currentAccounts.find((item) => item.email.toLowerCase() === normalizedEmail);

    if (!account && demoAccount) {
      const credentials = await hashPassword(demoAccount.password);
      account = { ...demoAccount, ...credentials };
      const updated = [...currentAccounts, account];
      saveAccounts(updated);
    }

    if (!account) {
      throw new Error('The email or password is incorrect.');
    }

    let isValid = false;
    if (account.salt && account.hash) {
      try {
        isValid = await verifyPassword(password, account.salt, account.hash);
      } catch {
        isValid = false;
      }
    }

    if (!isValid && demoAccount && password === demoAccount.password) {
      const credentials = await hashPassword(password);
      const updatedAccount = { ...account, ...credentials };
      const updatedAccounts = currentAccounts.map((a) => a.id === account.id ? updatedAccount : a);
      saveAccounts(updatedAccounts);
      account = updatedAccount;
      isValid = true;
    }

    if (!isValid) {
      throw new Error('The email or password is incorrect.');
    }

    const nextUser = toPublicUser(account);
    sessionStorage.removeItem('hirehub-session');
    localStorage.removeItem('hirehub-session');
    (remember ? localStorage : sessionStorage).setItem('hirehub-session', JSON.stringify(nextUser));
    setUser(nextUser);
    return nextUser;
  }

  async function loginWithGoogle(role) {
    if (!isSupabaseConfigured) throw new Error('Google sign-in requires Supabase to be configured.');
    if (role && !['seeker', 'recruiter'].includes(role)) throw new Error('Choose a valid account type.');
    setSupabaseSessionPersistence(true);
    const redirectUrl = new URL('/onboarding', window.location.origin);
    if (role) redirectUrl.searchParams.set('role', role);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl.toString() },
    });
    if (error) {
      console.error('Google sign-in failed.', error);
      throw new Error(error.message);
    }
  }

  async function completeGoogleOnboarding({ role, companyName = '', companyLogo = '', companyLogoFile = null }) {
    if (!isSupabaseConfigured || !supabase) throw new Error('Google onboarding requires Supabase to be configured.');
    if (!user) throw new Error('Sign in with Google to finish setting up your account.');
    if (!['seeker', 'recruiter'].includes(role)) throw new Error('Choose a valid account type.');
    if (user.googleVerified !== true) throw new Error('Google verification is required to complete this setup.');
    const normalizedCompanyName = role === 'recruiter' ? companyName.trim() : '';
    if (role === 'recruiter' && !normalizedCompanyName) throw new Error('Enter your company name.');

    const { data, error } = await supabase
      .from('profiles')
      .update({
        role,
        onboarding_complete: !(role === 'recruiter' && companyLogoFile),
        company_name: normalizedCompanyName,
        company_logo: role === 'recruiter' && !companyLogoFile ? companyLogo : '',
      })
      .eq('id', user.id)
      .select('*')
      .single();
    if (error) {
      console.error('Google onboarding could not save the profile.', error);
      throw new Error(`Unable to save your account setup: ${error.message}`);
    }

    let completedProfile = data;
    if (role === 'recruiter' && companyLogoFile) {
      const uploadedLogo = await uploadCompanyLogo(companyLogoFile, user.id);
      const { data: logoProfile, error: logoError } = await supabase
        .from('profiles')
        .update({ company_logo: uploadedLogo, onboarding_complete: true })
        .eq('id', user.id)
        .select('*')
        .single();
      if (logoError) throw new Error(`Company profile saved, but the logo URL could not be saved: ${logoError.message}`);
      completedProfile = logoProfile;
    }

    const updatedAccount = mapProfileRowToAccount({
      id: user.id,
      email: user.email,
      user_metadata: { name: user.name },
    }, completedProfile);
    return toPublicUser(activateSupabaseAccount(updatedAccount));
  }

  async function register({ name, email, password, role, companyName = '', companyLogo = '', companyLogoFile = null }) {
    const normalizedEmail = email.trim().toLowerCase();
    if (isSupabaseConfigured) {
      setSupabaseSessionPersistence(false);
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            name: name.trim(),
            role,
            company_name: role === 'recruiter' ? companyName.trim() : '',
            company_logo: role === 'recruiter' && !companyLogoFile ? companyLogo : '',
          },
        },
      });
      if (error) {
        console.error('Supabase sign-up failed.', error);
        throw new Error(error.message);
      }
      if (!data.user || !data.session) {
        throw new Error('Account created, but no session was returned. Turn off email confirmation in Supabase for testing, then sign in again.');
      }
      let profileRow;
      if (role === 'recruiter' && companyLogoFile) {
        const uploadedLogo = await uploadCompanyLogo(companyLogoFile, data.user.id);
        const { data: updatedProfile, error: profileError } = await supabase
          .from('profiles')
          .update({ company_logo: uploadedLogo })
          .eq('id', data.user.id)
          .select('*')
          .single();
        if (profileError) throw new Error(`Account created, but the company logo URL could not be saved: ${profileError.message}`);
        profileRow = updatedProfile;
      } else {
        const account = await loadSupabaseAccount(data.user);
        return toPublicUser(activateSupabaseAccount(account));
      }
      const account = mapProfileRowToAccount(data.user, profileRow);
      return toPublicUser(activateSupabaseAccount(account));
    }

    if (accounts.some((account) => account.email.toLowerCase() === normalizedEmail)) {
      throw new Error('An account with this email already exists.');
    }
    const credentials = await hashPassword(password);
    const account = {
      id: createRecordId('user'),
      name: name.trim(),
      email: normalizedEmail,
      role,
      ...credentials,
      profile: role === 'recruiter'
        ? { companyName: companyName.trim(), companyLogo }
        : { phone: '', college: '', degree: '', branch: '', graduationYear: '', semester: '', cgpa: '', preferredLocation: '', skills: [], projects: '', internships: '', certifications: '', resume: '', github: '', linkedin: '', portfolio: '' },
      savedJobIds: [],
    };
    saveAccounts([...accounts, account]);
    const nextUser = toPublicUser(account);
    sessionStorage.setItem('hirehub-session', JSON.stringify(nextUser));
    setUser(nextUser);
    return nextUser;
  }

  async function logout() {
    if (isSupabaseConfigured) {
      const { error } = await supabase.auth.signOut();
      if (error) throw new Error(error.message);
    }
    sessionStorage.removeItem('hirehub-session');
    localStorage.removeItem('hirehub-session');
    setUser(null);
    setNotice('');
  }

  async function updateProfile(updates) {
    if (!user) throw new Error('Sign in to update your profile.');
    if (isSupabaseConfigured) {
      const profileColumns = {
        name: 'name',
        email: 'email',
        phone: 'phone',
        college: 'college',
        degree: 'degree',
        branch: 'branch',
        graduationYear: 'graduation_year',
        semester: 'semester',
        cgpa: 'cgpa',
        preferredLocation: 'preferred_location',
        skills: 'skills',
        projects: 'projects',
        internships: 'internships',
        certifications: 'certifications',
        resume: 'resume_url',
        github: 'github_url',
        linkedin: 'linkedin_url',
        portfolio: 'portfolio_url',
        companyName: 'company_name',
        companyLogo: 'company_logo',
        officePhone: 'office_phone',
        contactEmail: 'contact_email',
      };
      const profileUpdates = Object.fromEntries(Object.entries(updates)
        .filter(([key]) => profileColumns[key])
        .map(([key, value]) => [profileColumns[key], value]));
      if (updates.email && updates.email.trim().toLowerCase() !== user.email.toLowerCase()) {
        const requestedEmail = updates.email.trim().toLowerCase();
        const { data: authData, error: authError } = await supabase.auth.updateUser({ email: requestedEmail });
        if (authError) throw new Error(`Unable to update your sign-in email: ${authError.message}`);
        const confirmedEmail = authData.user?.email || user.email;
        profileUpdates.email = confirmedEmail;
        if (confirmedEmail !== requestedEmail) {
          setNotice('Confirm the email change using the message sent to your new address. Your current email remains active until confirmation.');
        }
      }
      if (user.role === 'recruiter' && updates.companyName !== undefined) {
        profileUpdates.company_name = updates.companyName.trim();
        if (!profileUpdates.company_name) throw new Error('Enter your company name.');
      }

      const { data, error } = await supabase
        .from('profiles')
        .update(profileUpdates)
        .eq('id', user.id)
        .select('*')
        .single();
      if (error) throw new Error(`Unable to update your profile: ${error.message}`);

      if (user.role === 'recruiter' && (updates.companyName !== undefined || updates.companyLogo !== undefined)) {
        const jobUpdates = {
          ...(updates.companyName !== undefined ? { company: updates.companyName.trim() } : {}),
          ...(updates.companyLogo !== undefined ? { company_logo: updates.companyLogo } : {}),
        };
        const { error: jobError } = await supabase
          .from('jobs')
          .update(jobUpdates)
          .eq('owner_id', user.id);
        if (jobError) throw new Error(`Profile updated, but company job branding could not be updated: ${jobError.message}`);
        const mappedUpdates = {
          ...(updates.companyName !== undefined ? { company: updates.companyName.trim() } : {}),
          ...(updates.companyLogo !== undefined ? { companyLogo: updates.companyLogo } : {}),
        };
        const nextJobs = jobsRef.current.map((job) => job.ownerId === user.id ? { ...job, ...mappedUpdates } : job);
        jobsRef.current = nextJobs;
        setJobs(nextJobs);
      }

      const updatedAccount = mapProfileRowToAccount({
        id: user.id,
        email: data.email,
        user_metadata: { name: data.name },
      }, data);
      const existing = accountsRef.current.find((item) => item.id === user.id);
      const activeAccount = { ...updatedAccount, savedJobIds: existing?.savedJobIds || [] };
      const nextAccounts = accountsRef.current.map((item) => item.id === user.id ? activeAccount : item);
      accountsRef.current = nextAccounts;
      setAccounts(nextAccounts);
      setUser(toPublicUser(activeAccount));
      return;
    }

    if (user.role === 'recruiter') {
      const account = accounts.find((item) => item.id === user.id);
      if (!account) throw new Error('The recruiter account could not be found.');
      const previousCompanyName = account.profile?.companyName || '';
      const companyName = updates.companyName === undefined
        ? previousCompanyName
        : updates.companyName.trim();
      if (!companyName) throw new Error('Enter your company name.');
      const profile = { ...(account.profile || {}), companyName };
      if (Object.hasOwn(updates, 'companyLogo')) profile.companyLogo = updates.companyLogo;
      saveAccounts(accounts.map((item) => item.id === user.id ? { ...item, profile } : item));
      saveJobs(jobs.map((job) => {
        if (job.ownerId !== user.id) return job;
        if (job.company && previousCompanyName && job.company !== previousCompanyName) return job;
        return {
          ...job,
          company: companyName,
          ...(Object.hasOwn(updates, 'companyLogo') ? { companyLogo: updates.companyLogo } : {}),
        };
      }));
      return;
    }
    const nextEmail = (updates.email || user.email).trim().toLowerCase();
    if (accounts.some((account) => account.id !== user.id && account.email.toLowerCase() === nextEmail)) {
      throw new Error('Another account already uses this email address.');
    }
    const nextUser = { ...user, name: (updates.name || user.name).trim(), email: nextEmail };
    const { name, email, ...profileUpdates } = updates;
    saveAccounts(accounts.map((account) => account.id === user.id
      ? { ...account, name: nextUser.name, email: nextUser.email, profile: { ...account.profile, ...profileUpdates } }
      : account));
    setUser(nextUser);
    if (!isSupabaseConfigured) {
      const storage = localStorage.getItem('hirehub-session') ? localStorage : sessionStorage;
      storage.setItem('hirehub-session', JSON.stringify(nextUser));
    }
  }

  async function toggleSavedJob(jobId) {
    if (!user || user.role !== 'seeker') throw new Error('Sign in as a job seeker to save jobs.');
    if (!jobs.some((job) => job.id === jobId && job.status === 'published' && job.visibility === 'public')) {
      throw new Error('This job is not available to save.');
    }
    if (isSupabaseConfigured) {
      const currentAccount = accountsRef.current.find((item) => item.id === user.id);
      const currentIds = currentAccount?.savedJobIds || [];
      const wasSaved = currentIds.includes(jobId);
      const nextIds = wasSaved ? currentIds.filter((id) => id !== jobId) : [...currentIds, jobId];
      const nextAccounts = accountsRef.current.map((item) => item.id === user.id
        ? { ...item, savedJobIds: nextIds }
        : item);
      accountsRef.current = nextAccounts;
      setAccounts(nextAccounts);
      const { error } = wasSaved
        ? await supabase.from('saved_jobs').delete().eq('user_id', user.id).eq('job_id', jobId)
        : await supabase.from('saved_jobs').upsert({ user_id: user.id, job_id: jobId }, { onConflict: 'user_id,job_id' });
      if (error) {
        const rollback = accountsRef.current.map((item) => item.id === user.id
          ? { ...item, savedJobIds: currentIds }
          : item);
        accountsRef.current = rollback;
        setAccounts(rollback);
        throw new Error(`Unable to update saved jobs: ${error.message}`);
      }
      return;
    }
    saveAccounts(accounts.map((account) => {
      if (account.id !== user.id) return account;
      const ids = account.savedJobIds || [];
      return { ...account, savedJobIds: ids.includes(jobId) ? ids.filter((id) => id !== jobId) : [...ids, jobId] };
    }));
  }

  async function applyToJob(job, coverNote = '') {
    if (!user || user.role !== 'seeker') throw new Error('Sign in as a job seeker to apply.');
    const currentJob = jobsRef.current.find((item) => item.id === job.id);
    if (!currentJob || currentJob.status !== 'published' || currentJob.visibility !== 'public') {
      throw new Error('This job is no longer accepting applications.');
    }
    if (applicationsRef.current.some((application) => application.userId === user.id && application.jobId === currentJob.id)) throw new Error('You have already applied to this job.');
    const id = createRecordId('app');
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('applications').insert({
        id,
        user_id: user.id,
        job_id: currentJob.id,
        cover_note: coverNote.trim(),
      }).select('id,job_id,user_id,status,applied_at,interview_at,cover_note').single();
      if (error) {
        if (error.code === '23505') throw new Error('You have already applied to this job.');
        throw new Error(`Unable to submit your application: ${error.message}`);
      }
      saveApplications([...applicationsRef.current, mapApplicationRow(data)]);
      return;
    }
    const next = [
      ...applicationsRef.current,
      {
        id,
        userId: user.id,
        jobId: currentJob.id,
        status: 'applied',
        appliedAt: new Date().toISOString().slice(0, 10),
        interviewAt: '',
        coverNote: coverNote.trim(),
        note: '',
      },
    ];
    saveApplications(next);
  }

  async function withdrawApplication(applicationId) {
    if (!user || user.role !== 'seeker') throw new Error('Sign in as a job seeker to withdraw an application.');
    const target = applicationsRef.current.find((item) => item.id === applicationId && item.userId === user.id);
    if (!target) throw new Error('The application could not be found.');
    if (['offer', 'rejected'].includes(target.status)) {
      throw new Error('Completed applications cannot be withdrawn.');
    }
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('applications')
        .delete()
        .eq('id', applicationId)
        .eq('user_id', user.id)
        .select('id')
        .maybeSingle();
      if (error) throw new Error(`Unable to withdraw your application: ${error.message}`);
      if (!data) throw new Error('Unable to withdraw your application. It may have already been updated.');
    }
    saveApplications(applicationsRef.current.filter((item) => item.id !== applicationId));
  }

  async function resetDemoData() {
    if (isSupabaseConfigured) {
      if (!user) throw new Error('Sign in to reset your Up Skill progress.');
      await resetUserPreparationState(user.id);
      return;
    }
    localStorage.removeItem(KEYS.accounts);
    localStorage.removeItem(KEYS.jobs);
    localStorage.removeItem(KEYS.applications);
    localStorage.removeItem('hirehub-notification-reads');
    Object.keys(localStorage)
      .filter((key) => key.startsWith('hirehub_preparation_'))
      .forEach((key) => localStorage.removeItem(key));
    const { accountsWithCredentials, storedJobs, storedApplications } = await loadAndNormalizeWorkspace();
    setAccounts(accountsWithCredentials);
    setJobs(storedJobs);
    setApplications(storedApplications);
    setNotificationReads({});
    const matchingAccount = user && accountsWithCredentials.find((account) => account.id === user.id);
    if (matchingAccount) {
      setUser(toPublicUser(matchingAccount));
    } else {
      sessionStorage.removeItem('hirehub-session');
      localStorage.removeItem('hirehub-session');
      setUser(null);
    }
  }

  async function createJob(job) {
    if (!user || user.role !== 'recruiter') throw new Error('Only a recruiter can publish jobs.');
    const companyName = accounts.find((account) => account.id === user.id)?.profile?.companyName;
    const newJob = {
      ...job,
      company: companyName || job.company,
      companyLogo: accounts.find((account) => account.id === user.id)?.profile?.companyLogo || '',
      id: createRecordId('job'),
      ownerId: user.id,
      postedAt: new Date().toISOString().slice(0, 10),
      status: 'published',
      visibility: 'public',
    };
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('jobs')
        .insert(mapJobToRow(newJob, user.id, newJob.companyLogo))
        .select('*')
        .single();
      if (error) throw new Error(`Unable to publish this job: ${error.message}`);
      const nextJobs = [mapJobRow(data), ...jobsRef.current];
      jobsRef.current = nextJobs;
      setJobs(nextJobs);
      return;
    }
    saveJobs([newJob, ...jobsRef.current]);
  }

  async function updateJob(jobId, updates) {
    if (!user || user.role !== 'recruiter') throw new Error('Only a recruiter can edit jobs.');
    const job = jobsRef.current.find((item) => item.id === jobId);
    if (!job || job.ownerId !== user.id) throw new Error('You do not have permission to manage this job.');
    const safeUpdates = { ...updates };
    delete safeUpdates.id;
    delete safeUpdates.ownerId;
    delete safeUpdates.recruiterId;
    delete safeUpdates.companyLogo;
    delete safeUpdates.ownershipState;
    if (isSupabaseConfigured) {
      const mergedJob = { ...job, ...safeUpdates };
      const { id: ignoredId, owner_id: ignoredOwnerId, ...rowUpdates } = mapJobToRow(mergedJob, user.id);
      void ignoredId;
      void ignoredOwnerId;
      const { data, error } = await supabase.from('jobs')
        .update(rowUpdates)
        .eq('id', jobId)
        .eq('owner_id', user.id)
        .select('*')
        .single();
      if (error) throw new Error(`Unable to update this job: ${error.message}`);
      const updatedJob = mapJobRow(data);
      const nextJobs = jobsRef.current.map((item) => item.id === jobId ? updatedJob : item);
      jobsRef.current = nextJobs;
      setJobs(nextJobs);
      return;
    }
    saveJobs(jobsRef.current.map((item) => item.id === jobId ? { ...item, ...safeUpdates } : item));
  }

  async function updateApplication(applicationId, status, note, interviewAt) {
    if (!user || user.role !== 'recruiter') throw new Error('Only a recruiter can manage applications.');
    const application = applicationsRef.current.find((item) => item.id === applicationId);
    const job = application && jobsRef.current.find((item) => item.id === application.jobId);
    const applicant = application && (isSupabaseConfigured
      ? remoteCandidateAccounts.find((item) => item.id === application.userId)
      : accounts.find((item) => item.id === application.userId && item.role === 'seeker'));
    if (!application || !job || job.ownerId !== user.id || !applicant) {
      throw new Error('You do not have permission to manage this application.');
    }
    const allowedStatuses = ['applied', 'reviewing', 'interview', 'offer', 'rejected'];
    if (!allowedStatuses.includes(status)) throw new Error('Choose a valid application status.');
    const nextNote = note === undefined ? (application.recruiterNote || application.note || '') : note;
    const nextInterviewAt = interviewAt === undefined ? (application.interviewAt || '') : interviewAt;
    if (isSupabaseConfigured) {
      const interviewValue = nextInterviewAt ? new Date(nextInterviewAt).toISOString() : '';
      const { error } = await supabase.from('applications').update({
        status,
        recruiter_note: nextNote,
        interview_at: interviewValue || null,
      }).eq('id', applicationId)
        .eq('job_id', job.id)
        .select('id')
        .single();
      if (error) throw new Error(`Unable to update this application: ${error.message}`);
      saveApplications(applicationsRef.current.map((item) => item.id === applicationId
        ? { ...item, status, recruiterNote: nextNote, interviewAt: interviewValue }
        : item));
      return;
    }
    saveApplications(applicationsRef.current.map((item) => item.id === applicationId
      ? { ...item, status, note: nextNote, interviewAt: nextInterviewAt }
      : item));
  }

  async function markNotificationsRead() {
    if (!user) return;
    const relevantIds = applicationsRef.current.filter((application) => {
      if (user.role === 'seeker') return application.userId === user.id;
      const job = jobsRef.current.find((item) => item.id === application.jobId);
      return job?.ownerId === user.id;
    }).map((application) => application.id);
    const existingIds = notificationReads[user.id] || [];
    if (relevantIds.every((id) => existingIds.includes(id))) return;
    if (isSupabaseConfigured) {
      const readRows = relevantIds.filter((id) => !existingIds.includes(id))
        .map((applicationId) => ({ user_id: user.id, application_id: applicationId }));
      if (readRows.length) {
        const { error } = await supabase.from('notification_reads')
          .upsert(readRows, { onConflict: 'user_id,application_id', ignoreDuplicates: true });
        if (error) throw new Error(`Unable to mark notifications as read: ${error.message}`);
      }
    }
    const next = { ...notificationReads, [user.id]: [...new Set([...existingIds, ...relevantIds])] };
    if (!isSupabaseConfigured) writeStorage('hirehub-notification-reads', next);
    setNotificationReads(next);
  }

  const resolveJobBranding = (job, owner) => {
    if (!owner?.profile?.companyName) return job;
    if (job.company && job.company !== owner.profile.companyName) return job;
    return {
      ...job,
      company: owner.profile.companyName,
      companyLogo: owner.profile.companyLogo || job.companyLogo || '',
    };
  };

  const account = accounts.find((item) => item.id === user?.id);
  const publicJobs = useMemo(() => jobs.filter((job) => job.status === 'published' && job.visibility === 'public').map((job) => {
    const owner = accounts.find((item) => item.id === job.ownerId && item.role === 'recruiter');
    return resolveJobBranding(job, owner);
  }), [jobs, accounts]);
  const recruiterJobs = useMemo(() => user?.role === 'recruiter'
    ? jobs.filter((job) => job.ownerId === user.id).map((job) => {
      const owner = accounts.find((item) => item.id === user.id);
      return resolveJobBranding(job, owner);
    })
    : [], [jobs, accounts, user]);
  const recruiterJobIds = useMemo(() => new Set(recruiterJobs.map((job) => job.id)), [recruiterJobs]);
  const visibleApplications = useMemo(() => {
    if (user?.role === 'recruiter') {
      return applications.filter((application) => recruiterJobIds.has(application.jobId)
        && (isSupabaseConfigured
          ? remoteCandidateAccounts.some((item) => item.id === application.userId)
          : accounts.some((item) => item.id === application.userId && item.role === 'seeker')));
    }
    if (user?.role === 'seeker') {
      return applications
        .filter((application) => application.userId === user.id && jobs.some((job) => job.id === application.jobId))
        .map(({ note, recruiterNote, ...application }) => application);
    }
    return [];
  }, [applications, jobs, recruiterJobIds, accounts, remoteCandidateAccounts, user]);
  const localCandidateAccounts = useMemo(() => {
    if (user?.role !== 'recruiter') return [];
    const applicantIds = new Set(visibleApplications.map((application) => application.userId));
    return accounts.filter((item) => item.role === 'seeker' && applicantIds.has(item.id));
  }, [accounts, user, visibleApplications]);
  const candidateAccounts = user?.role === 'recruiter'
    ? isSupabaseConfigured ? remoteCandidateAccounts : localCandidateAccounts
    : [];
  const value = useMemo(() => ({
    user, profile: account?.profile || {}, savedJobIds: account?.savedJobIds || [],
    jobs: publicJobs, recruiterJobs, applications: visibleApplications, recruiterApplications: user?.role === 'recruiter' ? visibleApplications : [],
    candidateAccounts, notificationReads: notificationReads[user?.id] || [], markNotificationsRead, ready, notice, setNotice, login, register, logout,
    updateProfile, loginWithGoogle, completeGoogleOnboarding, toggleSavedJob, applyToJob, withdrawApplication, createJob, updateJob, updateApplication, resetDemoData,
  }), [user, account, publicJobs, recruiterJobs, visibleApplications, candidateAccounts, notificationReads, ready, notice]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider.');
  return context;
}
