// ESLint flat config (eslint.config.ts) that reports train wrecks: a method called on the result
// of a call on the result of another call, as in order.customer().address().city(). It uses the
// core rule no-restricted-syntax with an esquery selector, so it reads syntax only. It cannot tell
// a chain that walks into other objects from a builder that returns itself, and it does not see
// property chains such as order.customer.address.city.
import type { Linter } from "eslint";

const TRAIN_WRECK = [
  "CallExpression",
  "[callee.type='MemberExpression']",
  "[callee.object.type='CallExpression']",
  "[callee.object.callee.type='MemberExpression']",
  "[callee.object.callee.object.type='CallExpression']",
].join("");

export const demeter: Linter.Config[] = [
  {
    files: ["src/**/*.ts"],
    ignores: ["src/**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: TRAIN_WRECK,
          message:
            "Law of Demeter: this reaches through two returned objects. Ask the object you hold for what you need.",
        },
      ],
    },
  },
];
