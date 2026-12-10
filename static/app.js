/* ============================================================
   DSA Lab — frontend
   The C binaries own parsing, traversal, node count, height and
   evaluation. This file only drives the UI, and renders the
   presentation outputs the assignment asks for (tree dump, TAC /
   stack-VM listing, per-token stack steps) from the same input.
   ============================================================ */

const $ = id => document.getElementById(id);

/* ---------------- tabs ---------------- */

document.querySelectorAll(".tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab,.panel").forEach(x => x.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.add("active");
  });
});

/* ---------------- helpers ---------------- */

async function post(url, data) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  return await res.json();
}

function fail(el, message) {
  el.textContent = message;
  el.classList.remove("hidden");
}

function quiet(el) {
  el.classList.add("hidden");
}

const VAR_DEFAULTS = { moisture: 32, dry_soil: 0, soil_wet: 0 };

function parseValues(text) {
  const vals = Object.assign({}, VAR_DEFAULTS);
  String(text || "").split(/[,;]+/).forEach(part => {
    const m = part.match(/([A-Za-z_]\w*)\s*=\s*(-?\d+)/);
    if (m) vals[m[1]] = parseInt(m[2], 10);
  });
  return vals;
}

/* ============================================================
   Module 1 — rule parser, tree dump, TAC + stack VM listing
   Grammar mirrors the C parser:  or > and > eq > rel > unary > primary
   ============================================================ */

function parseRule(source) {
  let i = 0;
  let error = null;

  const skip = () => { while (i < source.length && /\s/.test(source[i])) i++; };
  const eat = str => {
    skip();
    if (source.startsWith(str, i)) { i += str.length; return true; }
    return false;
  };

  function primary() {
    skip();
    if (eat("(")) {
      const node = or();
      if (!eat(")")) error = error || "Missing closing parenthesis";
      return node;
    }
    skip();
    const rest = source.slice(i);
    let m = rest.match(/^[A-Za-z_]\w*/);
    if (m) { i += m[0].length; return { kind: "var", text: m[0] }; }
    m = rest.match(/^\d+/);
    if (m) { i += m[0].length; return { kind: "num", text: m[0] }; }
    error = "Expected a variable, number, or '('";
    return null;
  }

  function unary() {
    return eat("!")
      ? { kind: "op", text: "!", left: unary(), right: null }
      : primary();
  }

  function rel() {
    let node = unary();
    while (!error) {
      if (eat("<")) node = { kind: "op", text: "<", left: node, right: unary() };
      else if (eat(">")) node = { kind: "op", text: ">", left: node, right: unary() };
      else break;
    }
    return node;
  }

  function eq() {
    let node = rel();
    while (!error) {
      if (eat("==")) node = { kind: "op", text: "==", left: node, right: rel() };
      else break;
    }
    return node;
  }

  function and() {
    let node = eq();
    while (!error) {
      if (eat("&&")) node = { kind: "op", text: "&&", left: node, right: eq() };
      else break;
    }
    return node;
  }

  function or() {
    let node = and();
    while (!error) {
      if (eat("||")) node = { kind: "op", text: "||", left: node, right: and() };
      else break;
    }
    return node;
  }

  const root = or();
  skip();
  if (!error && i < source.length) {
    error = "Unexpected text near: " + source.slice(i, i + 30);
  }
  return { root, error };
}

/* Indented ASCII dump, in the style of the assignment's sample output. */
function nodeLabel(n) {
  if (n.kind === "op") return "OP(" + n.text + ")";
  if (n.kind === "var") return "COND(" + n.text + ")";
  return "VAL(" + n.text + ")";
}

function dumpTree(n, prefix = "", isLast = true, isRoot = true) {
  if (!n) return [];
  const lines = [isRoot ? nodeLabel(n) : prefix + (isLast ? "'--" : "|--") + nodeLabel(n)];
  const kids = [n.left, n.right].filter(Boolean);
  const childPrefix = isRoot ? "" : prefix + (isLast ? "  " : "| ");
  kids.forEach((kid, idx) => {
    lines.push(...dumpTree(kid, childPrefix, idx === kids.length - 1, false));
  });
  return lines;
}

