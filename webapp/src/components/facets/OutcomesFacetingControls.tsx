import { ChevronDownIcon } from "@radix-ui/react-icons";
import {
  AccessFacets,
  accessMultiSelectFacetNames,
} from "@/lib/queries/access";
import { outcomesSearchParamsCache, outcomesUrl } from "@/lib/search-params";
import { Accordion } from "../ui/accordion";
import { InputTriggerButton } from "../ui/input-trigger-button";
import FacetingLayout from "./FacetingLayout";
import { MultiSelectDesktop, MultiSelectMobile } from "./MultiSelect";
import { filterLabels } from "./common";

const options = (facets: AccessFacets, name: "parties.unions") =>
  facets.multiSelect[name].map(({ value, label, count }) => ({
    value: value.toString(),
    label: `${label ?? value} (${count})`,
  }));

async function Desktop({
  facetsPromise,
}: {
  facetsPromise: Promise<AccessFacets>;
}) {
  const facets = await facetsPromise;
  return accessMultiSelectFacetNames.map((name) => (
    <MultiSelectDesktop
      key={name}
      label={filterLabels[name] ?? ""}
      name={name}
      form="outcomes-search-form"
      options={options(facets, name)}
    />
  ));
}

function DesktopFallback() {
  return accessMultiSelectFacetNames.map((name) => (
    <InputTriggerButton
      key={name}
      loading={true}
      aria-label={`${filterLabels[name]} filter`}
      icon={<ChevronDownIcon className="size-4 opacity-50" />}
    >
      {filterLabels[name]}
    </InputTriggerButton>
  ));
}

async function Mobile({
  facetsPromise,
}: {
  facetsPromise: Promise<AccessFacets>;
}) {
  const facets = await facetsPromise;
  return (
    <Accordion type="multiple">
      {accessMultiSelectFacetNames.map((name) => (
        <MultiSelectMobile
          key={name}
          label={filterLabels[name] ?? ""}
          name={name}
          options={options(facets, name)}
        />
      ))}
    </Accordion>
  );
}

/** The All tab's filters: unions, counted over both kinds. */
export default function OutcomesFacetingControls({
  facetsPromise,
}: {
  /** The page's facets request, which also gives its tab counts. */
  facetsPromise: Promise<AccessFacets>;
}) {
  return (
    <FacetingLayout
      params={outcomesSearchParamsCache.all()}
      url={outcomesUrl}
      facetsPromise={facetsPromise}
      desktop={<Desktop facetsPromise={facetsPromise} />}
      desktopFallback={<DesktopFallback />}
      mobile={<Mobile facetsPromise={facetsPromise} />}
    />
  );
}
