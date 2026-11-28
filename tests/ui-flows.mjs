// UI write-path check: drives the real Next.js app against the live FastAPI API.
// Proves that forms reach Postgres through the async store, not localStorage.
//
// Run: node tests/ui-flows.mjs

import { Browser } from "file:///C:/Users/ASUS/.agents/skills/design-taste-frontend/scripts/lib/cdp.mjs";

const BASE = "http://localhost:3000";
const passed = [];
const failed = [];

const check = (name, condition, detail = "") => {
  const line = (condition ? "PASS  " : "FAIL  ") + name + (detail ? ` — ${detail}` : "");
  console.log(line);
  (condition ? passed : failed).push(name);
};

const browser = await Browser.launch();
const page = await browser.newPage({ width: 1440, height: 900 });

const waitFor = async (expression, timeoutMs = 20000) => {
  const started = Date.now();
  // Parentheses guard against automatic semicolon insertion: a multi-line
  // expression after a bare `return` would return undefined instead.
  const probe = `(() => { try { return (${expression}); } catch { return null; } })()`;
  while (Date.now() - started < timeoutMs) {
    const value = await page.eval(probe);
    // null/undefined means "not ready yet"; a legitimate 0 or "" is a result.
    if (value !== null && value !== undefined && value !== false) return value;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
};

const text = () => page.eval("document.body.innerText");

try {
  // ---- 1. demo login via query parameter ----
  await page.goto(`${BASE}/masuk?demo=admin`, { settleMs: 4000 });
  const landed = await waitFor("location.pathname === '/ringkasan'", 25000);
  check("demo link signs in and redirects to /ringkasan", Boolean(landed), await page.eval("location.pathname"));

  const kpisReady = await waitFor(
    "document.body.innerText.includes('Nilai modal') && document.body.innerText.includes('SKU aktif')",
    25000,
  );
  const dashboardReady = await text();
  check("dashboard renders live KPI labels", Boolean(kpisReady), dashboardReady.slice(0, 60));
  check("no connection-error banner", !dashboardReady.includes("Data belum tersinkron"));

  // ---- 2. product creation reaches the database ----
  await page.goto(`${BASE}/produk?demo=admin`, { settleMs: 4000 });
  await waitFor("document.querySelectorAll('.product-table tbody tr').length > 0", 25000);
  const rowsBefore = await page.eval("document.querySelectorAll('.product-table tbody tr').length");
  check("product table is populated", rowsBefore > 0, `${rowsBefore} rows`);

  await page.eval(`
    (() => {
      const button = [...document.querySelectorAll('button')]
        .find((el) => el.textContent.trim().includes('Tambah produk'));
      button?.click();
    })()
  `);
  await waitFor("Boolean(document.querySelector('#product-name'))", 10000);

  const sku = `UITEST-${Date.now().toString().slice(-6)}`;
  const fill = (selector, value) =>
    page.eval(`
      (() => {
        const input = document.querySelector('${selector}');
        if (!input) return false;
        const setter = Object.getOwnPropertyDescriptor(
          input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
          'value'
        ).set;
        setter.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()
    `);

  await fill("#product-sku", sku);
  await fill("#product-name", "Produk uji UI");
  await fill("#product-stock", "4");
  await fill("#product-min-stock", "2");
  await fill("#product-cost", "10000");
  await fill("#product-selling", "15000");

  await page.eval(`
    (() => {
      const button = [...document.querySelectorAll('button')]
        .find((el) => el.textContent.trim() === 'Simpan produk');
      button?.click();
    })()
  `);

  const created = await waitFor(
    `[...document.querySelectorAll('.product-table tbody tr')]
      .some((row) => row.innerText.includes(${JSON.stringify(sku)}))`,
    25000,
  );
  check("new product appears in the table after save", Boolean(created), sku);

  const rowsAfter = await page.eval("document.querySelectorAll('.product-table tbody tr').length");
  check("row count reflects the new product", rowsAfter >= rowsBefore, `${rowsBefore} → ${rowsAfter}`);

  // Confirm it truly landed in Postgres, not in localStorage.
  const stored = await page.eval("Object.keys(localStorage).join(',')");
  check("no demo dataset is kept in localStorage", !stored.includes("stokku-pro:data"), stored || "empty");

  // ---- 3. stock-out through the sheet updates stock ----
  await page.goto(`${BASE}/mutasi?demo=admin`, { settleMs: 4000 });
  await waitFor("document.querySelectorAll('.trx-table tbody tr').length > 0", 25000);
  const trxBefore = await page.eval("document.querySelectorAll('.trx-table tbody tr').length");
  check("transaction ledger is populated", trxBefore > 0, `${trxBefore} rows`);

  await page.eval(`
    (() => {
      const button = [...document.querySelectorAll('button')]
        .find((el) => el.textContent.trim() === 'Stok keluar');
      button?.click();
    })()
  `);
  await waitFor("Boolean(document.querySelector('#movement-qty'))", 10000);

  const productOptions = await page.eval(`
    JSON.stringify([...document.querySelectorAll('#movement-product option')]
      .map((option) => ({ value: option.value, text: option.textContent }))
      .filter((option) => option.value))
  `);
  const options = JSON.parse(productOptions);
  const target = options.find((option) => option.text.includes(sku));
  check("the newly created product is selectable for stock-out", Boolean(target), sku);

  if (target) {
    await page.eval(`
      (() => {
        const select = document.querySelector('#movement-product');
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        setter.call(select, ${JSON.stringify(target.value)});
        select.dispatchEvent(new Event('change', { bubbles: true }));
      })()
    `);
    await fill("#movement-qty", "1");
    await fill("#movement-ref", "INV-UITEST");
    await fill("#movement-notes", "uji UI");

    const preview = await waitFor(
      "document.querySelector('.movement-preview')?.innerText.includes('HPP snapshot')",
      10000,
    );
    check("live preview shows the HPP snapshot", Boolean(preview));

    await page.eval(`
      (() => {
        const button = [...document.querySelectorAll('button')]
          .find((el) => el.textContent.trim() === 'Simpan stok keluar');
        button?.click();
      })()
    `);

    const recorded = await waitFor(
      "document.querySelector('.trx-table')?.innerText.includes('INV-UITEST')",
      25000,
    );
    check("stock-out is written and shows in the ledger", Boolean(recorded));

    await page.goto(`${BASE}/produk?demo=admin`, { settleMs: 4000 });
    // The stock column renders "4 pcs" inside .cell-number, with min-stock on
    // the subline — so read the first number only.
    const stockNow = await waitFor(`
      (() => {
        const rows = [...document.querySelectorAll('.product-table tbody tr')];
        const row = rows.find((element) => element.innerText.includes(${JSON.stringify(sku)}));
        if (!row) return null;
        const cell = row.querySelector('.col-stock .cell-number');
        if (!cell) return null;
        const match = cell.textContent.match(/(\\d+)/);
        return match ? Number(match[1]) : null;
      })()
    `, 25000);
    check("stock went 4 → 3 in the master list", stockNow === 3, `read ${stockNow}`);
  }

  // ---- 4. RBAC in the UI (header actions, not the filter tabs) ----
  const headerActions = () =>
    page.eval(
      "JSON.stringify([...document.querySelectorAll('.page-header-actions button')].map((el) => el.textContent.trim()))",
    );

  await page.goto(`${BASE}/mutasi?demo=gudang`, { settleMs: 4000 });
  await waitFor("document.querySelectorAll('.trx-table tbody tr').length > 0", 25000);
  const warehouseButtons = await headerActions();
  check("warehouse sees Stok masuk", warehouseButtons.includes("Stok masuk"));
  check("warehouse does not see Stok keluar", !warehouseButtons.includes("Stok keluar"), warehouseButtons);
  check("warehouse cannot export CSV", !warehouseButtons.includes("Ekspor CSV"));

  await page.goto(`${BASE}/mutasi?demo=sales`, { settleMs: 4000 });
  await waitFor("document.querySelectorAll('.trx-table tbody tr').length > 0", 25000);
  const salesButtons = await headerActions();
  check("sales sees Stok keluar", salesButtons.includes("Stok keluar"));
  check("sales does not see Stok masuk", !salesButtons.includes("Stok masuk"), salesButtons);
  check("sales can export CSV", salesButtons.includes("Ekspor CSV"));

  // ---- 5. reload keeps the session ----
  await page.goto(`${BASE}/ringkasan?demo=admin`, { settleMs: 3000 });
  await page.goto(`${BASE}/ringkasan`, { settleMs: 4000 });
  const persisted = await waitFor("location.pathname === '/ringkasan'", 20000);
  check("session survives navigation without the demo parameter", Boolean(persisted), await page.eval("location.pathname"));
} catch (error) {
  check("run completed without an exception", false, String(error));
} finally {
  await page.screenshot({ path: ".taste-skill/ui-flows-last.jpg" });
  await browser.close();
}

console.log(`\n${passed.length} passed, ${failed.length} failed`);
if (failed.length) {
  console.log("Failed checks:");
  failed.forEach((name) => console.log("  - " + name));
}
process.exit(failed.length ? 1 : 0);