function operandText(node, vals) {
  if (node.kind === "num") return node.text;
  const v = vals[node.text];
  return node.text + "(" + (v === undefined ? "?" : v) + ")";
}

/* Three-address code, one temp per operator, post-order. */
function buildTAC(root, vals) {
  const lines = [];
  let n = 0;

  function walk(node) {
    if (node.kind !== "op") return { text: operandText(node, vals) };
    const left = walk(node.left);
    const right = node.right ? walk(node.right) : null;
    const temp = "t" + (++n);
    lines.push(temp + " = " + (right ? left.text + " " + node.text + " " + right.text : "!" + left.text));
    return { text: temp };
  }

  const top = walk(root);
  lines.push("RESULT = " + top.text);
  return lines.join("\n");
}

const VM_OPCODES = {
  "<": "CMP_LT",
  ">": "CMP_GT",
  "==": "CMP_EQ",
  "&&": "AND_COND",
  "||": "OR_COND",
  "!": "NOT_COND"
};

/* Stack-machine code: post-order load / push, then the operator. */
function buildVM(root, vals) {
  const out = [];

  (function walk(node) {
    if (node.kind === "var") {
      const v = vals[node.text];
      out.push("LOAD_COND " + node.text + " [" + (v === undefined ? "?" : v) + "]");
      return;
    }
    if (node.kind === "num") {
      out.push("PUSH_VAL " + node.text);
      return;
    }
    walk(node.left);
    if (node.right) walk(node.right);
    out.push(VM_OPCODES[node.text] || node.text.toUpperCase());
  })(root);

  out.push("HALT");
  return out.join("\n");
}

async function runMoisture() {
  const err = $("moistureError");
  quiet(err);

  const expr = $("rule").value.trim();
  const vals = parseValues($("values").value);
  const parsed = parseRule(expr);

  let data;
  try {
    data = await post("/api/moisture", {
      expression: expr,
      moisture: vals.moisture,
      dry_soil: vals.dry_soil,
      soil_wet: vals.soil_wet
    });
  } catch (e) {
    fail(err, "Could not reach the local server. Start it with python app.py.");
    return;
  }

  if (!data.ok) {
    fail(err, data.error || "Invalid expression.");
    return;
  }

  $("pre").textContent = data.preorder || "—";
  $("in").textContent = data.inorder || "—";
  $("post").textContent = data.postorder || "—";
  $("nodes").textContent = data.nodes;
  $("height").textContent = data.height;

  if (parsed.root && !parsed.error) {
    $("tree").textContent = dumpTree(parsed.root).join("\n");
    $("tac").textContent = buildTAC(parsed.root, vals) + "\n\n" + buildVM(parsed.root, vals);
  } else {
    $("tree").textContent = "Tree dump unavailable — " + (parsed.error || "parse error");
    $("tac").textContent = data.tac || "—";
  }

  const decision = $("decision");
  decision.textContent = (data.result ? 1 : 0) + " (" + (data.result ? "TRUE" : "FALSE") + ")";
  decision.classList.toggle("is-true", !!data.result);
  decision.classList.toggle("is-false", !data.result);
  $("decisionText").textContent = data.result
    ? "Irrigation is needed — soil is dry enough."
    : "No irrigation — the rule evaluates false.";
}

$("compile").addEventListener("click", runMoisture);
$("evaluate1").addEventListener("click", runMoisture);

$("clear1").addEventListener("click", () => {
  $("rule").value = "moisture < 40 && dry_soil == 1";
  $("values").value = "moisture=32, dry_soil=1, soil_wet=0";
  ["pre", "in", "post", "decision", "nodes", "height"].forEach(id => { $(id).textContent = "—"; });
  $("decision").classList.remove("is-true", "is-false");
  $("decisionText").textContent = "";
  $("tree").textContent = "Run “Compile AST” to dump the tree.";
  $("tac").textContent = "Run “Compile AST” to generate TAC and VM code.";
  quiet($("moistureError"));
});

/* ============================================================
   Module 2 — converter and stack-step trace
   Tokeniser and precedence mirror expression_stack.c
   ============================================================ */

const PREC = { "u-": 4, "!": 4, "*": 3, "/": 3, "%": 3, "+": 2, "-": 2 };
const isOp = t => PREC[t] > 0;
const isRightAssoc = t => t === "u-" || t === "!";

