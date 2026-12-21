import { expect, test } from "@playwright/test";

import { openTab, register, submitForm } from "./helpers";

/**
 * E2E — ledger básico (receita + despesa + saldo).
 *
 * Fluxo pela UI: conta, categoria e instrumento Pix, uma receita e uma despesa,
 * verificando o saldo derivado na aba Contas.
 */
test.describe("ledger básico", () => {
  test("receita e despesa atualizam o saldo da conta", async ({ page }) => {
    await register(page, "Usuário E2E");

    // Conta corrente.
    await openTab(page, "Contas");
    await page.locator('input[name="account-name"]').fill("Conta corrente");
    await submitForm(page);
    await expect(page.getByText("Conta corrente").filter({ visible: true }).first()).toBeVisible();

    // Categoria.
    await openTab(page, "Categorias");
    await page.locator('input[name="category-name"]').fill("Mercado");
    await submitForm(page);
    await expect(page.getByText("Mercado").filter({ visible: true }).first()).toBeVisible();

    // Instrumento Pix.
    await openTab(page, "Instrumentos");
    await page.locator('input[name="instrument-name"]').fill("Pix");
    await page.locator('select[name="instrument-type"]').selectOption("PIX");
    await submitForm(page);
    await expect(page.getByText("Pix").filter({ visible: true }).first()).toBeVisible();

    // Receita de R$ 1.000,00.
    await openTab(page, "Receitas");
    await page.locator('input[name="income-description"]').fill("Salário");
    await page.locator('input[name="income-amount"]').fill("1000.00");
    await page.locator('select[name="income-account"]').selectOption({ label: "Conta corrente" });
    await page.locator('input[name="income-date"]').fill("2026-08-01");
    await page.locator('input[name="income-competence"]').fill("2026-08");
    await submitForm(page);
    await expect(page.getByText("Salário").filter({ visible: true }).first()).toBeVisible();

    // Despesa de R$ 300,00 na categoria Mercado, paga com Pix.
    await openTab(page, "Despesas");
    await page.locator('input[name="expense-description"]').fill("Compra no mercado");
    await page.locator('input[name="expense-amount"]').fill("300.00");
    await page.locator('select[name="expense-category"]').selectOption({ label: "Mercado" });
    await page.locator('select[name="expense-instrument"]').selectOption({ label: "Pix" });
    await page.locator('select[name="expense-account"]').selectOption({ label: "Conta corrente" });
    await page.locator('input[name="expense-date"]').fill("2026-08-10");
    await page.locator('input[name="expense-competence"]').fill("2026-08");
    await submitForm(page);
    await expect(
      page.getByText("Compra no mercado").filter({ visible: true }).first(),
    ).toBeVisible();

    // Saldo derivado: 1000 - 300 = 700.
    await openTab(page, "Contas");
    await expect(page.getByText("R$ 700,00").filter({ visible: true }).first()).toBeVisible();
  });
});
