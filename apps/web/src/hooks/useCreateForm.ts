import { useCallback, useEffect, useState } from "react";

import { ApiRequestError } from "../services/api";

export interface CreateFormState {
  submitting: boolean;
  error: string | null;
  success: string | null;
  submit: (run: () => Promise<void>) => Promise<void>;
}

/** Gerencia o estado de submissão de um formulário de criação. */
export function useCreateForm(): CreateFormState {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Limpa a confirmação de sucesso após alguns segundos.
  useEffect(() => {
    if (success === null) {
      return;
    }
    const timer = setTimeout(() => setSuccess(null), 3000);
    return () => clearTimeout(timer);
  }, [success]);

  const submit = useCallback(async (run: () => Promise<void>) => {
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await run();
      setSuccess("Cadastro criado com sucesso.");
    } catch (err) {
      // Sessão expirada (401): o cliente HTTP já redireciona para /login.
      if (err instanceof ApiRequestError && err.status === 401) {
        return;
      }
      const message =
        err instanceof ApiRequestError || err instanceof Error
          ? err.message
          : "Não foi possível salvar.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }, []);

  return { submitting, error, success, submit };
}
