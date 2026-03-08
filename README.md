# SciCalc Pro — Scientific Calculator

A premium scientific calculator web app inspired by the **Casio FX-991 CW**, built with vanilla HTML, CSS, and JavaScript.

## Features

- **Multiple Modes**
  - `CALC` — Standard calculation mode
  - `STAT` — Statistics (mean, standard deviation, regression)
  - `EQN` — Equation solver
  - `MATRIX` — Matrix operations
  - `CMPLX` — Complex number arithmetic
  - `BASE` — Base-N (binary, octal, hexadecimal) calculations

- **Scientific Functions**
  - Trigonometric & hyperbolic functions (sin, cos, tan, sinh, cosh, tanh)
  - Logarithms (log, ln), exponentials, powers, roots
  - Factorial, permutation (nPr), combination (nCr)
  - Gamma function (Lanczos approximation)

- **Angle Modes** — DEG, RAD, GRA (toggle on-screen)
- **Memory** — Store and recall values
- **Answer Memory** — `Ans` key reuses the last result
- **Calculation History**
- **Shift / Alpha key modifiers** (secondary functions on keys)

## Project Structure

```
calci/
├── index.html       # App markup & layout
├── style.css        # Styling (Casio-inspired UI)
├── calculator.js    # Full calculator engine & logic
└── README.md        # Project documentation
```

## Getting Started

No build tools or dependencies required.

1. Clone or download the project folder.
2. Open `index.html` in any modern web browser.

```bash
# Example using VS Code Live Server
# Right-click index.html → Open with Live Server
```

## Technologies

| Technology | Purpose |
|---|---|
| HTML5 | Structure & layout |
| CSS3 | Styling (custom properties, grid, flexbox) |
| Vanilla JavaScript (ES6+) | Calculator engine, math evaluation |
| Google Fonts (Inter, JetBrains Mono) | Typography |

## Browser Support

Works in all modern browsers (Chrome, Firefox, Edge, Safari).

## License

This project is open source and available for personal and educational use.
