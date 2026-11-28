"""End-to-end API checks against a running server.

Run:  .venv\Scripts\python.exe tests\test_api_flows.py
Env:  STOKKU_API (default http://127.0.0.1:8010)
"""

from __future__ import annotations

import os
import sys
import uuid
from datetime import datetime, timedelta, timezone

import httpx

API = os.environ.get("STOKKU_API", "http://127.0.0.1:8010")
PASSWORD = os.environ.get("STOKKU_PASSWORD", "stokku2026")
EMAILS = {
    "ADMIN": "rina@stokku.id",
    "WAREHOUSE": "budi@stokku.id",
    "SALES": "sari@stokku.id",
}

passed: list[str] = []
failed: list[str] = []


def check(name: str, condition: bool, detail: str = "") -> None:
    if condition:
        passed.append(name)
        print(f"PASS  {name}" + (f" — {detail}" if detail else ""))
    else:
        failed.append(name)
        print(f"FAIL  {name}" + (f" — {detail}" if detail else ""))


def login(client: httpx.Client, role: str) -> dict:
    response = client.post(
        f"{API}/api/v1/auth/login",
        json={"email": EMAILS[role], "password": PASSWORD},
    )
    response.raise_for_status()
    return response.json()


def headers(token: dict) -> dict:
    return {"Authorization": f"Bearer {token['access_token']}"}


def now_iso(days_ago: int = 0) -> str:
    moment = datetime.now(timezone.utc) - timedelta(days=days_ago)
    return moment.isoformat()


