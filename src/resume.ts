import type { Profile, VariantContent } from './schema.js';

// Only a projection of the existing profile is given to Typst and frozen into
// new résumé archives. A missing selection is never permission to use the rest.
export function resumeProfile(profile: Profile, content: VariantContent): Profile {
  const policy = content.resume;
  if (!policy) return profile;
  const links = [...new Set(policy.homepages ?? [])].flatMap(url => {
    const found = profile.links?.find(link => link.url === url);
    return found ? [found] : [];
  });
  return {
    name: profile.name,
    ...(policy.email && profile.email ? { email: profile.email } : {}),
    ...(policy.phone && profile.phone?.trim() ? { phone: profile.phone } : {}),
    links,
  };
}

// Operate on exactly the visible document projection. Return fixed review codes,
// not profile values, material excerpts or a spurious "verified" score.
export function reviewResume(visible: VariantContent, shown: Profile) {
  if (visible.mode !== 'industry_resume') return;
  const policy = visible.resume;
  const checks: string[] = [];
  if (!policy) checks.push('review_legacy_header');
  if (!shown.email && !shown.phone && !shown.links?.length) checks.push('no_contact_selected');
  if (policy && ((policy.email && !shown.email) || (policy.phone && !shown.phone) ||
      new Set(policy.homepages ?? []).size !== shown.links?.length)) checks.push('selected_contact_unavailable');

  const sections = visible.sections.filter(s => s.items.length);
  const kinds = sections.map(s => s.kind.toLowerCase());
  if (policy?.audience === 'campus') {
    const index = kinds.indexOf('education');
    if (index < 0 || index > 1) checks.push('review_education_placement');
    if (kinds.some(k => ['award', 'awards', 'honors', 'scholarships'].includes(k))) {
      checks.push('review_school_awards');
    }
  }
  const skills = /(?:\b(?:skills|languages)\b|技能|语言能力|技术与语言)/i;
  if (!sections.some(s => skills.test(s.kind) || skills.test(s.title) || s.items.some(i => skills.test(i.title)))) {
    checks.push('review_skills_languages');
  }

  const bullets = sections.flatMap(s => s.items.flatMap(i => i.bullets));
  if (bullets.some(b => /\*\*[^*]+\*\*/.test(b.text))) checks.push('confirm_body_emphasis');
  if (bullets.some(b => !b.source_ref?.trim() && !b.fact_refs?.length)) checks.push('review_unlinked_bullets');
  if (bullets.some(b => /\b(?:TODO|TBD)\b|待核实|待补充|未核实/.test(b.text))) checks.push('review_placeholders');
  return { advisory: true as const, checks };
}
