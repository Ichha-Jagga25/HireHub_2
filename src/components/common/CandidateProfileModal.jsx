import { useEffect, useState } from 'react';
import { Award, BadgeCheck, BriefcaseBusiness, ExternalLink, FileText, Globe, GraduationCap, Mail, MapPin, Phone, Target, UserRound, X } from 'lucide-react';
import { getResumeDownloadUrl } from '../../services/resumeService.js';
import { formatDate, matchScore } from '../../utils/jobUtils.js';

function safeExternalUrl(url) {
  if (!url) return '';
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

export default function CandidateProfileModal({ candidate, job, application, onClose }) {
  const [resumeUrl, setResumeUrl] = useState('');
  const [resumeError, setResumeError] = useState('');
  const resumeReference = candidate?.profile?.resume || '';

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setResumeUrl('');
    setResumeError('');
    if (!resumeReference) return () => { active = false; };
    getResumeDownloadUrl(resumeReference)
      .then((url) => {
        if (active) setResumeUrl(url);
      })
      .catch((error) => {
        if (active) setResumeError(error.message || 'Unable to open the resume.');
      });
    return () => { active = false; };
  }, [resumeReference]);

  if (!candidate) return null;

  const profile = candidate.profile || {};
  const skills = profile.skills || [];
  const requiredSkills = job?.skills || [];
  const lowerCandidateSkills = skills.map((skill) => skill.toLowerCase().trim());
  const matchedSkills = requiredSkills.filter((skill) => lowerCandidateSkills.includes(skill.toLowerCase().trim()));
  const missingSkills = requiredSkills.filter((skill) => !lowerCandidateSkills.includes(skill.toLowerCase().trim()));
  const score = job ? matchScore(job, profile) : null;

  const links = [
    { label: 'Resume', url: safeExternalUrl(resumeUrl), icon: FileText },
    { label: 'GitHub', url: safeExternalUrl(profile.github), icon: Globe },
    { label: 'LinkedIn', url: safeExternalUrl(profile.linkedin), icon: Globe },
    { label: 'Portfolio', url: safeExternalUrl(profile.portfolio), icon: Globe },
  ].filter((item) => item.url);

  return (
    <div className="prep-modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="candidate-profile-title">
      <div className="prep-modal-card candidate-profile-modal" onClick={(event) => event.stopPropagation()}>
        <div className="prep-modal-header">
          <div className="candidate-modal-head-info">
            <span className="candidate-avatar candidate-avatar-lg">{candidate.name.slice(0, 1).toUpperCase()}</span>
            <div>
              <div className="eyebrow"><UserRound size={13} /> CANDIDATE PROFILE</div>
              <h2 id="candidate-profile-title">{candidate.name}{profile.googleVerified === true && <span className="google-verified-badge"><BadgeCheck size={13} />Google Verified</span>}</h2>
              <p className="prep-modal-subtitle">
                {job ? `Applicant for ${job.title} · ` : ''}
                Applied {application ? formatDate(application.appliedAt) : 'recently'}
              </p>
            </div>
          </div>
          <button className="icon-button modal-close-btn" type="button" onClick={onClose} aria-label="Close candidate profile">
            <X size={18} />
          </button>
        </div>

        <div className="prep-modal-meta">
          <div className="candidate-modal-highlights">
            <a href={`mailto:${candidate.email}`} className="meta-pill candidate-link-pill">
              <Mail size={13} /> {candidate.email}
            </a>
            {profile.phone && (
              <a href={`tel:${profile.phone}`} className="meta-pill candidate-link-pill">
                <Phone size={13} /> {profile.phone}
              </a>
            )}
            {profile.preferredLocation && (
              <span className="meta-pill">
                <MapPin size={13} /> Prefers {profile.preferredLocation}
              </span>
            )}
            {score !== null && (
              <span className="match-score">
                <Target size={13} /> {score}% skill match
              </span>
            )}
            {application?.status && (
              <span className={`status-badge status-${application.status}`}>{application.status}</span>
            )}
          </div>
        </div>

        <div className="prep-modal-body">
          {application?.coverNote && (
            <section className="candidate-modal-section candidate-cover-note">
              <h3>Applicant Cover Note</h3>
              <p>&ldquo;{application.coverNote}&rdquo;</p>
            </section>
          )}

          <section className="candidate-modal-section">
            <h3><GraduationCap size={16} /> Education &amp; Academic Details</h3>
            <div className="candidate-detail-grid">
              <div>
                <span>Institution</span>
                <strong>{profile.college || 'Not provided'}</strong>
              </div>
              <div>
                <span>Degree &amp; Branch</span>
                <strong>{[profile.degree, profile.branch].filter(Boolean).join(' · ') || 'Not provided'}</strong>
              </div>
              <div>
                <span>Graduation Year</span>
                <strong>{profile.graduationYear || 'Not provided'}</strong>
              </div>
              <div>
                <span>Semester / CGPA</span>
                <strong>
                  {profile.semester ? `Sem ${profile.semester}` : '—'}
                  {profile.cgpa ? ` · ${profile.cgpa} CGPA` : ''}
                </strong>
              </div>
            </div>
          </section>

          <section className="candidate-modal-section">
            <h3><Target size={16} /> Skills &amp; Role Fit</h3>
            {job && requiredSkills.length > 0 && (
              <div className="candidate-fit-summary">
                <div>
                  <span className="muted-small">Matched required skills ({matchedSkills.length}/{requiredSkills.length})</span>
                  <div className="skill-row">
                    {matchedSkills.length ? matchedSkills.map((skill) => <span key={skill} className="skill-chip-matched">{skill}</span>) : <span className="muted-small">None matched</span>}
                  </div>
                </div>
                {missingSkills.length > 0 && (
                  <div>
                    <span className="muted-small">Missing required skills</span>
                    <div className="skill-row">
                      {missingSkills.map((skill) => <span key={skill} className="skill-chip-missing">{skill}</span>)}
                    </div>
                  </div>
                )}
              </div>
            )}
            <span className="muted-small">All candidate skills</span>
            <div className="skill-row">
              {skills.length ? skills.map((skill) => <span key={skill}>{skill}</span>) : <span className="muted-small">No skills listed yet</span>}
            </div>
          </section>

          <section className="candidate-modal-section">
            <h3><BriefcaseBusiness size={16} /> Projects &amp; Experience</h3>
            <div className="candidate-experience-list">
              <div>
                <strong>Projects</strong>
                <p>{profile.projects || 'No projects added yet.'}</p>
              </div>
              <div>
                <strong>Internships &amp; Work Experience</strong>
                <p>{profile.internships || 'No internships added yet.'}</p>
              </div>
              <div>
                <strong><Award size={14} /> Certifications</strong>
                <p>{profile.certifications || 'No certifications added yet.'}</p>
              </div>
            </div>
          </section>

          {(links.length > 0 || resumeError) && (
            <section className="candidate-modal-section">
              <h3>Links &amp; Resume</h3>
              {links.length > 0 && <div className="candidate-external-links">
                {links.map(({ label, url, icon: Icon }) => (
                  <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="button button-secondary button-small">
                    <Icon size={14} /> {label} <ExternalLink size={12} />
                  </a>
                ))}
              </div>}
              {resumeError && <p className="form-message error-message" role="alert">{resumeError}</p>}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
