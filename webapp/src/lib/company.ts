import { CompanySubtype, Employer, RecognitionEmployer } from "@/lib/types";

export const COMPANY_SUBTYPE_LABELS: Record<CompanySubtype, string> = {
  LocalAuthority: "Local authority",
  GovernmentDepartment: "Government department",
  ArmsLengthBody: "Arms-length body",
  University: "University",
  IndependentSchool: "Independent school",
  Charity: "Charity",
  Other: "Other",
  Unknown: "Unknown",
};

export const getSubtypeLabel = (subtype: CompanySubtype): string =>
  COMPANY_SUBTYPE_LABELS[subtype];

export const getEntityTypeLabel = (employer: RecognitionEmployer): string => {
  if (employer.type === "identified") {
    return "Company";
  }
  return employer.subtype ? getSubtypeLabel(employer.subtype) : "Unknown";
};

export const getCompanyTypeFilterValue = (
  employer: RecognitionEmployer,
): string => {
  if (employer.type === "identified") {
    return "identified";
  }
  return employer.subtype ?? "Unknown";
};

export const getCompanyTypeLabel = (value: string): string =>
  value === "identified"
    ? "Company"
    : COMPANY_SUBTYPE_LABELS[value as CompanySubtype];

/** The filter for this employer: its id when identified, otherwise its name. */
export const employerFilter = (
  employer: Employer,
): ["parties.employer" | "parties.employer.name", string] =>
  employer.id
    ? ["parties.employer", employer.id]
    : ["parties.employer.name", employer.name];

export const companiesHouseUrl = (companyNumber: string): string =>
  `https://find-and-update.company-information.service.gov.uk/company/${companyNumber}`;
