import { useCallback, useRef, useState } from "react";
import { API_ROUTES } from "../../Config/Routes";
import { authorizedFetch, parseJsonBody, getApiErrorMessage } from "../../core/services/authorizedFetch";
import { CONNECTION_ERROR_MESSAGE } from "../../core/constants/http";

const DEFAULT_PAGE_SIZE = 12;
const LOAD_ERROR_MESSAGE = "No se pudieron cargar los datos.";

const extractPage = (payload, pageNumber) => ({
  pageItems: Array.isArray(payload) ? payload : payload?.data || [],
  lastPage: Array.isArray(payload) ? pageNumber : Number(payload?.last_page || pageNumber),
});

/**
 * Paginated GET list shared by History and Comments. Exposes errorMessage so
 * screens can show a failure instead of an empty list that looks like "no data".
 */
export function usePaginatedApiList(endpointPath) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const pageRef = useRef(1);
  const hasMoreRef = useRef(true);
  const loadingRef = useRef(false);

  const fetchPage = useCallback(
    async (pageNumber, append) => {
      if (loadingRef.current || (append && !hasMoreRef.current)) return;

      loadingRef.current = true;
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const response = await authorizedFetch(
          `${API_ROUTES.BASE_URL}${endpointPath}?page=${pageNumber}&per_page=${DEFAULT_PAGE_SIZE}`,
        );
        const payload = await parseJsonBody(response);
        if (!response.ok) {
          // Expected HTTP failures are shown in the list; console.error would pop the dev red overlay.
          console.warn(`HTTP ${response.status} cargando ${endpointPath}`);
          hasMoreRef.current = false;
          setErrorMessage(getApiErrorMessage(payload, LOAD_ERROR_MESSAGE));
          return;
        }
        const { pageItems, lastPage } = extractPage(payload, pageNumber);
        setItems((previousItems) => (append ? [...previousItems, ...pageItems] : pageItems));
        pageRef.current = pageNumber;
        hasMoreRef.current = pageNumber < lastPage;
        setErrorMessage(null);
      } catch (requestError) {
        console.error(`Error cargando ${endpointPath}:`, requestError);
        hasMoreRef.current = false;
        setErrorMessage(requestError.message || CONNECTION_ERROR_MESSAGE);
      } finally {
        loadingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [endpointPath],
  );

  const reload = useCallback(() => {
    pageRef.current = 1;
    hasMoreRef.current = true;
    fetchPage(1, false);
  }, [fetchPage]);

  // After a failure only "Reintentar" (reload) may fetch again; otherwise the
  // empty list keeps firing onEndReached and loops on the failing request.
  const loadMore = useCallback(() => {
    if (errorMessage) return;
    fetchPage(pageRef.current + 1, true);
  }, [fetchPage, errorMessage]);

  return { items, loading, loadingMore, errorMessage, reload, loadMore };
}
