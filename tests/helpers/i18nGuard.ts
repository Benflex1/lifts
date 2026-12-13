import ts from 'typescript';

export interface GuardViolation {
  /** Repo-relative path as given to `scanSource`. */
  file: string;
  line: number;
  /** The offending text. */
  text: string;
  rule: string;
}

/** Props whose string values are shown to a person (or read by a screen reader). */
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
];

/** Dialog helpers whose object-literal argument is checked like JSX props. */
export const DIALOG_HELPERS: readonly string[] = ['confirm', 'notify'];

/** Words that need no translation: units and symbols. */
const ALLOWED_WORDS = new Set(['kg', 'lb', 'lbs', 'km', 'mi', 'cm', 'm', 's', 'min', 'h', 'x']);

const MARKER = /i18n-ignore:(.*)$/;

/** True when `text` holds a word that is not a unit or symbol from the allow list. */
export function needsTranslation(text: string): boolean {
  const withoutEntities = text.replace(/&(?:#\d+|#x[\da-f]+|\w+);/gi, ' ');
  return withoutEntities
    .split(/[^\p{L}]+/u)
    .filter(Boolean)
    .some(word => !ALLOWED_WORDS.has(word.toLowerCase()));
}

interface Fragment {
  text: string;
  pos: number;
}

/**
 * The literal text an expression can evaluate to: string literals, the static
 * parts of template literals, both sides of `+`, and the branches of `?:`,
 * `??`, `||` and `&&`. Anything dynamic (identifiers, calls) contributes nothing.
 */
function literalFragments(node: ts.Expression, sf: ts.SourceFile): Fragment[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return [{ text: node.text, pos: node.getStart(sf) }];
  }
  if (ts.isTemplateExpression(node)) {
    return [
      { text: node.head.text, pos: node.getStart(sf) },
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

function calleeName(call: ts.CallExpression): string | null {
  const callee = call.expression;
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return null;
}

/**
 * Finds user-visible text that bypasses the catalog: JSX text with letters,
 * literal values for the guarded props (JSX attributes, and the same names in
 * object literals passed to the dialog helpers), and bare string children.
 * A line ending in `// i18n-ignore: <reason>` is exempt; a marker without a
 * reason is itself a violation.
 */
export function scanSource(file: string, source: string): GuardViolation[] {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const lines = source.split('\n');
  const found: GuardViolation[] = [];

  const lineOf = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
  const report = (pos: number, text: string, rule: string) => {
    found.push({ file, line: lineOf(pos), text: text.trim().replace(/\s+/g, ' '), rule });
  };
  const checkExpression = (expr: ts.Expression, rule: string) => {
    for (const fragment of literalFragments(expr, sf)) {
      if (needsTranslation(fragment.text)) report(fragment.pos, fragment.text, rule);
    }
  };
  const checkProps = (properties: ts.NodeArray<ts.ObjectLiteralElementLike>) => {
    for (const property of properties) {
      if (!ts.isPropertyAssignment(property)) continue;
      const name =
        ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)
          ? property.name.text
          : null;
      if (name && GUARDED_PROPS.includes(name)) {
        checkExpression(property.initializer, `literal ${name} in dialog call`);
      }
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      if (needsTranslation(node.text)) {
        const offset = node.text.search(/\S/);
        // `pos` includes the leading whitespace, so the line is where the words begin.
        report(node.pos + Math.max(offset, 0), node.text, 'JSX text');
      }
    } else if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(sf);
      const init = node.initializer;
      if (init && GUARDED_PROPS.includes(name)) {
        if (ts.isStringLiteral(init)) {
          if (needsTranslation(init.text)) report(init.getStart(sf), init.text, `literal ${name}`);
        } else if (ts.isJsxExpression(init) && init.expression) {
          checkExpression(init.expression, `literal ${name}`);
        }
      }
    } else if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      checkExpression(node.expression, 'JSX text');
    } else if (ts.isCallExpression(node)) {
      const name = calleeName(node);
      const arg = node.arguments[0];
      if (name && DIALOG_HELPERS.includes(name) && arg && ts.isObjectLiteralExpression(arg)) {
        checkProps(arg.properties);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  const reasoned = new Set<number>();
  lines.forEach((text, index) => {
    const match = MARKER.exec(text);
    if (!match) return;
    const reason = match[1].replace(/\*\/\s*}?\s*$/, '').trim();
    if (reason) reasoned.add(index + 1);
    else {
      found.push({
        file,
        line: index + 1,
        text: text.trim(),
        rule: 'i18n-ignore needs a reason',
      });
    }
  });
  return found
    .filter(v => v.rule === 'i18n-ignore needs a reason' || !reasoned.has(v.line))
    .sort((a, b) => a.line - b.line);
}

export function formatViolations(violations: GuardViolation[]): string {
  return violations
    .map(v => `${v.file}:${v.line}  [${v.rule}]  ${JSON.stringify(v.text)}`)
    .join('\n');
}
