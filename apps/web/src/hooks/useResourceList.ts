import { useCallback, useEffect, useState } from "react";

import { ApiRequestError } from "../services/api";

export interface ResourceListState<T> {
  items: T[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Carrega uma lista da API na montagem, expondo estado de carregamento, erro
 * e uma função `reload` para re-buscar após criar/atualizar itens.
 */
export function useResourceList<T>(fetcher: () => Promise<T[]>): ResourceListState<T> {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await fetcher());
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Erro ao carregar os dados.");
    } finally {
      setLoading(false);
    }
  }, [fetcher]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { items, loading, error, reload };
}
