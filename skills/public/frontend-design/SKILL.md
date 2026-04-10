---
name: frontend-design
description: Build beautiful, modern web UI components with HTML, CSS, and JavaScript or React
---

# SKILL: Frontend Design

Apply these principles whenever creating or modifying web UI components.

## Design principles

- **Rich aesthetics**: dark mode by default, vibrant accent colors, glassmorphism where appropriate
- **Typography**: use Google Fonts (Inter, Outfit, or JetBrains Mono for code)
- **Animations**: subtle micro-animations on hover, entrance transitions with `@keyframes`
- **Colors**: avoid plain red/blue/green — use curated HSL palettes
- **No placeholders**: generate real content, real labels, real data

## CSS design system to apply

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');

:root {
  --bg:        #0a0a0f;
  --surface:   #13131a;
  --border:    #1e1e2e;
  --accent:    #818cf8;
  --accent-2:  #a78bfa;
  --green:     #4ade80;
  --red:       #f87171;
  --amber:     #fbbf24;
  --text:      #e2e8f0;
  --muted:     #64748b;
  --radius:    12px;
  --shadow:    0 4px 24px rgba(0,0,0,0.4);
}

* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: 'Inter', sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.6;
}
```

## Component patterns

### Card
```css
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 1.5rem;
  box-shadow: var(--shadow);
  transition: transform 0.2s, box-shadow 0.2s;
}
.card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 32px rgba(0,0,0,0.5);
}
```

### Button
```css
.btn {
  background: var(--accent);
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 0.6rem 1.2rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.15s, transform 0.15s;
}
.btn:hover  { opacity: 0.85; transform: scale(1.02); }
.btn:active { transform: scale(0.98); }
```

### Input
```css
.input {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text);
  padding: 0.6rem 1rem;
  font-size: 0.875rem;
  outline: none;
  transition: border-color 0.2s;
  width: 100%;
}
.input:focus { border-color: var(--accent); }
```

## Glassmorphism
```css
.glass {
  background: rgba(255, 255, 255, 0.04);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: var(--radius);
}
```

## Rules
- Read existing CSS before adding styles — match the current design system
- Always add `:hover` transitions for interactive elements
- Use CSS custom properties, not hardcoded values
- Never use Tailwind unless the project already uses it
- Test responsive behaviour with `@media (max-width: 768px)`
