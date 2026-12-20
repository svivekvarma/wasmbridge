export function checkRequires(requires, args) {
  for (const clause of requires ?? []) {
    const text = clause.trim();
    if (!text) continue;
    const result = evaluateRequires(text, args);
    if (result === "skip") continue;
    if (!result) {
      const error = new Error(`requires failed: ${text}`);
      error.code = "REQUIRES";
      throw error;
    }
  }
}

export function evaluateRequires(text, args) {
  try {
    const parser = new Parser(text, args);
    const value = parser.parseOr();
    parser.expectEnd();
    return Boolean(value);
  } catch (error) {
    if (error.code === "SKIP") return "skip";
    throw error;
  }
}

class Parser {
  constructor(text, args) {
    this.text = text;
    this.args = args;
    this.index = 0;
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.match("||") || this.matchWord("or")) {
      const right = this.parseAnd();
      left = Boolean(left) || Boolean(right);
    }
    return left;
  }

  parseAnd() {
    let left = this.parseNot();
    while (this.match("&&") || this.matchWord("and")) {
      const right = this.parseNot();
      left = Boolean(left) && Boolean(right);
    }
    return left;
  }

  parseNot() {
    if (this.match("!") || this.matchWord("not")) return !this.parseNot();
    return this.parseCompare();
  }

  parseCompare() {
    const left = this.parseAdd();
    const op = this.matchCompare();
    if (!op) return left;
    const right = this.parseAdd();
    return compare(left, op, right);
  }

  parseAdd() {
    let left = this.parseMul();
    while (true) {
      if (this.match("+")) left = numeric(left) + numeric(this.parseMul());
      else if (this.match("-")) left = numeric(left) - numeric(this.parseMul());
      else return left;
    }
  }

  parseMul() {
    let left = this.parseUnary();
    while (true) {
      if (this.match("*")) left = numeric(left) * numeric(this.parseUnary());
      else if (this.match("/")) left = numeric(left) / numeric(this.parseUnary());
      else if (this.match("%")) left = numeric(left) % numeric(this.parseUnary());
      else return left;
    }
  }

  parseUnary() {
    if (this.match("-")) return -numeric(this.parseUnary());
    if (this.match("+")) return numeric(this.parseUnary());
    return this.parsePrimary();
  }

  parsePrimary() {
    this.skip();
    if (this.match("(")) {
      const value = this.parseOr();
      if (!this.match(")")) this.skipFail();
      return value;
    }
    if (this.text.startsWith("true", this.index) && !identContinue(this.text[this.index + 4])) {
      this.index += 4;
      return true;
    }
    if (this.text.startsWith("false", this.index) && !identContinue(this.text[this.index + 5])) {
      this.index += 5;
      return false;
    }
    const number = this.text.slice(this.index).match(/^-?\d+/);
    if (number) {
      this.index += number[0].length;
      return Number(number[0]);
    }
    const name = this.text.slice(this.index).match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (!name) this.skipFail();
    this.index += name[0].length;
    let value = lookup(this.args, name[0]);
    while (this.match(".")) {
      const field = this.text.slice(this.index).match(/^[A-Za-z_][A-Za-z0-9_]*/);
      if (!field) this.skipFail();
      this.index += field[0].length;
      this.skip();
      if (this.text[this.index] === "(") {
        if (!this.match("(") || !this.match(")")) this.skipFail();
        value = callMethod(value, field[0]);
        continue;
      }
      if (value == null || (typeof value !== "object" && typeof value !== "string")) this.skipFail();
      value = value[field[0]];
    }
    if (this.text[this.index] === "(") this.skipFail();
    return value;
  }

  match(token) {
    this.skip();
    if (this.text.startsWith(token, this.index)) {
      this.index += token.length;
      return true;
    }
    return false;
  }

  matchWord(word) {
    this.skip();
    if (this.text.startsWith(word, this.index) && !identContinue(this.text[this.index + word.length])) {
      this.index += word.length;
      return true;
    }
    return false;
  }

  matchCompare() {
    this.skip();
    for (const op of ["==", "!=", "<=", ">=", "<", ">"]) {
      if (this.text.startsWith(op, this.index)) {
        this.index += op.length;
        return op;
      }
    }
    return null;
  }

  expectEnd() {
    this.skip();
    if (this.index !== this.text.length) this.skipFail();
  }

  skip() {
    while (this.index < this.text.length && /\s/.test(this.text[this.index])) this.index += 1;
  }

  skipFail() {
    const error = new Error("unsupported requires clause");
    error.code = "SKIP";
    throw error;
  }
}

function identContinue(char) {
  return Boolean(char && /[A-Za-z0-9_]/.test(char));
}

function lookup(args, name) {
  if (!(name in args)) {
    const error = new Error("unsupported requires clause");
    error.code = "SKIP";
    throw error;
  }
  return args[name];
}

function callMethod(value, method) {
  if (method === "len" || method === "length") {
    if (typeof value === "string" || Array.isArray(value)) return value.length;
    if (value && typeof value.length === "number") return value.length;
    if (typeof value === "bigint") return Number(value);
  }
  const error = new Error("unsupported requires clause");
  error.code = "SKIP";
  throw error;
}

function numeric(value) {
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  return Number(value);
}

function compare(left, op, right) {
  const a = typeof left === "string" || typeof right === "string" ? left : numeric(left);
  const b = typeof left === "string" || typeof right === "string" ? right : numeric(right);
  if (op === "==") return a === b;
  if (op === "!=") return a !== b;
  if (op === "<") return a < b;
  if (op === "<=") return a <= b;
  if (op === ">") return a > b;
  if (op === ">=") return a >= b;
  return false;
}
