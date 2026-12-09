import { expect, test } from "@playwright/test";

import { openTab, register, submitForm } from "./helpers";

/**
 * E2E — cartão de crédito + fatura (cenário 3 do PLANNING §Etapa 10).
 *
 * Fluxo pela UI: cartão de crédito, instrumento de crédito, compra a crédito
 * (gera fatura) e liquidação da fatura sem duplicar despesa.
 */
test.describe("cartão de crédito + fatura", () => {
  test("compra a crédito gera fatura e o pagamento não duplica despesa", async ({ page }) => {
    await register(page, "Usuário E2E");

    // Conta corrente.
    await openTab(page, "Contas");
    await page.locator('input[name="account-name"]').fill("Conta corrente");
    await submitForm(page);
    await expect(page.getByText("Conta corrente")).toBeVisible();

    // Cartão de crédito.
    await openTab(page, "Cartões");
    await page.locator('input[name="card-name"]').fill("Nubank");
    await page.locator('input[name="card-limit"]').fill("5000");
    await page.locator('input[name="card-closing-day"]').fill("10");
    await page.locator('input[name="card-due-day"]').fill("5");
    await submitForm(page);
    await expect(page.getByText("Nubank")).toBeVisible();

    // Instrumento de crédito vinculado ao cartão.
    await openTab(page, "Instrumentos");
    await page.locator('input[name="instrument-name"]').fill("Nubank crédito");
    await page.locator('select[name="instrument-type"]').selectOption("CREDIT_CARD");
    await page.locator('select[name="instrument-card"]').selectOption({ label: "Nubank" });
    await submitForm(page);
    await expect(page.getByText("Nubank crédito")).toBeVisible();

    // Categoria.
    await openTab(page, "Categorias");
    await page.locator('input[name="category-name"]').fill("Mercado");
    await submitForm(page);
    await expect(page.getByText("Mercado")).toBeVisible();

    // Receita para haver saldo a liquidar a fatura.
    await openTab(page, "Receitas");
    await page.locator('input[name="income-description"]').fill("Salário");
    await page.locator('input[name="income-amount"]').fill("1000");
    await page.locator('select[name="income-account"]').selectOption({ label: "Conta corrente" });
    await page.locator('input[name="income-date"]').fill("2026-08-01");
    await page.locator('input[name="income-competence"]').fill("2026-08");
    await submitForm(page);
    await expect(page.getByText("Salário")).toBeVisible();

    // Compra a crédito (gera a fatura automaticamente).
    await openTab(page, "Despesas");
    await page.locator('input[name="expense-description"]').fill("Compra a crédito");
    await page.locator('input[name="expense-amount"]').fill("300");
    await page.locator('select[name="expense-category"]').selectOption({ label: "Mercado" });
    await page
      .locator('select[name="expense-instrument"]')
      .selectOption({ label: "Nubank crédito" });
    await page.locator('input[name="expense-date"]').fill("2026-08-03");
    await page.locator('input[name="expense-competence"]').fill("2026-08");
    await submitForm(page);
    await expect(page.getByText("Compra a crédito")).toBeVisible();

    // Liquida a fatura.
    await openTab(page, "Faturas");
    await page.locator('select[name="invoice-card"]').selectOption({ label: "Nubank" });
    await expect(page.getByText("Fatura 2026-08")).toBeVisible();
    await page.locator('select[name="settle-invoice"]').selectOption({ index: 1 });
    await page.locator('select[name="settle-account"]').selectOption({ label: "Conta corrente" });
    await page.locator('input[name="settle-date"]').fill("2026-09-05");
    await page.getByRole("button", { name: "Pagar" }).click();
    await expect(page.getByText("Paga")).toBeVisible();

    // Saldo derivado: 1000 - 300 = 700 (a fatura não virou nova despesa).
    await openTab(page, "Contas");
    await expect(page.getByText("R$ 700,00")).toBeVisible();
  });
});
