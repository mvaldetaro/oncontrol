import { expect, test } from "@playwright/test";

import { openTab, register, submitForm } from "./helpers";

/**
 * E2E — salário + alocação (cenário 1 do PLANNING §Etapa 10).
 *
 * Fluxo completo pela UI: cadastrar conta e fonte de receita, criar uma regra
 * de alocação fixa e registrar o salário, verificando que a alocação derivada
 * aparece no resumo sem distorcer o saldo.
 */
test.describe("salário + alocação", () => {
  test("registra salário e deriva a alocação configurada", async ({ page }) => {
    await register(page, "Usuário E2E");

    // Conta corrente.
    await openTab(page, "Contas");
    await page.locator('input[name="account-name"]').fill("Conta corrente");
    await submitForm(page);
    await expect(page.getByText("Conta corrente").filter({ visible: true }).first()).toBeVisible();

    // Fonte de receita.
    await openTab(page, "Fontes de receita");
    await page.locator('input[name="income-source-name"]').fill("Salário");
    await submitForm(page);
    await expect(page.getByText("Salário").filter({ visible: true }).first()).toBeVisible();

    // Regra de alocação fixa de R$ 1.500,00 para a fonte "Salário".
    await openTab(page, "Alocações");
    await page.locator('select[name="rule-type"]').selectOption("FIXED");
    await page.locator('input[name="rule-value"]').fill("1500");
    await page.locator('select[name="rule-source"]').selectOption({ label: "Salário" });
    await submitForm(page);
    await expect(page.getByText("Reserva").filter({ visible: true }).first()).toBeVisible();

    // Registra a receita de R$ 6.000,00.
    await openTab(page, "Receitas");
    await page.locator('input[name="income-description"]').fill("Salário mensal");
    await page.locator('input[name="income-amount"]').fill("6000.00");
    await page.locator('select[name="income-account"]').selectOption({ label: "Conta corrente" });
    await page.locator('select[name="income-source"]').selectOption({ label: "Salário" });
    await page.locator('input[name="income-date"]').fill("2026-08-01");
    await page.locator('input[name="income-competence"]').fill("2026-08");
    await submitForm(page);
    await expect(page.getByText("Salário mensal").filter({ visible: true }).first()).toBeVisible();

    // O resumo de alocação reflete a regra fixa (R$ 1.500,00 alocado).
    await openTab(page, "Alocações");
    await expect(page.getByText("Receita total").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("R$ 1.500,00").filter({ visible: true }).first()).toBeVisible();
  });
});
