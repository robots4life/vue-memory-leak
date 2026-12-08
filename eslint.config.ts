import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"
import prettier from "eslint-config-prettier/flat"
import vue from "eslint-plugin-vue"
import ts from "typescript-eslint"

export default defineConfig(
  globalIgnores(["dist/**"]),
  js.configs.recommended,
  ts.configs.recommended,
  vue.configs["flat/recommended"],
  { files: ["**/*.vue"], languageOptions: { parserOptions: { parser: ts.parser } } },
  prettier,
)