function tokenizeExpr(source) {
  const tokens = [];
  let i = 0;

  while (i < source.length) {
    const c = source[i];
    if (/\s/.test(c)) { i++; continue; }

    if (/[0-9A-Za-z_]/.test(c)) {
      let j = i;
      while (j < source.length && /[0-9A-Za-z_.]/.test(source[j])) j++;
      tokens.push(source.slice(i, j));
      i = j;
      continue;
    }

    if ("+-*/%()".includes(c)) {
      i++;
      const prev = tokens[tokens.length - 1];
      if (c === "-" && (tokens.length === 0 || prev === "(" || isOp(prev))) tokens.push("u-");
      else tokens.push(c);
      continue;
    }

    return null;
  }

  return tokens;
}

/* Shunting-yard, recording stack + output after every token. */
function convertWithSteps(tokens) {
  const stack = [];
  const out = [];
  const steps = [];

  for (const tok of tokens) {
    if (tok === "(") {
      stack.push(tok);
    } else if (tok === ")") {
      let found = false;
      while (stack.length) {
        const top = stack.pop();
        if (top === "(") { found = true; break; }
        out.push(top);
      }
      if (!found) return null;
    } else if (isOp(tok)) {
      while (stack.length && isOp(stack[stack.length - 1]) &&
        (PREC[stack[stack.length - 1]] > PREC[tok] ||
          (PREC[stack[stack.length - 1]] === PREC[tok] && !isRightAssoc(tok)))) {
        out.push(stack.pop());
      }
      stack.push(tok);
    } else {
      out.push(tok);
    }
    steps.push({ tok, stack: stack.slice(), out: out.slice() });
  }

  while (stack.length) {
    const top = stack.pop();
    if (top === "(") return null;
    out.push(top);
  }
  steps.push({ tok: "End", stack: [], out: out.slice() });

  return { postfix: out, steps };
}

function fmtNum(v) {
  return Number.isInteger(v) ? String(v) : String(+v.toFixed(6));
}

/* Postfix evaluation, recording the numeric stack after every token. */
function evalWithSteps(tokens) {
  const stack = [];
  const steps = [];
  let error = null;

  for (const tok of tokens) {
    if (tok === "u-") {
      if (!stack.length) { error = "Stack underflow on unary minus"; break; }
      stack[stack.length - 1] = -stack[stack.length - 1];
    } else if (isOp(tok)) {
      if (stack.length < 2) { error = "Stack underflow on " + tok; break; }
      const b = stack.pop();
      const a = stack.pop();
      let v;
      if (tok === "+") v = a + b;
      else if (tok === "-") v = a - b;
      else if (tok === "*") v = a * b;
      else if (tok === "/") {
        if (b === 0) { error = "Division by zero"; break; }
        v = a / b;
      } else if (tok === "%") {
        if (b === 0) { error = "Division by zero"; break; }
        v = a % b;
      }
      stack.push(v);
    } else {
      const v = Number(tok);
      if (!Number.isFinite(v)) { error = "Operand “" + tok + "” is a name, not a number"; break; }
      stack.push(v);
    }
    steps.push({ tok, stack: stack.map(fmtNum) });
  }

  return { steps, error };
}

function stepRow(no, cells) {
  const row = document.createElement("div");
  row.className = "step";

  const num = document.createElement("span");
  num.className = "step__no";
  num.textContent = no;
  row.appendChild(num);

  cells.forEach(cell => {
    const span = document.createElement("span");
    span.className = cell.cls || "";
    span.textContent = cell.text;
    row.appendChild(span);
  });

  return row;
}

function stepsHead(labels) {
  const head = document.createElement("div");
  head.className = "step step--head";
  labels.forEach(label => {
    const span = document.createElement("span");
    span.textContent = label;
    head.appendChild(span);
  });
  return head;
}

