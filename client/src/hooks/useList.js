import { useCallback, useEffect, useState } from "react";
import api, { errMsg } from "../services/api";

// Paginated list with filters. setFilter() resets to page 1.
export default function useList(endpoint, initialFilters = {}, limit = 10) {
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [state, setState] = useState({ data: [], total: 0, pages: 1, loading: true, error: "" });

  const key = JSON.stringify(filters);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: "" }));
    const params = { page, limit };
    Object.entries(filters).forEach(([k, v]) => v && (params[k] = v));

    api
      .get(endpoint, { params })
      .then((res) => !cancelled && setState({ ...res.data, loading: false, error: "" }))
      .catch((err) => !cancelled && setState((s) => ({ ...s, loading: false, error: errMsg(err) })));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, key, page, limit, tick]);

  const setFilter = useCallback((name, value) => {
    setFilters((f) => (f[name] === value ? f : { ...f, [name]: value }));
    setPage(1);
  }, []);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  return { ...state, page, limit, setPage, filters, setFilter, reload };
}
