import ts from 'typescript';

export interface GuardViolation {
  /** Repo-relative path as given to `scanSource`. */
  file: string;
  /** Line where the offending text starts. */
  line: number;
  /** The offending text. */
  text: string;
  rule: string;
}

/** Words that need no translation on their own: units. Matched case-sensitively. */
export const UNIT_TOKENS: ReadonlySet<string> = new Set([
  'kg',
  'lb',
  'lbs',
  'km',
  'mi',
  'cm',
  'm',
  's',
  'h',
  'min',
  'x',
]);

/** Props whose value is shown or read out: any letter in a literal value is a violation. */
export const GUARDED_PROPS: readonly string[] = [
  'accessibilityLabel',
  'accessibilityHint',
  'title',
  'subtitle',
  'label',
  'placeholder',
  'message',
  'confirmLabel',
  'cancelLabel',
  'description',
  'hint',
  'text',
  'emptyText',
  'caption',
  'header',
  'heading',
  'body',
  'actionLabel',
  'offLabel',
];

const WORD = /^\p{L}[\p{L}'’]*$/u;
const UPPER_THEN_LOWER = /^\p{Lu}\p{Ll}/u;
const MARKER = /i18n-ignore:(.*)$/;

const REASON_MISSING = 'i18n-ignore marker without a reason';
const MARKER_STALE = 'i18n-ignore marker without a violation';

/** The words of a string: whitespace-separated tokens, minus surrounding punctuation, that are letters only. */
function wordsOf(text: string): string[] {
  return text
    .replace(/&(?:#\d+|#x[\da-f]+|\w+);/gi, ' ')
    .split(/\s+/)
    .map(token => token.replace(/^[("'“„[]+|[)"'”.,;:!?…\]]+$/gu, ''))
    .filter(token => WORD.test(token));
}

/**
 * Whether a string literal reads like text meant for a person: at least two
 * words, or one word starting with an upper-case then a lower-case letter.
 * Lower-case single tokens (`row`, `center`), identifiers (`history.emptyNone`,
 * `flex-start`) and strings without letters do not. Unit tokens count only when
 * the string holds something besides units.
 */
export function looksLikeHumanText(text: string): boolean {
  const words = wordsOf(text);
  if (words.every(word => UNIT_TOKENS.has(word))) return false;
  if (words.length >= 2) return true;
  return UPPER_THEN_LOWER.test(words[0]);
}

/** JSX text keeps the strict rule: any letter, unless the text is only units, digits and symbols. */
export function jsxTextNeedsTranslation(text: string): boolean {
  const words = wordsOf(text);
  const stray = text.replace(/&(?:#\d+|#x[\da-f]+|\w+);/gi, ' ').match(/\p{L}+/gu) ?? [];
  if (stray.length === 0) return false;
  return !(words.length === stray.length && words.every(word => UNIT_TOKENS.has(word)));
}

/**
 * A template text span holds a phrase word when it has a word of two or more
 * letters that is not glued (no whitespace) to a substitution: `${n} sets`,
 * `Set ${i}` and `${a} of ${b}` do; `${id}-set`, `row-${i}` do not. `glueStart`
 * / `glueEnd` say whether the span's start/end touches a substitution.
 */
export function hasTemplatePhraseWord(text: string, glueStart: boolean, glueEnd: boolean): boolean {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (glueStart && !/^\s/.test(text)) tokens.shift();
  if (glueEnd && !/\s$/.test(text)) tokens.pop();
  const words = tokens
    .map(token => token.replace(/^[("'“„[]+|[)"'”.,;:!?…\]]+$/gu, ''))
    .filter(token => WORD.test(token));
  if (words.every(word => UNIT_TOKENS.has(word))) return false;
  return words.some(word => word.length >= 2);
}

export interface AllowedContext {
  name: string;
  /** Why text in this position is never shown to a person. */
  why: string;
  /** `expr` is the literal, or the whole template expression for a template span. */
  matches: (expr: ts.Node) => boolean;
}

const EQUALITY = new Set([
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);
const CATALOG_CALLS = new Set(['t', 'tn', 'translate', 'translatePlural']);
const NON_UI_JSX_ATTRIBUTES = new Set(['testID', 'key', 'nativeID']);

function calleeName(call: ts.CallExpression | ts.NewExpression): string | null {
  const callee = call.expression;
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return null;
}

function isArgumentOf(expr: ts.Node, call: ts.Node): call is ts.CallExpression | ts.NewExpression {
  return (
    (ts.isCallExpression(call) || ts.isNewExpression(call)) &&
    call.arguments?.some(arg => arg === expr) === true
  );
}

/** The single table of positions where a string is not user-visible text. */
export const ALLOWED_CONTEXTS: AllowedContext[] = [
  {
    name: 'module specifier',
    why: 'import/export paths are code, not copy',
    matches: expr =>
      !!expr.parent &&
      (ts.isImportDeclaration(expr.parent) ||
        ts.isExportDeclaration(expr.parent) ||
        ts.isExternalModuleReference(expr.parent) ||
        ts.isImportTypeNode(expr.parent)),
  },
  {
    name: 'require / dynamic import',
    why: 'module paths passed to require(...) or import(...)',
    matches: expr =>
      isArgumentOf(expr, expr.parent) &&
      ts.isCallExpression(expr.parent) &&
      (expr.parent.expression.kind === ts.SyntaxKind.ImportKeyword ||
        calleeName(expr.parent) === 'require'),
  },
  {
    name: 'catalog lookup',
    why: 'the first argument of t / tn / translate / translatePlural is a catalog key',
    matches: expr =>
      isArgumentOf(expr, expr.parent) &&
      ts.isCallExpression(expr.parent) &&
      expr.parent.arguments[0] === expr &&
      CATALOG_CALLS.has(calleeName(expr.parent) ?? ''),
  },
  {
    name: 'type position',
    why: 'annotations, literal types and cast targets exist only at compile time',
    matches: expr => {
      for (let node: ts.Node | undefined = expr; node; node = node.parent) {
        if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return true;
        if (ts.isStatement(node)) return false;
      }
      return false;
    },
  },
  {
    name: 'property name',
    why: 'object keys, element access keys and enum members are identifiers',
    matches: expr => {
      const parent = expr.parent;
      return (
        !!parent &&
        ((ts.isPropertyAssignment(parent) && parent.name === expr) ||
          (ts.isElementAccessExpression(parent) && parent.argumentExpression === expr) ||
          (ts.isEnumMember(parent) && parent.name === expr) ||
          (ts.isComputedPropertyName(parent) && parent.expression === expr))
      );
    },
  },
  {
    name: 'comparison operand',
    why: 'x === "..." and case labels compare against a code value',
    matches: expr =>
      !!expr.parent &&
      ((ts.isBinaryExpression(expr.parent) && EQUALITY.has(expr.parent.operatorToken.kind)) ||
        (ts.isCaseClause(expr.parent) && expr.parent.expression === expr)),
  },
  {
    name: 'console / reportError',
    why: 'developer diagnostics, never rendered',
    matches: expr => {
      const call = expr.parent;
      if (!isArgumentOf(expr, call) || !ts.isCallExpression(call)) return false;
      const callee = call.expression;
      return (
        (ts.isPropertyAccessExpression(callee) &&
          ts.isIdentifier(callee.expression) &&
          callee.expression.text === 'console') ||
        calleeName(call) === 'reportError'
      );
    },
  },
  {
    name: 'Error construction / throw',
    why: 'error messages go to logs and error boundaries, not to the UI directly',
    matches: expr =>
      !!expr.parent &&
      (ts.isThrowStatement(expr.parent) ||
        (isArgumentOf(expr, expr.parent) &&
          ts.isNewExpression(expr.parent) &&
          /Error$/.test(calleeName(expr.parent) ?? ''))),
  },
  {
    name: 'non-UI JSX attribute',
    why: 'testID, key and nativeID identify elements and are never read out',
    matches: expr => {
      const attr = ts.isJsxExpression(expr.parent) ? expr.parent.parent : expr.parent;
      return !!attr && ts.isJsxAttribute(attr) && NON_UI_JSX_ATTRIBUTES.has(attr.name.getText());
    },
  },
  {
    name: 'directive',
    why: 'a bare string statement such as "use strict"',
    matches: expr => !!expr.parent && ts.isExpressionStatement(expr.parent),
  },
];

/** The rules, for the report and for the tests. */
export const RULES = {
  jsxText: 'JSX text with a letter',
  humanText: 'human text in a string',
  namedProp: 'letters in a guarded prop value',
  jsxChild: 'letters in a string JSX child',
  templatePhrase: 'words in a template literal',
  [REASON_MISSING]: REASON_MISSING,
  [MARKER_STALE]: MARKER_STALE,
};

/**
 * The literal text an expression can evaluate to: literals, the static parts of
 * templates, both sides of `+`, and the branches of `?:`, `??`, `||` and `&&`.
 * Identifiers and calls contribute nothing.
 */
function literalFragments(
  node: ts.Expression,
  sf: ts.SourceFile,
): Array<{ text: string; pos: number }> {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return [{ text: node.text, pos: node.getStart(sf) }];
  }
  if (ts.isTemplateExpression(node)) {
    return [
      { text: node.head.text, pos: node.head.getStart(sf) },
      ...node.templateSpans.map(span => ({
        text: span.literal.text,
        pos: span.literal.getStart(sf),
      })),
    ];
  }
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return literalFragments(node.expression, sf);
  }
  if (ts.isConditionalExpression(node)) {
    return [...literalFragments(node.whenTrue, sf), ...literalFragments(node.whenFalse, sf)];
  }
  if (ts.isBinaryExpression(node)) {
    const kind = node.operatorToken.kind;
    if (
      kind === ts.SyntaxKind.PlusToken ||
      kind === ts.SyntaxKind.QuestionQuestionToken ||
      kind === ts.SyntaxKind.BarBarToken ||
      kind === ts.SyntaxKind.AmpersandAmpersandToken
    ) {
      return [...literalFragments(node.left, sf), ...literalFragments(node.right, sf)];
    }
  }
  return [];
}

/**
 * Finds text that bypasses the catalog. Every string literal, no-substitution
 * template and template text span that looks like human text is a violation
 * unless it sits in an allow-listed context (`ALLOWED_CONTEXTS`) or its line
 * ends with `// i18n-ignore: <reason>`. JSX text with any letter is a violation.
 * A marker needs a reason and must sit on a line that has a violation (for a
 * multi-line node, on the node's first line).
 */
export function scanSource(file: string, source: string): GuardViolation[] {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const found: Array<GuardViolation & { anchors: number[] }> = [];

  const lineOf = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
  const reportedAt = new Set<number>();
  const report = (pos: number, anchor: ts.Node, text: string, rule: string) => {
    if (reportedAt.has(pos)) return;
    reportedAt.add(pos);
    const line = lineOf(pos);
    found.push({
      file,
      line,
      text: text.trim().replace(/\s+/g, ' '),
      rule,
      anchors: [line, lineOf(anchor.getStart(sf))],
    });
  };
  const checkLetters = (expr: ts.Expression, rule: string) => {
    for (const fragment of literalFragments(expr, sf)) {
      if (jsxTextNeedsTranslation(fragment.text)) report(fragment.pos, expr, fragment.text, rule);
    }
  };
  const checkText = (expr: ts.Node, text: string, pos: number, glue?: [boolean, boolean]) => {
    const phrase = glue ? hasTemplatePhraseWord(text, glue[0], glue[1]) : false;
    if (!phrase && !looksLikeHumanText(text)) return;
    if (ALLOWED_CONTEXTS.some(context => context.matches(expr))) return;
    report(pos, expr, text, phrase ? RULES.templatePhrase : RULES.humanText);
  };

  const propName = (name: ts.PropertyName): string | null =>
    ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;

  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node) && GUARDED_PROPS.includes(node.name.getText(sf))) {
      const init = node.initializer;
      if (init && ts.isStringLiteral(init)) checkLetters(init, RULES.namedProp);
      else if (init && ts.isJsxExpression(init) && init.expression) {
        checkLetters(init.expression, RULES.namedProp);
      }
    } else if (ts.isPropertyAssignment(node)) {
      const name = propName(node.name);
      if (name && GUARDED_PROPS.includes(name)) checkLetters(node.initializer, RULES.namedProp);
    } else if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      checkLetters(node.expression, RULES.jsxChild);
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      checkText(node, node.text, node.getStart(sf));
    } else if (ts.isTemplateExpression(node)) {
      checkText(node, node.head.text, node.head.getStart(sf), [false, true]);
      node.templateSpans.forEach((span, index) => {
        const last = index === node.templateSpans.length - 1;
        checkText(node, span.literal.text, span.literal.getStart(sf), [true, !last]);
      });
    } else if (ts.isJsxText(node) && jsxTextNeedsTranslation(node.text)) {
      // `pos` includes the leading whitespace, so the line is where the words begin.
      report(node.pos + Math.max(node.text.search(/\S/), 0), node, node.text, RULES.jsxText);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  const violations: GuardViolation[] = [];
  const usedMarkers = new Set<number>();
  const markers = new Map<number, string>();
  source.split('\n').forEach((text, index) => {
    const match = MARKER.exec(text);
    if (match) markers.set(index + 1, match[1].replace(/\*\/\s*}?\s*$/, '').trim());
  });
  for (const { anchors, ...violation } of found) {
    const marker = anchors.find(line => markers.has(line));
    if (marker !== undefined && markers.get(marker)) usedMarkers.add(marker);
    else violations.push(violation);
  }
  for (const [line, reason] of markers) {
    const text = source.split('\n')[line - 1].trim();
    if (!reason) violations.push({ file, line, text, rule: REASON_MISSING });
    else if (!usedMarkers.has(line)) violations.push({ file, line, text, rule: MARKER_STALE });
  }
  return violations.sort((a, b) => a.line - b.line);
}

export function formatViolations(violations: GuardViolation[]): string {
  return violations
    .map(v => `${v.file}:${v.line}  [${v.rule}]  ${JSON.stringify(v.text)}`)
    .join('\n');
}
