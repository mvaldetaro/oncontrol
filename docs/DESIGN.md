---
version: alpha
name: Procfy
description: A finance-focused marketing and product system with bold violet energy and crisp pink accents.
colors:
  primary: "#6366F1"
  primary-60: "#8082F3"
  primary-70: "#7274F2"
  secondary: "#EC4899"
  tertiary: "#22C55E"
  neutral: "#FFFFFF"
  surface: "#F7F7FB"
  surface-2: "#F1F2F8"
  on-surface: "#595977"
  on-surface-strong: "#1F2140"
  background: "#121212"
  border: "#D7D9E8"
  muted: "#8B8FAF"
  error: "#EF4444"
typography:
  headline-display:
    fontFamily: Gotham-Medium
    fontSize: 48px
    fontWeight: 500
    lineHeight: 48px
    letterSpacing: 0px
  headline-lg:
    fontFamily: Gotham-Medium
    fontSize: 42px
    fontWeight: 500
    lineHeight: 42px
    letterSpacing: 0px
  headline-md:
    fontFamily: Gotham-Light
    fontSize: 25px
    fontWeight: 500
    lineHeight: 30px
    letterSpacing: 0px
  headline-sm:
    fontFamily: Gotham-Medium
    fontSize: 23px
    fontWeight: 500
    lineHeight: 28px
    letterSpacing: 0px
  body-lg:
    fontFamily: Segoe-UI
    fontSize: 20px
    fontWeight: 400
    lineHeight: 30px
    letterSpacing: 0px
  body-md:
    fontFamily: Segoe-UI
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-sm:
    fontFamily: Segoe-UI
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: Segoe-WP-Semibold
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: Segoe-UI
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: Segoe-UI
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  micro:
    fontFamily: Segoe-UI
    fontSize: 10px
    fontWeight: 400
    lineHeight: 12px
    letterSpacing: 0px
rounded:
  none: 0px
  sm: 4px
  md: 6px
  lg: 8px
  xl: 12px
  full: 9999px
spacing:
  xs: 6px
  sm: 16px
  md: 24px
  lg: 40px
  xl: 88px
  gutter: 24px
  section: 88px
components:
  button-primary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.neutral}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "8px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.neutral}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: "8px"
    height: "40px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.neutral}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    padding: "8px"
    height: "40px"
  button-link:
    backgroundColor: "transparent"
    textColor: "{colors.primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.none}"
    padding: "0px"
  card:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: "30px"
  input:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface-strong}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "8px"
  chip:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.primary}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: "6px"
---

# Procfy

## Overview
Procfy feels like a confident, modern fintech brand: bright, fast, and highly promotional, but still trustworthy enough for financial management. The hero section is spacious and editorial, while the product screenshots communicate operational density and utility. Overall, the tone is energetic and conversion-focused, aimed at small businesses or individuals who want clarity and control over money without feeling intimidated.

