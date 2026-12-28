"use strict";

/* ---------- Pure calculation logic (also testable in Node) ---------- */

function tokenize(expression) {
  const tokens = [];
  let i = 0;
  while (i < expression.length) {
    const ch = expression[i];
    if (ch === " ") { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let num = "";
      while (i < expression.length && /[0-9.]/.test(expression[i])) num += expression[i++];
      if ((num.match(/\./g) || []).length > 1) throw new Error("Invalid number: " + num);
      tokens.push({ type: "number", value: parseFloat(num) });
    } else if ("+-*/%()".includes(ch)) {
      tokens.push({ type: ch === "(" || ch === ")" ? "paren" : "operator", value: ch });
      i++;
    } else {
      throw new Error("Unexpected character: " + ch);
    }
  }
  return tokens;
}

/** Safely evaluates an arithmetic expression (no eval). Supports + - * / % and parentheses. */
function evaluateExpression(expression) {
  const tokens = tokenize(expression);
  if (!tokens.length) throw new Error("Empty expression");
  let pos = 0;
  const peek = () => tokens[pos];

  function parseExpression() {
    let value = parseTerm();
    while (peek() && (peek().value === "+" || peek().value === "-")) {
      const op = tokens[pos++].value;
      const rhs = parseTerm();
      value = op === "+" ? value + rhs : value - rhs;
    }
    return value;
  }
  function parseTerm() {
    let value = parseFactor();
    while (peek() && ["*", "/", "%"].includes(peek().value)) {
      const op = tokens[pos++].value;
      const rhs = parseFactor();
      if ((op === "/" || op === "%") && rhs === 0) throw new Error("Division by zero");
      value = op === "*" ? value * rhs : op === "/" ? value / rhs : value % rhs;
    }
    return value;
  }
  function parseFactor() {
    const token = peek();
    if (!token) throw new Error("Unexpected end of expression");
    if (token.value === "-") { pos++; return -parseFactor(); }
    if (token.value === "+") { pos++; return parseFactor(); }
    if (token.value === "(") {
      pos++;
      const value = parseExpression();
      if (!peek() || peek().value !== ")") throw new Error("Missing closing parenthesis");
      pos++;
      return value;
    }
    if (token.type === "number") { pos++; return token.value; }
    throw new Error("Unexpected token: " + token.value);
  }

  const result = parseExpression();
  if (pos !== tokens.length) throw new Error("Invalid expression");
  if (!Number.isFinite(result)) throw new Error("Result is not a finite number");
  return result;
}

function formatResult(value) {
  if (Number.isInteger(value)) return String(value);
  return String(parseFloat(value.toFixed(10)));
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { evaluateExpression, formatResult };
}

/* ---------- Browser UI ---------- */

if (typeof document !== "undefined") {
  const expressionEl = document.getElementById("expression");
  const resultEl = document.getElementById("result");
  const historyList = document.getElementById("history-list");
  const historyEmpty = document.getElementById("history-empty");

  let current = "";
  let justEvaluated = false;

  function render() {
    resultEl.textContent = current === "" ? "0" : current.replace(/\*/g, "×").replace(/\//g, "÷");
  }

  function addHistory(expression, result) {
    historyEmpty.style.display = "none";
    const li = document.createElement("li");
    li.innerHTML = "";
    const span = document.createElement("span");
    span.textContent = expression.replace(/\*/g, "×").replace(/\//g, "÷") + " = ";
    const strong = document.createElement("span");
    strong.className = "h-result";
    strong.textContent = result;
    li.append(span, strong);
    li.title = "Click to reuse this result";
    li.addEventListener("click", () => { current = result; justEvaluated = false; render(); });
    historyList.prepend(li);
  }

  function showError(message) {
    expressionEl.textContent = message;
    resultEl.textContent = "Error";
    current = "";
    justEvaluated = true;
  }

  function equals() {
    if (!current) return;
    try {
      const value = evaluateExpression(current);
      const formatted = formatResult(value);
      expressionEl.textContent = current.replace(/\*/g, "×").replace(/\//g, "÷") + " =";
      addHistory(current, formatted);
      current = formatted;
      justEvaluated = true;
      render();
    } catch (error) {
      showError(error.message);
    }
  }

  function applyUnary(label, fn) {
    if (!current) return;
    try {
      const value = evaluateExpression(current);
      const result = fn(value);
      if (!Number.isFinite(result)) throw new Error("Invalid result");
      const formatted = formatResult(result);
      expressionEl.textContent = label + "(" + formatResult(value) + ") =";
      addHistory(label + "(" + formatResult(value) + ")", formatted);
      current = formatted;
      justEvaluated = true;
      render();
    } catch (error) {
      showError(error.message);
    }
  }

  function press(value) {
    const isOperator = "+-*/%".includes(value);
    if (justEvaluated && !isOperator) current = "";
    justEvaluated = false;
    if (isOperator && current === "" && value !== "-") return;
    if (isOperator && /[+\-*/%]$/.test(current)) current = current.slice(0, -1);
    current += value;
    render();
  }

  document.querySelectorAll(".key").forEach((button) => {
    button.addEventListener("click", () => {
      const { value, action } = button.dataset;
      if (value) return press(value);
      if (action === "clear") { current = ""; expressionEl.innerHTML = "&nbsp;"; justEvaluated = false; render(); }
      if (action === "backspace") { current = current.slice(0, -1); justEvaluated = false; render(); }
      if (action === "equals") equals();
      if (action === "percent") press("%");
      if (action === "negate") applyUnary("negate", (v) => -v);
      if (action === "sqrt") applyUnary("√", (v) => { if (v < 0) throw new Error("Square root of a negative number"); return Math.sqrt(v); });
      if (action === "square") applyUnary("square", (v) => v * v);
    });
  });

  document.getElementById("clear-history").addEventListener("click", () => {
    historyList.innerHTML = "";
    historyEmpty.style.display = "";
  });

  document.addEventListener("keydown", (event) => {
    if (/^[0-9.+\-*/%]$/.test(event.key)) press(event.key);
    else if (event.key === "Enter" || event.key === "=") { event.preventDefault(); equals(); }
    else if (event.key === "Backspace") { current = current.slice(0, -1); render(); }
    else if (event.key === "Escape") { current = ""; expressionEl.innerHTML = "&nbsp;"; render(); }
  });

  render();
}
