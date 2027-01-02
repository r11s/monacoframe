// engine.mjs: asks the browser (Chromium, through Playwright) if it knows a CSS property with its value, a selector
// or the head of an at-rule. The browser is the judge, so a typo like "colr" or "#zz" is found without a list of names.
// Without Playwright and its browser there is no engine (openEngine gives null) and these questions stay unasked.

// Runs inside the page: the indexes of the declarations and of the rules that the browser does not accept.
function askBrowser(input) {
  const badDecls = [];
  for (let index = 0; index < input.decls.length; index++) {
    const decl = input.decls[index];
    if (!CSS.supports(decl.prop, decl.value)) badDecls.push(index);
  }
  const sheet = new CSSStyleSheet();
  const badRules = [];
  for (let index = 0; index < input.rules.length; index++) {
    const head = input.rules[index];
    try {
      sheet.insertRule(`${head} {}`, 0);
    } catch (error) {
      badRules.push(index);
    }
  }
  return { badDecls, badRules };
}

function withoutImportant(value) {
  return value.replace(/\s*!important\s*$/i, "");
}

// An engine { ask(decls, rules), close() } or null when Playwright or its browser is not there.
export async function openEngine() {
  let chromium = null;
  try {
    ({ chromium } = await import("playwright"));
  } catch (error) {
    return null;
  }
  let browser = null;
  try {
    browser = await chromium.launch();
  } catch (error) {
    return null;
  }
  const page = await browser.newPage();
  await page.setContent("<html><body></body></html>");
  return {
    // decls: { prop, value }, rules: { text }. Returns the indexes that the browser does not accept.
    async ask(decls, rules) {
      const input = { decls: [], rules: [] };
      for (const decl of decls) input.decls.push({ prop: decl.prop, value: withoutImportant(decl.value) });
      for (const rule of rules) input.rules.push(rule.text);
      return page.evaluate(askBrowser, input);
    },
    async close() {
      await browser.close();
    },
  };
}
