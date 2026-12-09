import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { useState } from "react";

import { AuthLayout } from "../components/AuthLayout";
import { Alert, Button, TextInput } from "../components/ui";
import { ApiRequestError, register } from "../services/api";

export const Route = createFileRoute("/register")({
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    void register({ name, email, password })
      .then(() => navigate({ to: "/dashboard" }))
      .catch((err: unknown) => {
        setError(err instanceof ApiRequestError ? err.message : "Erro ao criar a conta.");
      })
      .finally(() => setSubmitting(false));
  }

  return (
    <AuthLayout
      title="Criar conta"
      subtitle="Comece a organizar suas finanças em minutos."
      footer={
        <p>
          Já tem conta?{" "}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Entrar
          </Link>
        </p>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <TextInput
          label="Nome"
          type="text"
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Seu nome"
          autoComplete="name"
          required
        />
        <TextInput
          label="E-mail"
          type="email"
          name="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="voce@exemplo.com"
          autoComplete="email"
          required
        />
        <TextInput
          label="Senha"
          type="password"
          name="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Mínimo de 8 caracteres"
          autoComplete="new-password"
          required
        />
        {error !== null ? <Alert>{error}</Alert> : null}
        <Button type="submit" loading={submitting} disabled={submitting}>
          {submitting ? "Criando…" : "Criar conta"}
        </Button>
      </form>
    </AuthLayout>
  );
}
