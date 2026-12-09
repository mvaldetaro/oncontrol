import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

/**
 * Helpers compartilhados dos testes E2E.
 */

let emailCounter = 0;

/** Gera um e-mail único por execução para isolar os usuários de teste. */
export function uniqueEmail(prefix = "e2e"): string {
  emailCounter += 1;
  return `${prefix}-${Date.now()}-${emailCounter}@example.com`;
}

/** Registra um usuário novo pela UI e espera a navegação para o dashboard. */
export async function register(page: Page, name = "Usuário E2E"): Promise<string> {
  const email = uniqueEmail();
  await page.goto("/register");
  await page.locator('input[name="name"]').fill(name);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill("senha-segura-123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByText(name)).toBeVisible();
  return email;
}

/** Navega para uma aba do dashboard pelo rótulo. */
export async function openTab(page: Page, label: string): Promise<void> {
  await page.getByRole("button", { name: label }).click();
}

/** Preenche e envia o formulário ativo (o botão "Salvar" do FormCard). */
export async function submitForm(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Salvar" }).click();
}
