"""Concurrency proof: N simultaneous stock-outs must never oversell.

Run:  .venv\\Scripts\\python.exe tests\\test_concurrency.py
Env:  STOKKU_API (default http://127.0.0.1:8010)
"""

from __future__ import annotations

import asyncio
import os
import sys
from datetime import datetime, timezone

import httpx

API = os.environ.get("STOKKU_API", "http://127.0.0.1:8010")
PASSWORD = "stokku2026"
SALES_EMAIL = "sari@stokku.id"
ADMIN_EMAIL = "rina@stokku.id"


async def main() -> int:
    async with httpx.AsyncClient(timeout=60.0) as client:
        sales = (
            await client.post(
                f"{API}/api/v1/auth/login",
                json={"email": SALES_EMAIL, "password": PASSWORD},
            )
        ).json()
        admin = (
            await client.post(
                f"{API}/api/v1/auth/login",
                json={"email": ADMIN_EMAIL, "password": PASSWORD},
            )
        ).json()
        sales_h = {"Authorization": f"Bearer {sales['access_token']}"}
        admin_h = {"Authorization": f"Bearer {admin['access_token']}"}

        products = (
            await client.get(f"{API}/api/v1/products", headers=admin_h)
        ).json()
        # Pick a product with a small-but-nonzero stock so contention is real.
        target = max(
            (p for p in products if p["active"] and p["stock"] > 0),
            key=lambda p: (p["stock"] <= 20, -p["stock"]),
        )
        stock = target["stock"]
        print(f"Target {target['sku']}: stock={stock}")

        # Fire one more request than there is stock, all at once.
        attempts = stock + 1
        stamp = datetime.now(timezone.utc).isoformat()

        async def take(index: int) -> tuple[int, str]:
            response = await client.post(
                f"{API}/api/v1/transactions/stock-out",
                headers=sales_h,
                json={
                    "productId": target["id"],
                    "qty": 1,
                    "unitInvoicePrice": 1000,
                    "refNumber": f"INV-CONC-{index}",
                    "notes": "uji konkurensi",
                    "transactionDate": stamp,
                },
            )
            return response.status_code, response.text[:80]

        results = await asyncio.gather(*(take(i) for i in range(attempts)))
        ok = [r for r in results if r[0] == 201]
        conflict = [r for r in results if r[0] == 409]
        other = [r for r in results if r[0] not in (201, 409)]

        final = (
            await client.get(
                f"{API}/api/v1/products/{target['id']}", headers=admin_h
            )
        ).json()

        print(f"requests={attempts} created={len(ok)} conflict={len(conflict)} other={len(other)}")
        for status, body in other[:5]:
            print(f"  unexpected {status}: {body}")

        checks = [
            ("exactly stock-many writes succeeded", len(ok) == stock),
            ("the rest were rejected with 409", len(conflict) == attempts - stock),
            ("no unexpected status codes", not other),
            ("final stock is exactly 0", final["stock"] == 0),
            ("stock never went negative", final["stock"] >= 0),
        ]

        failed = 0
        for name, condition in checks:
            print(("PASS  " if condition else "FAIL  ") + name)
            if not condition:
                failed += 1

        return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