## Colors
- **Primary (#6366F1):** The signature vivid violet used for the brand voice, links, emphasis, and active states. It carries the interface and gives the product a distinct, technology-forward identity.
- **Secondary (#EC4899):** A vivid pink accent used for the strongest calls to action, especially primary buttons. It adds urgency and conversion energy without overpowering the violet.
- **Tertiary (#22C55E):** A success green used for positive financial signals, received amounts, and confirmation states. It helps money-in information read quickly at a glance.
- **Neutral (#FFFFFF):** The base surface for cards, buttons, and product panels. It keeps the UI crisp against the saturated hero background.
- **Surface (#F7F7FB) and Surface-2 (#F1F2F8):** Soft off-white layers for secondary panels, table areas, and quiet structural containers. These shades create separation without heavy borders.
- **On-surface (#595977) and On-surface-strong (#1F2140):** Dark blue-gray text colors for body content and headings inside white panels. They are softer than pure black, matching the polished fintech tone.
- **Border (#D7D9E8):** A cool, light divider color for inputs, tables, and cards. It supports structure in dense dashboards without making the interface feel harsh.
- **Muted (#8B8FAF):** A subdued utility tone for tertiary labels, meta text, and less important interface details.
- **Error (#EF4444):** A clear danger color for negative balances, rejection, or destructive states. It should be used sparingly so it remains highly legible when needed.
- **Background (#121212):** A dark fallback/background token that supports the extracted dark-mode framing, even though the observed landing page is visually dominated by violet and white.

## Typography
Headlines use Gotham for a strong, geometric, product-first feel. `headline-display` and `headline-lg` should be used for hero statements and major section leads, while `headline-md` and `headline-sm` support subheads inside white panels and dashboard summaries. The extracted styling shows large, compact headline sizes with zero letter spacing, which keeps the voice assertive and clean.

Body copy uses Segoe UI at a comfortable reading size, with `body-lg` for marketing paragraphs and `body-md` / `body-sm` for UI text, tables, and supporting copy. Labels should stay pragmatic and readable; `label-lg` can be used for buttons and tab-like controls, while `label-sm` and `micro` work well for timestamps, helper text, and small financial annotations. Uppercase styling is not a key visual pattern here; clarity and compactness are more important than decorative casing.

## Layout
The page uses a wide, fluid marketing layout with a strong hero area and a large product mockup cluster anchored to the right. Content is not tightly centered into a narrow article column; instead, it stretches across the viewport with generous whitespace and clear alignment between text, device mockup, and dashboard screenshot. The spacing rhythm should follow the extracted 6px, 16px, 24px, 40px, and 88px scale, with section gaps leaning toward the larger end for an airy premium feel.

Cards and dashboard regions should use roomy internal padding, around 30px for primary containers, and lighter 16px to 24px spacing for grouped controls. Inputs, pills, and table toolbars should remain compact so dense financial information stays scannable. Use wide gutters and large vertical section padding to preserve the landing page’s promotional, high-contrast presentation.

## Elevation & Depth
Depth is subtle and primarily achieved through layering rather than dramatic shadow. White cards sit on soft surfaces with faint shadows, thin borders, and tonal contrast, giving the dashboard a clean SaaS feel. The hero itself is mostly flat, relying on color blocking and the diagonal boundary between violet and white to create hierarchy.

Shadows should remain light, matching the extracted `sm` treatment, and avoid heavy blur or dramatic elevation. The interface benefits more from crisp edges, bright surfaces, and clear separation between modules than from floating material effects.

## Shapes
The shape language is soft but disciplined: small radii dominate, especially around buttons, cards, inputs, and chips. `rounded.md` at 6px and `rounded.lg` at 8px are the default feel, while pills and filter chips should use `rounded.full` for a friendlier, modern dashboard touch. Overall, the geometry feels rounded enough to be approachable, but still structured and product-like.

## Components
Buttons should feel conversion-oriented and compact. `button-primary` uses the pink accent, white text, and a 40px height for the main CTA. `button-secondary` should be transparent with a white outline and text when placed on the violet hero background. `button-link` is reserved for subtle navigation and inline actions, using the violet primary color with no border or fill. Keep button padding tight and avoid oversized pill buttons unless the action is a prominent CTA.

Cards should be white, lightly bordered or shadowed, and spacious inside. Use `card` for dashboard panels, feature highlights, and data containers; it should carry `rounded.lg`, restrained shadow, and clear text contrast. Card content should be organized with internal grouping and hierarchy, not dense edge-to-edge layouts.

Inputs should be minimal and clean, with soft borders, white backgrounds, and compact height. Use `input` for search fields, filters, and form controls; keep labels small and readable, and favor subtle borders over filled backgrounds. Dropdowns and date filters should align with the dashboard pattern of tidy, compact utility controls.

Chips and pills are important for status and filtering. Use `chip` for tabs, category selectors, and active filters; active states can rely on the primary violet while secondary chips can stay pale and neutral. Tables and lists should stay highly legible, with compact rows, muted separators, and strong alignment for dates, categories, and monetary values. Financial values should use green for positive receipts and red for negative or pending outflows, matching the visual logic of the dashboard.

## Do's and Don'ts
- Do use violet as the main brand anchor and pink for the strongest CTA actions.
- Do keep hero sections spacious and editorial, with large headlines and generous breathing room.
- Do use white cards and soft off-white surfaces to organize dense financial data.
- Do keep borders and shadows subtle; let contrast and spacing do most of the work.
- Don't introduce heavy gradients, glassmorphism, or noisy decorative effects.
- Don't use large corner radii on core controls; keep the UI compact and crisp.
- Don't overuse black text on colored backgrounds; prefer the defined on-surface tones for polish.
- Don't make tables or filters overly tall; this system favors compact, efficient interaction density.