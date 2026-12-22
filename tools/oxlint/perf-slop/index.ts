import { defineRule, eslintCompatPlugin } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

function isLoopNode(node: ESTree.Node): boolean {
  return (
    node.type === "ForStatement" ||
    node.type === "ForOfStatement" ||
    node.type === "ForInStatement" ||
    node.type === "WhileStatement" ||
    node.type === "DoWhileStatement"
  );
}

function insideLoop(node: ESTree.Node): boolean {
  let parent = node.parent;
  while (parent !== null) {
    if (
      parent.type === "FunctionDeclaration" ||
      parent.type === "FunctionExpression" ||
      parent.type === "ArrowFunctionExpression"
    ) {
      return false;
    }
    if (isLoopNode(parent)) {
      return true;
    }
    parent = parent.parent;
  }
  return false;
}

function insideLoopOrIterationCallback(node: ESTree.Node): boolean {
  let parent = node.parent;
  while (parent !== null) {
    if (isLoopNode(parent)) {
      return true;
    }
    if (parent.type === "ArrowFunctionExpression" || parent.type === "FunctionExpression") {
      const owner = parent.parent;
      if (
        owner?.type === "CallExpression" &&
        owner.callee.type === "MemberExpression" &&
        owner.callee.property.type === "Identifier" &&
        ["map", "filter", "forEach", "flatMap", "reduce", "reduceRight"].includes(
          owner.callee.property.name,
        )
      ) {
        return true;
      }
      return false;
    }
    if (parent.type === "FunctionDeclaration") {
      return false;
    }
    parent = parent.parent;
  }
  return false;
}

function insideEventListener(node: ESTree.Node): boolean {
  let parent = node.parent;
  while (parent !== null) {
    if (parent.type === "ArrowFunctionExpression" || parent.type === "FunctionExpression") {
      const owner = parent.parent;
      if (
        owner?.type === "CallExpression" &&
        owner.callee.type === "MemberExpression" &&
        owner.callee.property.type === "Identifier" &&
        owner.callee.property.name === "addEventListener" &&
        owner.arguments[1] === parent
      ) {
        return true;
      }
    }
    parent = parent.parent;
  }
  return false;
}

function methodCallName(node: ESTree.CallExpression): string | null {
  if (
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.property.type === "Identifier"
  ) {
    return node.callee.property.name;
  }
  return null;
}

function memberObject(node: ESTree.CallExpression): ESTree.Expression | null {
  if (node.callee.type === "MemberExpression") {
    return node.callee.object;
  }
  return null;
}

function usesOnlyFirstParam(arg: ESTree.Node | undefined): boolean {
  if (!arg) {
    return false;
  }
  if (arg.type === "ArrowFunctionExpression" || arg.type === "FunctionExpression") {
    return arg.params.length <= 1;
  }
  return false;
}

const noSortBeforeFilter = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description: "Filter collections before sorting instead of sorting discarded elements.",
    },
    messages: {
      sortBeforeFilter:
        "Filter before calling `{{sortMethod}}()` so discarded elements are not sorted.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (methodCallName(node) !== "filter" || !usesOnlyFirstParam(node.arguments[0])) {
          return;
        }
        let target = memberObject(node);
        if (target?.type === "CallExpression" && methodCallName(target) === "map") {
          target = memberObject(target);
        }
        if (target?.type !== "CallExpression") {
          return;
        }
        const sortMethod = methodCallName(target);
        if (sortMethod === "sort" || sortMethod === "toSorted") {
          context.report({
            node,
            messageId: "sortBeforeFilter",
            data: { sortMethod },
          });
        }
      },
    };
  },
});

function spreadReferencesIdentifier(
  arrayExpr: ESTree.ArrayExpression,
  identifierName: string,
): boolean {
  for (const element of arrayExpr.elements) {
    if (element?.type !== "SpreadElement") {
      continue;
    }
    const arg = element.argument;
    if (arg.type === "Identifier" && arg.name === identifierName) {
      return true;
    }
  }
  return false;
}

