import { expect, test } from "@playwright/test";

import { openTab, register } from "./helpers";

/**
 * Rotas por tela (DEC-043): cada aba do app autenticado tem URL própria,
 * restaura ao recarregar e mostra não encontrado fora da lista.
 */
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

  test("recarregar e voltar restauram a tela da URL", async ({ page }) => {
    await register(page);

    await openTab(page, "Despesas");
    await expect(page).toHaveURL("/despesas");

    await page.reload();
    await expect(page).toHaveURL("/despesas");
    await expect(page.getByRole("heading", { name: "Financeiro" })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL("/dashboard");
    await expect(page).toHaveTitle("Dashboard · OnControl");
  });

  test("caminho fora da lista mostra não encontrado, sem redirecionar", async ({ page }) => {
    await register(page);

    await page.goto("/receitas/123");
    await expect(page).toHaveTitle("Página não encontrada · OnControl");
    await expect(page.getByText("Página não encontrada")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sair" })).toBeHidden();

    await page.getByRole("link", { name: "Ir para o Dashboard" }).click();
    await expect(page).toHaveURL("/dashboard");
    await expect(page).toHaveTitle("Dashboard · OnControl");
  });

  test("sem sessão, rota do app manda para o login", async ({ page }) => {
    await page.goto("/receitas");
    await page.waitForURL("**/login");
  });
});
