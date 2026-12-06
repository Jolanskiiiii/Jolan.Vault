# JOLAN.VAULT — Brand & Design System

**Tagline:** Your world. Under one roof.  
**Palette:** Midnight & Platinum  
**Theme behavior:** Dark by default, with Light and System options  
**Version:** 1.0

## Included
- `styles/tokens.css` — CSS design tokens and dark/light theme variables
- `styles/fonts.css` — font-family declarations and Google Fonts import
- `docs/brand-guidelines.md` — palette, typography, UI assignments, and visual rules
- `docs/tailwind-reference.ts` — Tailwind theme extension reference

## Typography
- Display: Cormorant Garamond
- Interface/body: Inter
- Code: JetBrains Mono

## Usage
Import the stylesheets in your app's global stylesheet or root layout:

```css
@import "./fonts.css";
@import "./tokens.css";
```

Set the theme on the root element:

```html
<html data-theme="dark">
```

Use `data-theme="light"` for the light theme. For a system option, resolve the user's system preference in your application and apply either `dark` or `light`.

## Important
This is a frontend design system. It does not include a working website, authentication, database, file storage, or application features.
