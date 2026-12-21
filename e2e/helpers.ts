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

/**
 * Espera a hidratação do React antes de interagir: sem isso, um clique pode
 * disparar o submit nativo do formulário (GET) ou um submit com estado ainda
 * não conectado. O React marca os elementos que gerencia com `__reactFiber$`.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const form = document.querySelector("form");
    return form !== null && Object.keys(form).some((key) => key.startsWith("__reactFiber$"));
  });
}

/** Registra um usuário novo pela UI e espera a navegação para o dashboard. */
export async function register(page: Page, name = "Usuário E2E"): Promise<string> {
  const email = uniqueEmail();
  await page.goto("/register");
  await waitForHydration(page);
  await page.locator('input[name="name"]').fill(name);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill("senha-segura-123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByText(name)).toBeVisible();
  return email;
}

/** Navega para uma tela do app pelo rótulo do menu. */
export async function openTab(page: Page, label: string): Promise<void> {
  await page.getByRole("link", { name: label }).click();
}

/** Preenche e envia o formulário ativo (o botão "Salvar" do FormCard). */
export async function submitForm(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Salvar" }).click();
}

/**
 * Espera que o texto apareça visível na página. O filtro de visibilidade ignora
 * `<option>` e outros nós escondidos com o mesmo rótulo (ex.: nome de recurso
 * repetido em um `<select>`); `.first()` cobre a linha da lista quando o mesmo
 * texto aparece também num badge do próprio item. `exact` distingue o rótulo de
 * textos que o contêm como substring (ex.: "Permitida" vs. "permitidas").
 */
export async function expectVisible(
  page: Page,
  text: string | RegExp,
  opts?: { exact?: boolean },
): Promise<void> {
  await expect(page.getByText(text, opts).filter({ visible: true }).first()).toBeVisible();
}
