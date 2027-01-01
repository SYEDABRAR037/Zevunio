# Zevunio Jade design system

## Design intent

Zevunio's interface uses a jade and teal identity to feel calm, capable, and welcoming. The product name and tagline remain **Zevunio — Discover beyond your campus.** The palette supports restrained brand accents, readable information-dense workflows, and generous neutral surfaces. Event artwork and semantic status colors keep their own meaning.

## Approved palette

| Token | Color | Primary use |
| --- | --- | --- |
| Deep Jade | `#05261F` | Main text, dark surfaces, and high-contrast ink |
| Forest Teal | `#08453A` | Strong links, secondary actions, and dark accents |
| Rich Jade | `#0C6B5B` | Light-theme primary action and focus ring |
| Emerald Teal | `#12987F` | Decorative accent and selected secondary details |
| Fresh Mint | `#3FC0A6` | Dark-theme primary action and restrained highlights |
| Soft Aqua | `#8CDCC9` | Supporting dark-surface accent |
| Pale Mint | `#DDF4ED` | Selected states and light accent surfaces |
| Canvas | `#F5FAF8` | Light page background |
| Surface | `#FFFFFF` | Cards and form controls |

Success, warning, danger, and information retain separate semantic tokens. Brand consistency must not recolor a warning or error as a success state.

## Semantic tokens and implementation

The web token source is `src/app/globals.css`, with matching Tailwind names in `tailwind.config.ts`. `brand-primary` resolves to Rich Jade and `brand-primary-contrast` to Forest Teal. `brand-ink`, `brand-background`, `brand-border`, `brand-focus`, and semantic status tokens are available to route components. Shared buttons, inputs, cards, focus outlines, and selection styles use those semantic roles.

The Flutter token source is `apps/mobile/lib/app/theme.dart`. `buildTheme` produces Material 3 light and dark themes, with `ThemeMode.system` preserved by the existing preference controller. The light primary action uses white on Rich Jade. The dark primary action uses Deep Jade on Fresh Mint. Authentication, verification, discovery, profile, settings, notification, referral, and Campus Ambassador screens consume these shared theme values.

## Typography, spacing, and surfaces

The web uses the existing Inter-first system sans-serif stack. Flutter retains its platform Material typography. Existing route layout and content are preserved. Cards use white surfaces, a quiet border, and restrained shadows. Reusable card radii and a low-elevation brand shadow are defined centrally. Existing component spacing remains responsive rather than introducing a second spacing scale.

## Components and interaction

- Primary actions use Rich Jade on light surfaces and preserve visible disabled and focus states.
- Secondary, quiet, outline, and destructive actions remain visually distinct. Destructive actions retain their semantic rose/red treatment.
- Inputs retain labels and validation behavior, with jade focus borders and a visible outer keyboard focus ring.
- Opportunity cards retain current server-sourced eligibility, deadline, host, and registration information. Missing posters use an original mint/jade radial fallback. Artwork and event data are not inferred or fabricated by the theme.
- Buttons, chips, filters, cards, and progress accents use the new tokens across student, organiser, administrator, and ambassador routes.
- Existing loading, empty, error, legal, moderation, and disabled-feature states remain in place.

## Brand assets

`src/components/brand-mark.tsx` keeps its existing Z geometry and uses a Rich Jade to Forest Teal treatment. Added `src/app/icon.svg` as a scalable Next.js browser icon using the existing Zevunio Z mark. `apps/mobile/assets/zevunio_app_icon.svg` keeps its existing compass geometry and uses Rich Jade with Deep Jade. Existing transactional email HTML templates and the honorary certificate PDF use Deep Jade and Rich Jade while retaining their previous copy, disclaimer, and delivery gates. The certificate change is visual only and does not enable issuance or public validation. `npm run mobile:icons` regenerates the checked-in Android launcher, iOS icon, and launch-image raster assets from that SVG. The icon remains a development design, not trademark clearance or final production brand approval.

## Responsive behavior and accessibility

Existing responsive breakpoints, route structure, navigation, field semantics, authorization, and accessible names remain unchanged. The mobile app retains its four primary tabs. Focus indication is based on Rich Jade. Reduced-motion preferences continue to suppress long transitions and animations. The UI must keep text at or above 4.5:1 contrast and large text/non-text controls at applicable WCAG AA targets. Static palette checks calculate representative combinations in `scripts/test-jade-design-system.mjs`; those checks do not establish full WCAG conformance. Manual keyboard, screen-reader, device-size, and rendered visual acceptance is still required.