function spreadReadsMapGet(arrayExpr: ESTree.ArrayExpression, mapName: string): boolean {
  for (const element of arrayExpr.elements) {
    if (element?.type !== "SpreadElement") {
      continue;
    }
    let arg: ESTree.Expression = element.argument;
    if (arg.type === "LogicalExpression" && (arg.operator === "??" || arg.operator === "||")) {
      arg = arg.left;
    }
    if (
      arg.type === "CallExpression" &&
      methodCallName(arg) === "get" &&
      arg.callee.type === "MemberExpression" &&
      arg.callee.object.type === "Identifier" &&
      arg.callee.object.name === mapName
    ) {
      return true;
    }
  }
  return false;
}

const noLoopAccumulatorCopy = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow spreading a growing array or Map entry into a new array on every loop iteration.",
    },
    messages: {
      loopCopy:
        "Avoid copying a growing array with spread inside a loop; push into a mutable array to avoid quadratic copying.",
    },
  },
  createOnce(context) {
    return {
      AssignmentExpression(node) {
        if (
          node.operator !== "=" ||
          node.left.type !== "Identifier" ||
          node.right.type !== "ArrayExpression" ||
          !insideLoop(node)
        ) {
          return;
        }
        if (spreadReferencesIdentifier(node.right, node.left.name)) {
          context.report({ node, messageId: "loopCopy" });
        }
      },
      CallExpression(node) {
        if (
          methodCallName(node) !== "set" ||
          node.callee.type !== "MemberExpression" ||
          node.callee.object.type !== "Identifier" ||
          node.arguments.length < 2 ||
          !insideLoop(node)
        ) {
          return;
        }
        const valueArg = node.arguments[1];
        if (
          valueArg?.type === "ArrayExpression" &&
          spreadReadsMapGet(valueArg, node.callee.object.name)
        ) {
          context.report({ node, messageId: "loopCopy" });
        }
      },
    };
  },
});

const noQuerySelectorAllInEventListener = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Avoid scanning the DOM with querySelectorAll inside event listener callbacks; inspect event.target directly.",
    },
    messages: {
      scanInListener:
        "Avoid `querySelectorAll()` inside an event listener; match `event.target` in O(1) instead of scanning the DOM on every event.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (methodCallName(node) === "querySelectorAll" && insideEventListener(node)) {
          context.report({ node, messageId: "scanInListener" });
        }
      },
    };
  },
});

const noSpreadSearchInLoop = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow spreading a collection into an array just to search it with find/some/includes inside a loop.",
    },
    messages: {
      spreadSearch:
        "Avoid `[...collection].{{method}}()` inside a loop (O(N^2)); index into a Map or Set once before the loop.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const method = methodCallName(node);
        if (method !== "find" && method !== "some" && method !== "includes") {
          return;
        }
        const target = memberObject(node);
        if (
          target?.type !== "ArrayExpression" ||
          target.elements.length !== 1 ||
          target.elements[0]?.type !== "SpreadElement" ||
          !insideLoopOrIterationCallback(node)
        ) {
          return;
        }
        context.report({ node, messageId: "spreadSearch", data: { method } });
      },
    };
  },
});

const intlFormatters = new Set([
  "DateTimeFormat",
  "NumberFormat",
  "Collator",
  "RelativeTimeFormat",
  "ListFormat",
  "PluralRules",
]);

const noIntlConstructorInLoop = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Avoid constructing Intl formatters inside loops or per-item callbacks; reuse or cache the formatter.",
    },
    messages: {
      intlInLoop:
        "Avoid `new Intl.{{name}}()` inside a loop or iteration callback; construct or cache the formatter once outside the loop.",
    },
  },
  createOnce(context) {
    return {
      NewExpression(node) {
        if (
          node.callee.type === "MemberExpression" &&
          !node.callee.computed &&
          node.callee.object.type === "Identifier" &&
          node.callee.object.name === "Intl" &&
          node.callee.property.type === "Identifier" &&
          intlFormatters.has(node.callee.property.name) &&
          insideLoopOrIterationCallback(node)
        ) {
          context.report({
            node,
            messageId: "intlInLoop",
            data: { name: node.callee.property.name },
          });
        }
      },
    };
  },
});

export default eslintCompatPlugin({
  meta: { name: "perf-slop" },
  rules: {
    "no-sort-before-filter": noSortBeforeFilter,
    "no-loop-accumulator-copy": noLoopAccumulatorCopy,
    "no-query-selector-all-in-event-listener": noQuerySelectorAllInEventListener,
    "no-spread-search-in-loop": noSpreadSearchInLoop,
    "no-intl-constructor-in-loop": noIntlConstructorInLoop,
  },
});
