#!/usr/bin/env node

/**
 * Checks the locales in src/i18n/locales against en.json (the source language): no locale
 * may have a key that en.json lacks, no translation may be empty, and each translation must
 * use the same {{placeholders}} as the English text.
 *
 * Texts are written in English first and translated into the other languages in one pass
 * once the app is done, so a key that a locale lacks is only counted: the app shows the
 * English text for it. With --strict every key must be translated in every locale.
 *
 * Run: npm run i18n:check, or npm run i18n:check:strict for the final translation pass.
 */

const fs = require('fs');
const path = require('path');

const localesDir = path.join(__dirname, '..', 'src', 'i18n', 'locales');
const SOURCE = 'en.json';
const STRICT = process.argv.includes('--strict');

function flatten(object, prefix = '') {
  return Object.entries(object).flatMap(([key, value]) =>
    value !== null && typeof value === 'object'
      ? flatten(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, String(value)]]
  );
}

function load(file) {
  const json = JSON.parse(fs.readFileSync(path.join(localesDir, file), 'utf8'));
  return new Map(flatten(json));
}

function placeholders(text) {
  return [...text.matchAll(/{{\s*(\w+)\s*}}/g)]
    .map((match) => match[1])
    .sort()
    .join(', ');
}

const source = load(SOURCE);
const problems = [];
// Each untranslated key with the languages it is missing from.
const untranslated = new Map();
const locales = fs.readdirSync(localesDir).filter((name) => name.endsWith('.json') && name !== SOURCE);

for (const file of locales) {
  const locale = load(file);
  const language = path.basename(file, '.json');

  for (const [key, text] of source) {
    const translation = locale.get(key);
    if (translation === undefined) {
      untranslated.set(key, [...(untranslated.get(key) ?? []), language]);
    } else if (translation.trim() === '') {
      problems.push(`${file}: empty "${key}"`);
    } else if (placeholders(translation) !== placeholders(text)) {
      problems.push(
        `${file}: "${key}" must use the same placeholders as ${SOURCE} (${placeholders(text) || 'none'})`
      );
    }
  }

  for (const key of locale.keys()) {
    if (!source.has(key)) problems.push(`${file}: "${key}" is not in ${SOURCE}`);
  }
}

if (STRICT) {
  problems.push(
    ...[...untranslated].map(([key, languages]) => `"${key}" is not translated into ${languages.join(', ')}`)
  );
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}

if (untranslated.size === 0) {
  console.log(`All ${locales.length} locales match ${SOURCE} (${source.size} keys).`);
} else {
  console.log(
    `The ${locales.length} locales agree with ${SOURCE} (${source.size} keys). ` +
      `${untranslated.size} key(s) wait for the final translation pass: npm run i18n:check:strict lists them.`
  );
}
