import { expect, test } from "@playwright/test";

import { openTab, register, submitForm } from "./helpers";

/**
 * E2E — benefício (cenário 2 do PLANNING §Etapa 10).
 *
 * Fluxo pela UI: conta de benefício, restrição de categoria (RN-007), cartão de
 * benefício, crédito como receita e compra — validando que a compra em categoria
 * permitida reduz o saldo e a compra em categoria não permitida é bloqueada.
 */
test.describe("benefício", () => {
  test("crédito e compra de benefício com restrição de categoria", async ({ page }) => {
    await register(page, "Usuário E2E");

    // Conta de benefício.
    await openTab(page, "Contas");
    await page.locator('input[name="account-name"]').fill("Vale alimentação");
    await page.locator('select[name="account-type"]').selectOption("BENEFIT");
    await submitForm(page);
    await expect(
      page.getByText("Vale alimentação").filter({ visible: true }).first(),
    ).toBeVisible();

    // Categorias (Mercado permitida; Lazer para o teste de bloqueio).
    await openTab(page, "Categorias");
    await page.locator('input[name="category-name"]').fill("Mercado");
    await submitForm(page);
    await expect(page.getByText("Mercado").filter({ visible: true }).first()).toBeVisible();
    await page.locator('input[name="category-name"]').fill("Lazer");
    await submitForm(page);
    await expect(page.getByText("Lazer").filter({ visible: true }).first()).toBeVisible();

    // Restrição: apenas "Mercado" permitida na conta de benefício.
    await openTab(page, "Contas");
    await page
      .locator('select[name="restriction-account"]')
      .selectOption({ label: "Vale alimentação" });
    await page.locator('select[name="restriction-category"]').selectOption({ label: "Mercado" });
    await page.getByRole("button", { name: "Adicionar" }).click();
    await expect(
      page.getByText("Permitida", { exact: true }).filter({ visible: true }),
    ).toBeVisible();

    // Cartão de benefício vinculado à conta.
    await openTab(page, "Instrumentos");
    await page.locator('input[name="instrument-name"]').fill("Cartão benefício");
    await page.locator('select[name="instrument-type"]').selectOption("BENEFIT_CARD");
    await page
      .locator('select[name="instrument-account"]')
      .selectOption({ label: "Vale alimentação" });
    await submitForm(page);
    await expect(
      page.getByText("Cartão benefício").filter({ visible: true }).first(),
    ).toBeVisible();

    // Fonte de receita de benefício.
    await openTab(page, "Fontes de receita");
    await page.locator('input[name="income-source-name"]').fill("Benefício alimentação");
    await page.locator('select[name="income-source-type"]').selectOption("BENEFIT_FOOD");
    await submitForm(page);
    await expect(
      page.getByText("Benefício alimentação").filter({ visible: true }).first(),
    ).toBeVisible();

    // Crédito do benefício como receita.
    await openTab(page, "Receitas");
    await page.locator('input[name="income-description"]').fill("Crédito benefício");
    await page.locator('input[name="income-amount"]').fill("800.00");
    await page
      .locator('select[name="income-source"]')
      .selectOption({ label: "Benefício alimentação" });
    await page.locator('select[name="income-account"]').selectOption({ label: "Vale alimentação" });
    await page.locator('input[name="income-date"]').fill("2026-08-05");
    await page.locator('input[name="income-competence"]').fill("2026-08");
    await submitForm(page);
    await expect(
      page.getByText("Crédito benefício").filter({ visible: true }).first(),
    ).toBeVisible();

    // Compra em categoria permitida (Mercado).
    await openTab(page, "Despesas");
    await page.locator('input[name="expense-description"]').fill("Compra no mercado");
    await page.locator('input[name="expense-amount"]').fill("120.00");
    await page.locator('select[name="expense-category"]').selectOption({ label: "Mercado" });
    await page
      .locator('select[name="expense-instrument"]')
      .selectOption({ label: "Cartão benefício" });
    await page.locator('input[name="expense-date"]').fill("2026-08-10");
    await page.locator('input[name="expense-competence"]').fill("2026-08");
    await submitForm(page);
    await expect(
      page.getByText("Compra no mercado").filter({ visible: true }).first(),
    ).toBeVisible();

    // Compra em categoria não permitida (Lazer) é bloqueada.
    await page.locator('input[name="expense-description"]').fill("Lazer indevido");
    await page.locator('input[name="expense-amount"]').fill("50.00");
    await page.locator('select[name="expense-category"]').selectOption({ label: "Lazer" });
    await page
      .locator('select[name="expense-instrument"]')
      .selectOption({ label: "Cartão benefício" });
    await page.locator('input[name="expense-date"]').fill("2026-08-15");
    await page.locator('input[name="expense-competence"]').fill("2026-08");
    await submitForm(page);
    await expect(
      page
        .getByText(/Categoria não permitida/)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();

    // Saldo derivado: 800 - 120 = 680.
    await openTab(page, "Contas");
    await expect(page.getByText("R$ 680,00").filter({ visible: true }).first()).toBeVisible();
  });
});