def main() -> int:
    with httpx.Client(timeout=30.0) as client:
        tokens = {role: login(client, role) for role in EMAILS}
        admin = headers(tokens["ADMIN"])
        warehouse = headers(tokens["WAREHOUSE"])
        sales = headers(tokens["SALES"])

        # ---- auth ----
        check("login returns access + refresh", bool(tokens["ADMIN"]["refresh_token"]))
        me = client.get(f"{API}/api/v1/auth/me", headers=admin)
        check("auth/me returns the admin", me.status_code == 200 and me.json()["role"] == "ADMIN")
        bad = client.post(
            f"{API}/api/v1/auth/login",
            json={"email": EMAILS["ADMIN"], "password": "wrong-password"},
        )
        check("wrong password is rejected", bad.status_code == 401)
        no_token = client.get(f"{API}/api/v1/products")
        check("products require a token", no_token.status_code == 401)

        # refresh rotation
        refreshed = client.post(
            f"{API}/api/v1/auth/refresh",
            json={"refresh_token": tokens["ADMIN"]["refresh_token"]},
        )
        check(
            "refresh rotates the token pair",
            refreshed.status_code == 200
            and refreshed.json()["refresh_token"] != tokens["ADMIN"]["refresh_token"],
        )
        reuse = client.post(
            f"{API}/api/v1/auth/refresh",
            json={"refresh_token": tokens["ADMIN"]["refresh_token"]},
        )
        check("used refresh token cannot be replayed", reuse.status_code != 200)
        # re-login because the old refresh token is now rotated
        tokens["ADMIN"] = login(client, "ADMIN")
        admin = headers(tokens["ADMIN"])

        # ---- seed integrity ----
        products = client.get(f"{API}/api/v1/products", headers=admin).json()
        active = [p for p in products if p["active"]]
        check("17 active SKUs", len(active) == 17, f"found {len(active)}")
        units = sum(p["stock"] for p in active)
        check("519 active units", units == 519, f"found {units}")
        modal = sum(float(p["costPrice"]) * p["stock"] for p in active)
        check("modal value Rp 8.718.700", abs(modal - 8718700) < 0.01, f"found {modal}")

        # ---- stock out: oversell rejected ----
        target = next(p for p in products if p["sku"] == "ATK-001")
        stock_before = target["stock"]
        cost_before = float(target["costPrice"])

        oversell = client.post(
            f"{API}/api/v1/transactions/stock-out",
            headers=sales,
            json={
                "productId": target["id"],
                "qty": stock_before + 1,
                "unitInvoicePrice": 62500,
                "refNumber": "INV-TEST-OVER",
                "notes": "uji oversell",
                "transactionDate": now_iso(),
            },
        )
        check("oversell is rejected (409)", oversell.status_code == 409, oversell.text[:120])
        unchanged = client.get(f"{API}/api/v1/products/{target['id']}", headers=admin).json()
        check("stock unchanged after rejected oversell", unchanged["stock"] == stock_before)

        # ---- stock out: happy path ----
        out = client.post(
            f"{API}/api/v1/transactions/stock-out",
            headers=sales,
            json={
                "productId": target["id"],
                "qty": 2,
                "unitInvoicePrice": 60000,
                "refNumber": "INV-TEST-OK",
                "notes": "uji stok keluar",
                "transactionDate": now_iso(),
            },
        )
        check("stock-out created (201)", out.status_code == 201, out.text[:160])
        out_body = out.json()
        expected_cogs = 2 * cost_before
        expected_invoice = 2 * 60000
        check("snapshot cost = master cost", float(out_body["unitCostSnapshot"]) == cost_before)
        check("total HPP computed", float(out_body["totalCostAmount"]) == expected_cogs)
        check("total invoice computed", float(out_body["totalInvoiceAmount"]) == expected_invoice)
        check(
            "realized profit = invoice - HPP",
            float(out_body["realizedProfit"]) == expected_invoice - expected_cogs,
        )
        after_out = client.get(f"{API}/api/v1/products/{target['id']}", headers=admin).json()
        check("stock decremented by 2", after_out["stock"] == stock_before - 2)

        # ---- stock in: does not touch master cost unless asked ----
        stock_in = client.post(
            f"{API}/api/v1/transactions/stock-in",
            headers=warehouse,
            json={
                "productId": target["id"],
                "qty": 5,
                "unitCost": 20000,
                "refNumber": "PO-TEST-1",
                "notes": "uji stok masuk",
                "transactionDate": now_iso(),
                "updateMasterCost": False,
            },
        )
        check("stock-in created (201)", stock_in.status_code == 201, stock_in.text[:160])
        in_body = stock_in.json()
        check("stock-in snapshot is the purchase price", float(in_body["unitCostSnapshot"]) == 20000)
        after_in = client.get(f"{API}/api/v1/products/{target['id']}", headers=admin).json()
        check("stock increased by 5", after_in["stock"] == stock_before - 2 + 5)
        check(
            "master cost unchanged without the checkbox",
            float(after_in["costPrice"]) == cost_before,
        )

        # ---- snapshot immutability ----
        old_out = client.get(
            f"{API}/api/v1/transactions/{out_body['id']}", headers=admin
        ).json()
        check(
            "old OUT keeps its HPP snapshot after master cost change",
            float(old_out["unitCostSnapshot"]) == cost_before,
        )

        # ---- stock in with master cost update ----
        stock_in2 = client.post(
            f"{API}/api/v1/transactions/stock-in",
            headers=warehouse,
            json={
                "productId": target["id"],
                "qty": 1,
                "unitCost": 51000,
                "refNumber": "PO-TEST-2",
                "notes": "uji update modal",
                "transactionDate": now_iso(),
                "updateMasterCost": True,
            },
        )
        check("stock-in with master update (201)", stock_in2.status_code == 201)
        after_update = client.get(f"{API}/api/v1/products/{target['id']}", headers=admin).json()
        check("master cost updated on request", float(after_update["costPrice"]) == 51000)
        old_out2 = client.get(
            f"{API}/api/v1/transactions/{out_body['id']}", headers=admin
        ).json()
        check(
            "previous OUT snapshot still untouched",
            float(old_out2["unitCostSnapshot"]) == cost_before,
        )

        # ---- RBAC ----
        rbac_sales_in = client.post(
            f"{API}/api/v1/transactions/stock-in",
            headers=sales,
            json={
                "productId": target["id"],
                "qty": 1,
                "unitCost": 1,
                "refNumber": "PO-RBAC",
                "notes": "",
                "transactionDate": now_iso(),
                "updateMasterCost": False,
            },
        )
        check("sales cannot stock-in (403)", rbac_sales_in.status_code == 403)

        rbac_wh_out = client.post(
            f"{API}/api/v1/transactions/stock-out",
            headers=warehouse,
            json={
                "productId": target["id"],
                "qty": 1,
                "unitInvoicePrice": 1,
                "refNumber": "INV-RBAC",
                "notes": "",
                "transactionDate": now_iso(),
            },
        )
        check("warehouse cannot stock-out (403)", rbac_wh_out.status_code == 403)

        rbac_sales_archive = client.delete(
            f"{API}/api/v1/products/{target['id']}", headers=sales
        )
        check("sales cannot archive a product (403)", rbac_sales_archive.status_code == 403)

        rbac_wh_users = client.get(f"{API}/api/v1/users", headers=warehouse)
        check(
            "warehouse can read team list",
            rbac_wh_users.status_code == 200,
        )
        rbac_sales_create_user = client.post(
            f"{API}/api/v1/users",
            headers=sales,
            json={"name": "X", "email": "x@stokku.id", "role": "SALES"},
        )
        check("sales cannot invite users (403)", rbac_sales_create_user.status_code == 403)

        # ---- product CRUD ----
        categories = client.get(f"{API}/api/v1/categories", headers=admin).json()
        created = client.post(
            f"{API}/api/v1/products",
            headers=warehouse,
            json={
                "sku": "TST-001",
                "name": "Produk uji otomatis",
                "categoryId": categories[0]["id"],
                "unit": "pcs",
                "stock": 7,
                "minStock": 3,
                "costPrice": 1000,
                "sellingPrice": 1500,
            },
        )
        check("product created (201)", created.status_code == 201, created.text[:160])
        new_product = created.json()
        check("opening stock recorded", new_product["stock"] == 7)

        duplicate = client.post(
            f"{API}/api/v1/products",
            headers=warehouse,
            json={
                "sku": "TST-001",
                "name": "Duplikat",
                "categoryId": categories[0]["id"],
                "unit": "pcs",
                "stock": 1,
                "minStock": 1,
                "costPrice": 1,
                "sellingPrice": 1,
            },
        )
        check("duplicate SKU rejected (409)", duplicate.status_code == 409)

        archived = client.delete(
            f"{API}/api/v1/products/{new_product['id']}", headers=admin
        )
        check("archive works", archived.status_code == 200 and not archived.json()["active"])
        restored = client.post(
            f"{API}/api/v1/products/{new_product['id']}/restore", headers=admin
        )
        check("restore works", restored.status_code == 200 and restored.json()["active"])

        # ---- transactions listing filters ----
        listing = client.get(
            f"{API}/api/v1/transactions?type=OUT&limit=500", headers=admin
        ).json()
        check(
            "type filter returns only OUT rows",
            all(item["type"] == "OUT" for item in listing["items"]),
        )
        check(
            "summary reconciles invoice - HPP = profit",
            abs(
                float(listing["summary"]["revenue"])
                - float(listing["summary"]["cogs"])
                - float(listing["summary"]["profit"])
            )
            < 0.01,
        )
        searched = client.get(
            f"{API}/api/v1/transactions?search=INV-TEST-OK", headers=admin
        ).json()
        check("search finds the test invoice", searched["total"] == 1)

        # ---- dashboard ----
        dash = client.get(f"{API}/api/v1/dashboard/summary", headers=sales)
        check("dashboard available to sales", dash.status_code == 200)
        dash_body = dash.json()
        check("dashboard inventory block present", "skuCount" in dash_body["inventory"])
        check("dashboard sales block present", "profit" in dash_body["sales"])

        # ---- validation ----
        zero_qty = client.post(
            f"{API}/api/v1/transactions/stock-out",
            headers=sales,
            json={
                "productId": target["id"],
                "qty": 0,
                "unitInvoicePrice": 100,
                "refNumber": "INV-Q0",
                "notes": "",
                "transactionDate": now_iso(),
            },
        )
        check("qty 0 rejected (422)", zero_qty.status_code == 422)

        negative_price = client.post(
            f"{API}/api/v1/transactions/stock-in",
            headers=warehouse,
            json={
                "productId": target["id"],
                "qty": 1,
                "unitCost": -5,
                "refNumber": "PO-NEG",
                "notes": "",
                "transactionDate": now_iso(),
                "updateMasterCost": False,
            },
        )
        check("negative cost rejected (422)", negative_price.status_code == 422)

        blank_ref = client.post(
            f"{API}/api/v1/transactions/stock-out",
            headers=sales,
            json={
                "productId": target["id"],
                "qty": 1,
                "unitInvoicePrice": 100,
                "refNumber": "   ",
                "notes": "",
                "transactionDate": now_iso(),
            },
        )
        check("blank reference rejected (422)", blank_ref.status_code == 422)

        missing = client.get(
            f"{API}/api/v1/products/{uuid.uuid4()}", headers=admin
        )
        check("unknown product is 404", missing.status_code == 404)

        # ---- cleanup the rows this run created ----
        print("\nNote: test rows (TST-001, INV-TEST-*, PO-TEST-*) stay in the DB;")
        print("      drop and re-seed with `docker compose down -v` to reset.")

    print(f"\n{len(passed)} passed, {len(failed)} failed")
    for name in failed:
        print(f"  FAILED: {name}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
