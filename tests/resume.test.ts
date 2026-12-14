import { describe, expect, test } from 'vitest';
import { readFile } from 'node:fs/promises';
import { applyVariantLayout, resolveVariantLayout } from '../src/layout.js';
import { resumeProfile, reviewResume } from '../src/resume.js';
import { VariantContentSchema, type Profile, type VariantContent } from '../src/schema.js';

const url = 'https://example.org/profile';
const profile: Profile = { name: { en: 'River' }, email: 'river@example.org', phone: '+1 555 0101',
  location: 'Internal planning note', links: [{ label: 'Profile', url }, { label: 'Private', url: 'https://example.org/other' }] };
const doc: VariantContent = {
  slug: 'test-role', mode: 'industry_resume', lang: 'en', target: { org: 'Example', role: 'Junior engineer' },
  resume: { audience: 'campus', email: true, homepages: [url] },
  sections: ['education', 'research', 'skills'].map(kind => ({
    kind, title: kind, id: kind, items: [{ id: 'item', title: 'Title', bullets: [] }],
  })),
};

describe('job résumé organization', () => {
  test('allows only selected contacts, preserves the shared profile, reports missing fields without echoing them', () => {
    const visible = resumeProfile(profile, doc);
    expect(visible).toEqual({ name: profile.name, email: profile.email, links: [profile.links![0]] });
    expect(profile.links).toHaveLength(2);
    expect(reviewResume(doc, visible)).toEqual({ advisory: true, checks: [] });
    const empty = { ...doc, resume: { audience: 'campus' as const } };
    const minimal = resumeProfile(profile, empty);
    expect(minimal).toEqual({ name: profile.name, links: [] });
    expect(reviewResume(empty, minimal)?.checks).toEqual(['no_contact_selected']);
    const absent = resumeProfile({ name: profile.name }, doc);
    expect(reviewResume(doc, absent)?.checks).toContain('selected_contact_unavailable');
    expect(JSON.stringify(reviewResume(doc, absent))).not.toContain('example.org');
  });

  test('checks the rendered order and visible bullets only, without reordering the original', () => {
    const raw = structuredClone(doc);
    raw.sections[1].items[0].bullets.push({ id: 'b', text: '**TODO** sample' });
    const layout = { ...resolveVariantLayout('industry_resume'), order: { sections: ['research', 'skills'] } };
    const ordered = applyVariantLayout(raw, layout);
    expect(reviewResume(ordered, resumeProfile(profile, ordered))?.checks).toEqual([
      'review_education_placement', 'confirm_body_emphasis', 'review_unlinked_bullets', 'review_placeholders',
    ]);
    const hidden = applyVariantLayout(raw, { ...layout, visibility: { 'research/item/b': false } });
    expect(reviewResume(hidden, resumeProfile(profile, hidden))?.checks).toEqual(['review_education_placement']);
    const social = { ...hidden, resume: { ...hidden.resume, audience: 'professional' as const } };
    expect(reviewResume(social, resumeProfile(profile, social))?.checks).toEqual([]);
    expect(raw.sections[0].id).toBe('education');
    expect(raw.sections[1].items[0].bullets[0].text).toBe('**TODO** sample');
  });

  test('preserves existing profiles and academic documents; restricts new link fields', () => {
    const legacy = { ...doc, resume: undefined };
    expect(resumeProfile(profile, legacy)).toBe(profile);
    expect(reviewResume(legacy, profile)?.checks).toEqual(['review_legacy_header']);
    expect(reviewResume({ ...legacy, mode: 'academic_cv' }, profile)).toBeUndefined();
    expect(VariantContentSchema.safeParse({ ...doc, mode: 'academic_cv' }).success).toBe(false);
    const copy = structuredClone(doc);
    copy.sections[0].items[0].url = 'https://example.org/paper';
    expect(VariantContentSchema.safeParse(copy).success).toBe(true);
    for (const invalid of ['file:///not-web', 'https://user:pass@example.org/', 'http://example.org/']) {
      copy.sections[0].items[0].url = invalid;
      expect(VariantContentSchema.safeParse(copy).success).toBe(false);
      expect(VariantContentSchema.safeParse({ ...doc, resume: { ...doc.resume, homepages: [invalid] } }).success).toBe(false);
    }
  });

  test('validates a visible job citation without changing the academic publication contract', () => {
    const copy = structuredClone(doc);
    const item = copy.sections[1].items[0];
    item.citation = { title: 'Sensor Drift', label: 'Working paper 12', url };
    expect(VariantContentSchema.safeParse(copy).success).toBe(true);
    expect(VariantContentSchema.safeParse({ ...copy, mode: 'academic_cv', resume: undefined }).success).toBe(false);
    for (const invalid of [{ label: '' }, { title: '  ' }, { url: 'file:///local' }]) {
      expect(VariantContentSchema.safeParse({ ...copy, sections: [{ ...copy.sections[1],
        items: [{ ...item, citation: { ...item.citation, ...invalid } }] }] }).success).toBe(false);
    }
  });

  test('installed writing instructions require the job defaults and preserve review boundaries', async () => {
    const skill = await readFile('plugin/SKILL.md', 'utf8');
    for (const phrase of ['resume: { audience: campus }', 'average is not a GPA', 'AI assistance',
      'full paper title', 'before its first bullet', 'preprint from publication', 'actively derive', 'denominator and baseline', 'count the scope', 'Do not widen scope',
      'organization.checks', 'regular body text', 'only for approved profile fields', 'selected_cards_only']) {
      expect(skill).toContain(phrase);
    }
  });
});