Measured text contrast for the primary pairs is 6.42:1 for Rich Jade on white, 10.92:1 for Forest Teal on white, and 15.28:1 for Deep Jade on the light canvas. Deep Jade on Fresh Mint is 7.14:1. Focus and other non-text states still need rendered browser and native review.

## Validation and evidence

The source checkpoint adds `npm run test:jade-design-system` and it passed 7/7 checks on the final source. Web lint passed with zero errors and two existing warnings, strict TypeScript passed, and the webpack build passed with the new static `/icon.svg` route and all 24 static pages generated. Flutter analyze passed with no issues and changed files passed Dart formatting. The Flutter widget/unit suite did not execute because the sandbox denied its local ephemeral socket before test files loaded. The Developer checkout’s shared `.next` and `next-env.d.ts` were write-restricted, so final type generation and the webpack build ran from an isolated writable snapshot of the exact committed source. Missing locked QR package files were supplied from local-cache archives only after checking their lockfile SHA-512 values. The build printed a Tailwind broad-content warning while that temporary resolver overlay was placed under `src`. The overlay remained outside the repository and package manifests were unchanged. Full details are in `docs/ZEVUNIO_MASTER_LAUNCH_CHECKLIST.md`. `npm audit` was not rerun because no dependencies or lockfiles changed.

## Rendered review evidence

The local review captured the built public website on loopback at `127.0.0.1:3401` from the validated Jade build snapshot. That preview used an intentionally unreachable Supabase endpoint and did not connect to the regular or disposable database. Twelve real browser screenshots cover the landing page at 1440, 768, and 390 CSS pixels, login at desktop and mobile widths, student and organiser signup, password recovery, support, account-deletion information, privacy, and terms. All captured routes returned HTTP 200. The recorded runs had no browser/page errors or HTTP 5xx responses and no horizontal overflow at the sampled widths. The theme token resolved to `#0c6b5b`, and the body used the Inter-first system stack. The home page's sample opportunity cards remain visibly labeled as illustrative.

The screenshots and a run manifest are local review artifacts under the ignored `test-results/jade-visual-review/` directory. The browser files are `landing-1440x1000.png`, `landing-768x1024.png`, `landing-390x844.png`, `login-1440x1000.png`, `login-390x844.png`, `student-signup-390x844.png`, `organiser-signup-390x844.png`, `password-recovery-390x844.png`, `support-1440x1000.png`, `account-deletion-390x844.png`, `privacy-390x844.png`, and `terms-390x844.png`. Flutter captures are `flutter-welcome-light-390x844.png` and `flutter-welcome-dark-390x844.png`. `manifest.json` records route status and browser diagnostics. None of these artifacts are committed. The browser preview did not sign in or render authenticated dashboards because no isolated QA application was available and the preview backend was deliberately unreachable. No authenticated mock screen was created or presented as a live route.

Flutter unit and widget tests were rerun with the installed SDK using `--no-pub`. **55/55 tests passed**, including new mobile-width 200% text-scale and dark-theme tagline checks. Flutter analyze reported no issues. Two local 390×844 welcome-screen widget captures were generated using the test renderer and the SDK's local Roboto and Material icon fonts. These demonstrate the selected light/dark surfaces and layout, but are not native-device screenshots. The test renderer still paints the `FilledButton` label as placeholder blocks even though the button text and accessibility assertions pass. Treat those two captures as theme/layout evidence only, not final typography acceptance. No Android device or emulator was connected, so native runtime visual review and TalkBack remain outstanding.

Rendered review confirmed two mobile UI defects and both were corrected. The shared brand mark now constrains its text column so it reflows at 390 pixels with 200% text scaling. Its tagline now uses the theme's `onSurfaceVariant` color and remains visible on the dark surface. Focused widget regression coverage verifies both behaviors. The broader screenshot review found no other confirmed visual defect in the captured public pages.

Browser and Flutter screenshots do not establish WCAG conformance. Automated axe was unavailable for this preview. Full keyboard/screen-reader review, native device measurements, and TalkBack/VoiceOver evidence remain outstanding.

## Security and product boundaries

This is a visual checkpoint. It does not alter routes, API contracts, database schema, RLS, account roles, verification, private Storage, notifications, referral accounting, privacy controls, indexing controls, production feature flags, or release policy. It does not approve recruitment, public recognition, tracking, real-document intake, provider activation, deployment, or release signing.