function renderConvertSteps(tokens) {
  const box = $("trace");
  box.innerHTML = "";

  const traced = convertWithSteps(tokens);
  if (!traced) {
    const empty = document.createElement("p");
    empty.className = "steps__empty";
    empty.textContent = "Could not trace this expression — check the parentheses.";
    box.appendChild(empty);
    return;
  }

  box.appendChild(stepsHead(["#", "Token", "Stack", "Output"]));
  traced.steps.forEach((s, idx) => {
    box.appendChild(stepRow(String(idx + 1), [
      { text: "'" + s.tok + "'", cls: "step__tok" },
      { text: "[" + s.stack.join(" ") + "]", cls: "step__stack" },
      { text: s.out.length ? s.out.join(" ") : "—", cls: "step__out" }
    ]));
  });
}

function renderEvalSteps(tokens) {
  const panel = $("evalPanel");
  const box = $("evalTrace");
  box.innerHTML = "";
  panel.classList.remove("hidden");

  const traced = evalWithSteps(tokens);
  box.appendChild(stepsHead(["#", "Token", "Number stack"]));

  if (!traced.steps.length && traced.error) {
    const note = document.createElement("p");
    note.className = "steps__empty";
    note.textContent = traced.error + ".";
    box.appendChild(note);
    return;
  }

  traced.steps.forEach((s, idx) => {
    box.appendChild(stepRow(String(idx + 1), [
      { text: s.tok, cls: "step__tok" },
      { text: "[" + s.stack.join(" ") + "]", cls: "step__stack" }
    ]));
  });

  if (traced.error) {
    const note = document.createElement("p");
    note.className = "steps__empty";
    note.textContent = "Stopped: " + traced.error + ".";
    box.appendChild(note);
  }
}

async function runConverter(showEval) {
  const err = $("converterError");
  quiet(err);

  const expr = $("infix").value;

  let data;
  try {
    data = await post("/api/converter", { expression: expr });
  } catch (e) {
    fail(err, "Could not reach the local server. Start it with python app.py.");
    return;
  }

  if (!data.ok) {
    fail(err, data.error || "Invalid expression.");
    return;
  }

  $("postfix").textContent = data.postfix || "—";
  $("prefix").textContent = data.prefix || "—";

  const result = $("evalResult");
  result.classList.remove("is-true", "is-false");
  if (data.evaluation_status === 1) {
    result.textContent = data.result;
    result.classList.add("is-true");
    $("evalText").textContent = "Numeric expression — evaluated with the number stack.";
  } else if (data.evaluation_status === -1) {
    result.textContent = "Error";
    result.classList.add("is-false");
    $("evalText").textContent = "Division by zero — evaluation stopped.";
  } else if (data.evaluation_status === 2) {
    result.textContent = "—";
    $("evalText").textContent = "Symbolic operands — conversion succeeded, evaluation skipped.";
  } else {
    result.textContent = "Error";
    result.classList.add("is-false");
    $("evalText").textContent = "Invalid postfix evaluation.";
  }

  const tokens = tokenizeExpr(expr);
  if (tokens) renderConvertSteps(tokens);

  const postTokens = String(data.postfix || "").trim().split(/\s+/).filter(Boolean);

  if (showEval) {
    if (postTokens.length && data.evaluation_status !== 2) renderEvalSteps(postTokens);
    else {
      $("evalPanel").classList.remove("hidden");
      $("evalTrace").innerHTML = "";
      $("evalTrace").appendChild(stepsHead(["#", "Token", "Number stack"]));
      const note = document.createElement("p");
      note.className = "steps__empty";
      note.textContent = "Evaluation needs numeric operands — try (8 + 4) * 2 - 6.";
      $("evalTrace").appendChild(note);
    }
  }
}

$("convert").addEventListener("click", () => {
  $("evalPanel").classList.add("hidden");
  runConverter(false);
});
$("evaluate2").addEventListener("click", () => runConverter(true));

$("clear2").addEventListener("click", () => {
  $("infix").value = "(A + B) * C - D / E";
  $("postfix").textContent = "—";
  $("prefix").textContent = "—";
  $("evalResult").textContent = "—";
  $("evalResult").classList.remove("is-true", "is-false");
  $("evalText").textContent = "";
  $("trace").innerHTML = '<p class="steps__empty">Run “Convert” to record the stack at every token.</p>';
  $("evalPanel").classList.add("hidden");
  quiet($("converterError"));
});

/* ---------------- first paint: show a worked example ---------------- */

runMoisture();
runConverter(false);
