# XBuild Landing Design System

Status: foundation for the marketing site, not the authenticated ERP UI.

This direction studies Attio's public marketing language and adapts its restraint, density, and product-led presentation to XBuild. It is not Attio's official design system and should not reproduce Attio's logo, copy, illustrations, or distinctive branded assets.

## Research basis

- Live desktop capture at `1440 × 1000` and mobile capture at `390 × 844` from [attio.com](https://attio.com/) on 2026-07-11.
- The current homepage structure and responsive content were checked against the public page source.
- Typography roles were cross-checked with [Attio's public Typography SDK documentation](https://docs.attio.com/sdk/components/typography).
- Exact rendered values were cross-checked against a [third-party Playwright extraction](https://app.unpkg.com/clone-architect@2.7.0/files/extractions/attio.com/DESIGN.md) dated 2026-05-30. Treat that extraction as supporting evidence, not as an official specification.

## Visual character

The system is quiet, precise, and product-led. White space and typography establish hierarchy; borders define structure; shadows are reserved for product previews and floating surfaces. Marketing copy should be direct and compact.

The page is mostly neutral. Near-black is the primary CTA color on the current homepage. Blue is a scarce accent for focus, links, and product states—not a decorative wash across every section.

## Color roles

| Role | Token | Value | Usage |
| --- | --- | --- | --- |
| Page canvas | `--landing-surface-page` | `#ffffff` | Default page background |
| Subtle surface | `--landing-surface-subtle` | `#fbfbfb` | Alternating sections |
| Muted surface | `--landing-surface-muted` | `#f4f5f6` | Hover states and product chrome |
| Primary text | `--landing-text-primary` | `#1c1d1f` | Headlines, navigation, strong copy |
| Secondary text | `--landing-text-secondary` | `#75777c` | Supporting copy |
| Subtle border | `--landing-border-subtle` | `#e4e7ec` | Dividers and large frames |
| Control border | `--landing-border-control` | `#d1d3d6` | Buttons and inputs |
| Primary action | `--landing-action-primary` | `#1c1d1f` | Main conversion actions |
| Accent | `--landing-action-accent` | `#266df0` | Focus and selected product states |

Do not spread blue across large backgrounds. The restrained neutral field is what makes the few chromatic product moments useful.

## Typography

Use `Inter Display` for large headings and `Inter` for body text. Both names have system fallbacks in the tokens. The repository currently does not bundle these font files, so production should add properly licensed, self-hosted files before visual sign-off.

| Role | Desktop | Mobile | Weight | Line height | Tracking |
| --- | --- | --- | --- | --- | --- |
| Display XL | 64px | 40px | 600 | 1 / 1.1 | -0.02em / -0.01em |
| Display LG | 56px | 40px | 600 | 1.05 | -0.02em |
| Heading | 32px | 32px | 600 | 1.1875 | -0.01em |
| Lead | 18px | 18px | 500 | 1.375 | -0.01em |
| Body | 16px | 16px | 500 | 1.375 | -0.01em |
| Control | 15px | 15px | 500 | 1.45 | -0.01em |
| Small | 14px | 14px | 500 | 1.43 | -0.005em |

Enable `"ss03"` and contextual alternates when the selected Inter files support them. Headings stay tightly tracked; do not add wide tracking to large display copy.

## Layout

- Use a single centered content column with a `1200px` maximum width.
- Desktop page gutter: `24px`. Mobile page gutter: `16px`.
- Desktop navigation height: `67px`. Mobile navigation height: `51px`.
- Hero copy stays centered and narrow; product media may use the full content width.
- The first product preview should enter the bottom of the initial viewport so the interface remains part of the value proposition.
- At `600px`, collapse navigation to a menu and switch the hero display token from `64px` to `40px`.
- At `992px`, multi-column feature layouts may begin.
- At `1199px`, use the complete desktop composition.

## Spacing

The primitive sequence intentionally follows the compact rhythm observed on the reference rather than a generic 4px-only scale:

`2, 6, 10, 13, 16, 24, 32, 48, 64, 80, 96, 128px`

Use semantic spacing by intent:

- Micro icon/text gaps: `6px`.
- Compact controls and clusters: `10px`.
- Card internals: `13–24px`.
- Content groups: `24–32px`.
- Major section rhythm: `64–96px`.

## Shape and depth

- Controls use a `10px` radius.
- Small surfaces use `8–13px` radii.
- Large marketing frames may use `16–24px` radii.
- Pills are reserved for announcement chips, statuses, and circular controls.
- Default page sections are flat. Apply `--landing-shadow-raised` only to modest elevation and `--landing-shadow-floating` to product previews or overlays.

Avoid heavy single-layer shadows. Depth uses several low-opacity layers plus a faint outline.

## Components

### Primary button

Near-black fill, white text, 10px radius, 15px medium label, and at least a 44px touch target. Use once per decision cluster.

### Secondary button

White background with a neutral 1px border. It may gain the muted surface on hover but should not compete with the primary action.

### Text input

White background, neutral 1px control border, 10px radius, 16px text, and a visible blue focus ring. On mobile, the hero may pair a full-width email field with a full-width primary action.

### Product preview

Treat the product UI as the dominant visual asset. Use a faint frame, quiet chrome, and a layered shadow. Avoid generic stock photography and oversized decorative gradients.

## Motion

- Fast feedback: `150ms`.
- Normal state transitions: `250ms`.
- Standard easing: `cubic-bezier(0.4, 0, 0.2, 1)`.
- Emphasized reveals: `cubic-bezier(0.2, 0, 0, 1)`.
- Animate opacity, color, borders, and small transforms. Avoid continuous decorative motion.
- All landing motion must respect `prefers-reduced-motion`.

## XBuild adaptation rules

- Preserve the structural discipline, not Attio's identity.
- Use XBuild language, product screenshots, construction workflows, and original iconography.
- Keep the primary conversion action consistent across navigation and hero.
- Use Uzbek or Russian copy lengths during layout testing; do not validate only with short English placeholders.
- Landing tokens stay scoped beneath `.landing-theme`; ERP tokens and components remain independent.
