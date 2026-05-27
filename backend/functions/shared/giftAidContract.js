const GIFT_AID_CANONICAL_FLOW = 'declaration-first';

const buildGiftAidDeclarationText = (charityName) => {
  const resolvedName = (typeof charityName === 'string' && charityName.trim()) || 'This Charity';
  return `${resolvedName}: I want to Gift Aid my donation and any donations I make in the future or have made in the past four years to ${resolvedName}. I am a UK taxpayer and understand that if I pay less Income Tax and/or Capital Gains Tax than the amount of Gift Aid claimed on all my donations in that tax year, it is my responsibility to pay any difference.`;
};
const GIFT_AID_DECLARATION_TEXT_VERSION = 'hmrc-ch3-2026-03';
const GIFT_AID_RETENTION_YEARS = 6;

const GIFT_AID_DECLARATION_STATUS = Object.freeze({
  PENDING: 'pending',
  ACTIVE: 'active',
  INVALID: 'invalid',
  CLAIMED: 'claimed',
  REJECTED: 'rejected',
});

const GIFT_AID_HMRC_CLAIM_STATUS = Object.freeze({
  PENDING: 'pending',
  INCLUDED: 'included',
  SUBMITTED: 'submitted',
  PAID: 'paid',
});

const GIFT_AID_OPERATIONAL_STATUS = Object.freeze({
  CAPTURED: 'captured',
  EXPORTED: 'exported',
});

module.exports = {
  GIFT_AID_CANONICAL_FLOW,
  GIFT_AID_DECLARATION_TEXT_VERSION,
  GIFT_AID_RETENTION_YEARS,
  GIFT_AID_DECLARATION_STATUS,
  GIFT_AID_HMRC_CLAIM_STATUS,
  GIFT_AID_OPERATIONAL_STATUS,
  buildGiftAidDeclarationText,
};
