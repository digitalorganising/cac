export const API_PAGE_SIZE = 15;

export type OutcomesEnvelope<T> = {
  totalResults: number;
  nextPage: string | null;
  previousPage: string | null;
  outcomes: T[];
};

/**
 * The response shared by every /api/outcomes route. Page links stay on the route that
 * was called, with all its params: the recognition scraper follows nextPage.
 */
export const outcomesEnvelope = <T>({
  url,
  page,
  total,
  items,
}: {
  url: URL;
  page: number;
  total: number;
  items: T[];
}): OutcomesEnvelope<T> => {
  const lastPage = Math.ceil(total / API_PAGE_SIZE);
  const pageLink = (n: number) => {
    const link = new URL(url);
    link.searchParams.set("page", String(n));
    return link.toString();
  };
  return {
    totalResults: total,
    nextPage: page < lastPage ? pageLink(page + 1) : null,
    previousPage: page > 1 ? pageLink(page - 1) : null,
    outcomes: items,
  };
};
