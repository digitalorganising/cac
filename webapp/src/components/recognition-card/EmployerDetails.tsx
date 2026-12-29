import { ExternalLinkIcon } from "@radix-ui/react-icons";
import Link from "next/link";
import {
  companiesHouseUrl,
  getCompanyTypeFilterValue,
  getEntityTypeLabel,
} from "@/lib/company";
import type { RecognitionHrefs } from "@/lib/outcome-hrefs";
import { RecognitionCompanySic, RecognitionEmployer } from "@/lib/types";

type Props = {
  employer: RecognitionEmployer;
  /** The current search filtered to this employer. */
  employerHref: string;
  recognitionFilter: RecognitionHrefs["recognitionFilter"];
};

const typeBadgeClass = "rounded-md px-2.5 py-0.5 inline-block bg-slate-200";
const typeBadgeLinkClass = `${typeBadgeClass} hover:bg-slate-300`;

const filterLinkClass =
  "text-primary underline underline-offset-4 hover:font-medium";

const hoverFilterLinkClass =
  "text-primary hover:underline underline-offset-4 hover:font-medium";

const sectionLinkClass =
  "font-medium text-muted-foreground hover:underline underline-offset-4 hover:text-foreground";

const descriptionListClass = "list-none mt-2 space-y-2";

const descriptionItemClass =
  "flex gap-x-1.5 leading-snug before:content-['–'] before:text-slate-400 before:shrink-0";

const groupSicsBySection = (
  sics: RecognitionCompanySic[],
): [string, RecognitionCompanySic[]][] => {
  const groups = new Map<string, RecognitionCompanySic[]>();
  for (const sic of sics) {
    const existing = groups.get(sic.section) ?? [];
    existing.push(sic);
    groups.set(sic.section, existing);
  }
  return [...groups.entries()];
};

const NatureOfBusiness = ({
  sics,
  recognitionFilter,
}: {
  sics: RecognitionCompanySic[];
  recognitionFilter: Props["recognitionFilter"];
}) => {
  if (sics.length === 0) {
    return null;
  }

  const sections = groupSicsBySection(sics);

  return (
    <ul className="list-none space-y-3.5">
      {sections.map(([section, entries]) => (
        <li key={section}>
          <Link
            href={recognitionFilter("parties.employer.sics.section", section)}
            prefetch={false}
            className={sectionLinkClass}
          >
            {section}
          </Link>
          <ul className={descriptionListClass}>
            {entries.map((sic) => (
              <li key={sic.code} className={descriptionItemClass}>
                <Link
                  href={recognitionFilter(
                    "parties.employer.sics.code",
                    sic.code,
                  )}
                  prefetch={false}
                  className={hoverFilterLinkClass}
                  data-sic-code={sic.code}
                >
                  {sic.description}
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
};

const EmployerDetails = ({
  employer,
  employerHref: employerFilterHref,
  recognitionFilter,
}: Props) => {
  if (!employer.type) {
    return (
      <Link
        href={employerFilterHref}
        prefetch={false}
        className={filterLinkClass}
      >
        {employer.name}
      </Link>
    );
  }

  const employerTypeHref = recognitionFilter(
    "parties.employer.type",
    getCompanyTypeFilterValue(employer),
  );

  return (
    <div className="flex flex-col gap-y-3">
      <div>
        <Link
          href={employerFilterHref}
          prefetch={false}
          className={filterLinkClass}
        >
          {employer.name}
        </Link>
        {employer.registeredName ? (
          <div className="text-sm text-muted-foreground mt-1">
            Registered as {employer.registeredName}
          </div>
        ) : null}
      </div>
      <div>
        {employer.type === "identified" && employer.number ? (
          <Link
            href={companiesHouseUrl(employer.number)}
            target="_blank"
            className={`${typeBadgeLinkClass} inline-flex items-center gap-x-1`}
            aria-label={`View ${employer.name} on Companies House`}
          >
            Companies House
            <ExternalLinkIcon className="size-3" />
          </Link>
        ) : (
          <Link
            href={employerTypeHref}
            prefetch={false}
            className={typeBadgeLinkClass}
          >
            {getEntityTypeLabel(employer)}
          </Link>
        )}
      </div>
      {employer.sics.length > 0 ? (
        <div className="xs:rounded-md xs:border xs:border-slate-200">
          <div className="xs:px-3 xs:pt-2.5 xs:pb-1 text-md font-semibold">
            Nature of business
          </div>
          <div className="xs:px-3 xs:pb-3 xs:pt-1 text-sm">
            <NatureOfBusiness
              sics={employer.sics}
              recognitionFilter={recognitionFilter}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default EmployerDetails;
