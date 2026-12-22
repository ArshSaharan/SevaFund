/**
 * Who runs SevaFund and how to reach them.
 *
 * Fill in only what is true and can be looked up. The footer, the About page and the "How we check"
 * page show each line that is filled in and leave out the rest, so an empty string is always safe.
 * People do check these: a company name that is not on the MCA register does more harm than none.
 */
export const SITE = {
  /** Registered name, exactly as on the certificate of incorporation or trust deed. */
  legalName: '',
  /** CIN, trust or society registration number. */
  registration: '',
  address: '',
  email: '',
  phone: '',
  /** Name of the grievance officer, if one has been appointed. */
  grievanceOfficer: '',
};

export const HAS_CONTACT = !!(SITE.email || SITE.phone || SITE.address);
