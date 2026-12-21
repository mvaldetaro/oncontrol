import { expect, test } from "@playwright/test";

import { expectVisible, openTab, register, waitForHydration } from "./helpers";

/**
 * Rotas por tela (DEC-043): cada aba do app autenticado tem URL própria,
 * restaura ao recarregar e mostra não encontrado fora da lista.
 */

const ROUTES: Array<{ path: string; label: string }> = [
  { path: "/dashboard", label: "Dashboard" },
  { path: "/alertas", label: "Alertas" },
  { path: "/receitas", label: "Receitas" },
  { path: "/despesas", label: "Despesas" },
  { path: "/transferencias", label: "Transferências" },
  { path: "/alocacoes", label: "Alocações" },
  { path: "/orcamento", label: "Orçamento" },
  { path: "/metas", label: "Metas" },
  { path: "/recorrentes", label: "Recorrentes" },
  { path: "/prestacoes", label: "Prestações" },
  { path: "/contas", label: "Contas" },
  { path: "/fontes", label: "Fontes de receita" },
  { path: "/categorias", label: "Categorias" },
  { path: "/instrumentos", label: "Instrumentos" },
  { path: "/cartoes", label: "Cartões" },
  { path: "/faturas", label: "Faturas" },
];

test.describe("rotas por tela", () => {
  test("cada tela tem sua URL e o título do documento", async ({ page }) => {
    await register(page);

    await openTab(page, "Receitas");
    await expect(page).toHaveURL("/receitas");
    await expect(page).toHaveTitle("Receitas · OnControl");

    await openTab(page, "Faturas");
    await expect(page).toHaveURL("/faturas");
    await expect(page).toHaveTitle("Faturas · OnControl");
  });

  test("todas as rotas respondem com o título {rótulo} · OnControl", async ({ page }) => {
    await register(page);

    for (const route of ROUTES) {
      await page.goto(route.path);
      await expect(page).toHaveTitle(`${route.label} · OnControl`);
    }
  });

  test("recarregar e voltar restauram a tela da URL, sem piscar o Carregando", async ({ page }) => {
    await register(page);

    await openTab(page, "Despesas");
    await expect(page).toHaveURL("/despesas");
    await expect(page.getByText("Carregando…")).toBeHidden();

    await page.reload();
    await expect(page).toHaveURL("/despesas");
    await expect(page.getByRole("heading", { name: "Financeiro" })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL("/dashboard");
    await expect(page).toHaveTitle("Dashboard · OnControl");
    await expect(page.getByRole("heading", { name: "Financeiro" })).toBeVisible();
    await expect(page.getByText("Carregando…")).toBeHidden();
  });

  test("caminho fora da lista mostra não encontrado, sem redirecionar", async ({ page }) => {
    await register(page);

    await page.goto("/receitas/123");
    await expect(page).toHaveURL("/receitas/123");
    await expect(page).toHaveTitle("Página não encontrada · OnControl");
    await expectVisible(page, "Página não encontrada");
    await expect(page.getByRole("button", { name: "Sair" })).toBeHidden();

    await page.getByRole("link", { name: "Ir para o Dashboard" }).click();
    await expect(page).toHaveURL("/dashboard");
    await expect(page).toHaveTitle("Dashboard · OnControl");
  });

  test("não encontrado também funciona sem sessão", async ({ page }) => {
    await page.goto("/foo");
    await expect(page).toHaveURL("/foo");
    await expect(page).toHaveTitle("Página não encontrada · OnControl");
    await expectVisible(page, "Página não encontrada");
    await expect(page.getByRole("link", { name: "Ir para o Dashboard" })).toBeVisible();
  });

  test("sem sessão, rota do app manda para o login", async ({ page }) => {
    await page.goto("/receitas");
    await page.waitForURL("**/login");
  });

  test("raiz e login abrem o dashboard", async ({ page }) => {
    const email = await register(page);

    await page.goto("/");
    await page.waitForURL("**/dashboard");

    await page.context().clearCookies();
    await page.goto("/login");
    await waitForHydration(page);
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill("senha-segura-123");
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL("**/dashboard");
    await expect(page.getByText("Usuário E2E")).toBeVisible();
  });

  test("sessão: cookie com expiração e 401 no meio do uso leva ao login", async ({ page }) => {
    await register(page);

    const cookies = await page.context().cookies();
    const token = cookies.find((cookie) => cookie.name === "token");
    expect(token).toBeDefined();
    // O cookie acompanha o TTL do JWT (maxAge), e não é um cookie de sessão.
    expect(token?.expires ?? 0).toBeGreaterThan(Date.now() / 1000 + 60);

    // Espera a rede acalmar: uma resposta tardia carrega o cookie renovado e o
    // re-emitiria depois da limpeza.
    await page.waitForLoadState("networkidle");
    await page.context().clearCookies();

    // Sessão expirada no meio do uso: a próxima requisição 401 leva ao login.
    await openTab(page, "Contas");
    await page.waitForURL("**/login");
  });

  test("filtros continuam fora da URL", async ({ page }) => {
    await register(page);

    await page.locator('input[name="dashboard-period"]').fill("2026-01");
    await page.locator('select[name="dashboard-view"]').selectOption("cash");
    await expect(page).toHaveURL("/dashboard");
    await expect(page).toHaveTitle("Dashboard · OnControl");
  });
});
