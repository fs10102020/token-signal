// Unit tests for detail-dialog note composition (app-detail.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { detailNotes } from '../app-detail.js';
import { data, meta, all } from './support/dataset.mjs';
import { normalize } from '../model.js';

const row = id => {
  const p = all.find(q => q.id === id);
  assert.ok(p, id);
  return p;
};

test('standing unmetered SWE-2 omits promo note while dated unmetered promo includes it', () => {
  const standing = row('devin_pro::swe-2');
  const notes = detailNotes(standing, meta);
  assert.match(notes[0], /Unmetered access; no finite allowance measured\./);
  assert.ok(!notes.some(n => /October 31 end date/.test(n)), 'standing unmetered must not emit expired Oct 31 promo note');

  const promoData = structuredClone(data);
  const raw = promoData.points.find(q => q.id === 'devin_pro::swe-2');
  raw.promo_until = '2026-10-31';
  const promoMeta = structuredClone(meta);
  promoMeta.offerTerms['devin_pro::swe-2'] = { ...promoMeta.offerTerms['devin_pro::swe-2'], notes: [] };
  const promoRow = normalize(promoData, promoMeta).find(q => q.id === 'devin_pro::swe-2');
  const promoNotes = detailNotes(promoRow, promoMeta);
  assert.ok(promoNotes.some(n => /October 31 end date/.test(n)), 'dated unmetered promo still emits promo note');
});

test('detailNotes renders gemini workload, Alibaba, OpenDesign, metered, annual, future, and GLM notes', () => {
  const gemini = row('google_ai_pro_us::gemini-4-argon');
  assert.match(detailNotes(gemini, meta)[0], /Gemini workload: 90% cache reads, 9\.5% fresh input, 0\.5% output\./);

  // Synthetic rows without offer.notes exercise the vendor/offer fallback branches in detailNotes.
  const blankNotes = (id, patch = {}) => {
    const base = structuredClone(row(id));
    base.offer = { ...(base.offer || {}), notes: [] };
    return { ...base, ...patch };
  };

  const alibaba = detailNotes(blankNotes('aliyun_token_lite_cn::qwen4-max'), meta);
  assert.ok(alibaba.some(n => /China allowance comes from a usage report/.test(n)));

  const metered = detailNotes(blankNotes('deepseek_v41_flash_offpeak::deepseek-v4.1-flash'), meta);
  assert.equal(metered.at(-1), 'Metered API rate blended using the listed workload.');

  const annual = detailNotes(row('minimax_m_plan_go_cn_annual::minimax-m3.1-flash-preview'), meta);
  assert.ok(annual.some(n => /Annual prepayment: CNY 490 upfront/.test(n)));

  const glm = detailNotes(blankNotes('glm_coding_lite_cn_new_peak::glm-5.3'), meta);
  assert.ok(glm.some(n => /GLM Peak scenario/.test(n)));
  assert.ok(glm.some(n => /Peak use reduces allowance/.test(n)));

  const contributor = detailNotes(blankNotes('opencode_go::gemini-4-argon-contributor'), meta);
  assert.ok(contributor.some(n => /Contributor pricing requires data sharing/.test(n)));
  assert.ok(contributor.some(n => /shared monthly dollar pool/.test(n)));
});
