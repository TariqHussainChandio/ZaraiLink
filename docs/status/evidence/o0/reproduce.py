"""Plan O, phase O0: reproduces the order, payment and cart problems on the real local stack (docs/plan-orders.md).

Starts the real API against `npx supabase start`, creates its own `o0-*@example.test` users and listings, checks each
finding through the API (the database is read, or for setup only written, through psql), then deletes what it made.
It refuses any stack that is not on 127.0.0.1.

Run from backend/:  uv run python ../docs/status/evidence/o0/reproduce.py
"""

from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import uuid
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[4]
BACKEND = ROOT / "backend"
PASSWORD = f"O0-{uuid.uuid4().hex}"
RUN = uuid.uuid4().hex[:6]
RESULTS: list[tuple[str, bool, str, str]] = []


def stack_env() -> dict[str, str]:
    npx = shutil.which("npx.cmd" if os.name == "nt" else "npx")
    assert npx, "npx is not on PATH"
    out = subprocess.run(
        [npx, "supabase", "status", "-o", "env"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
        env={**os.environ, "LEFTHOOK": "0"},
    ).stdout
    values = dict(line.split("=", 1) for line in out.splitlines() if "=" in line)
    env = {key: value.strip('"') for key, value in values.items()}
    assert env["API_URL"].startswith("http://127.0.0.1"), "local stack only"
    return env


def db_container() -> str:
    names = subprocess.run(["docker", "ps", "--format", "{{.Names}}"], capture_output=True, text=True, check=True)
    return next(n for n in names.stdout.split() if n.startswith("supabase_db_"))


def sql(statement: str) -> str:
    done = subprocess.run(
        ["docker", "exec", "-i", db_container(), "psql", "-U", "postgres", "-d", "postgres", "-qAt",
         "-v", "ON_ERROR_STOP=1"],
        input=statement,
        capture_output=True,
        text=True,
    )  # fmt: skip
    if done.returncode:
        raise RuntimeError(done.stderr)
    return done.stdout.strip()


def found(key: str, present: bool, title: str, evidence: str) -> None:
    RESULTS.append((key, present, title, evidence))
    print(f"{key} {'CONFIRMED     ' if present else 'NOT REPRODUCED'} {title}\n      {evidence}", flush=True)


class World:
    def __init__(self, api_url: str, stack: dict[str, str]) -> None:
        self.api = httpx.Client(base_url=api_url, timeout=60, limits=httpx.Limits(max_keepalive_connections=0))
        self.auth = httpx.Client(base_url=stack["API_URL"], timeout=30)
        self.anon, self.service = stack["ANON_KEY"], stack["SERVICE_ROLE_KEY"]
        self.users: dict[str, tuple[str, str]] = {}

    def user(self, name: str, role: str) -> None:
        email = f"o0-{name}-{RUN}@example.test"
        created = self.auth.post(
            "/auth/v1/admin/users",
            headers={"apikey": self.anon, "Authorization": f"Bearer {self.service}"},
            json={
                "email": email,
                "password": PASSWORD,
                "email_confirm": True,
                "user_metadata": {"role": role, "full_name": f"Repro {name.title()}"},
            },
        )
        created.raise_for_status()
        signed_in = self.auth.post(
            "/auth/v1/token?grant_type=password",
            headers={"apikey": self.anon},
            json={"email": email, "password": PASSWORD},
        )
        signed_in.raise_for_status()
        self.users[name] = (created.json()["id"], signed_in.json()["access_token"])

    def uid(self, name: str) -> str:
        return self.users[name][0]

    def call(self, method: str, path: str, who: str, **kw) -> httpx.Response:
        return self.api.request(method, f"/api/v1{path}", headers={"Authorization": f"Bearer {self.users[who][1]}"}, **kw)

    def ok(self, method: str, path: str, who: str, **kw) -> httpx.Response:
        response = self.call(method, path, who, **kw)
        if response.status_code >= 300:
            raise RuntimeError(f"setup step failed: {method} {path} -> {response.status_code} {response.text}")
        return response

    def listing(self, seller: str, quantity: int) -> str:
        category = self.ok("GET", "/marketplace/categories", seller).json()[0]["id"]
        body = {"title": f"Repro wheat {RUN}", "price": 100, "unit": "kg", "quantity": quantity, "category_id": category}
        return self.ok("POST", "/marketplace/listings", seller, json=body).json()["id"]

    def checkout(self, items: list[tuple[str, float]], **extra) -> httpx.Response:
        cart = [{"listing_id": listing, "quantity": quantity} for listing, quantity in items]
        # Since O1 a checkout says how the goods are received and carries a phone number; O0 ran without these.
        body = {"fulfilment": "pickup", "contact_phone": "+923001234567", "cart_items": cart, **extra}
        return self.call("POST", "/orders/checkout", "buyer", json=body)

    def order(self, listing: str, *steps: str, seller: str = "farmer", method: str | None = "cod") -> str:
        response = self.checkout([(listing, 1)])
        response.raise_for_status()
        order_id = response.json()[0]["id"]
        if method:
            self.ok("POST", "/payments", "buyer", json={"order_id": order_id, "method": method})
        for step in steps:
            self.ok("PATCH", f"/orders/{order_id}/status", seller, json={"to": step})
        return order_id

    def move(self, order_id: str, who: str, to: str, **extra) -> int:
        return self.call("PATCH", f"/orders/{order_id}/status", who, json={"to": to, **extra}).status_code

    def payment(self, order_id: str) -> dict:
        return self.ok("GET", f"/payments/by-order/{order_id}", "buyer").json()

    def buyer_orders(self) -> int:
        return int(sql(f"select count(*) from public.orders where buyer_id = '{self.uid('buyer')}'"))


TO_READY = ("confirmed", "processing", "ready")
TO_DISPATCHED = (*TO_READY, "dispatched")


def columns(table: str) -> set[str]:
    query = f"select column_name from information_schema.columns where table_schema='public' and table_name='{table}'"
    return set(sql(query).split())


def claims(user_id: str) -> str:
    return json.dumps({"sub": user_id, "role": "authenticated"})


def notices(user_id: str) -> int:
    return int(sql(f"select count(*) from public.notifications where user_id = '{user_id}'"))


def reproduce(w: World) -> None:
    stock = w.listing("farmer", 1000)

    missing = {"delivery_address", "contact_phone", "buyer_note"} - columns("orders")
    found("F01", len(missing) == 3, "an order holds no delivery address or contact phone", f"orders lacks {sorted(missing)}")

    doomed = w.listing("farmer", 5)
    kept = w.order(doomed, method=None)
    w.ok("DELETE", f"/marketplace/listings/{doomed}", "farmer")
    item = w.ok("GET", f"/orders/{kept}", "buyer").json()["order_items"][0]
    named = {"title", "unit"} & columns("order_items")
    found(
        "F02",
        "order_number" not in columns("orders") and not named,
        "no order number, and a deleted listing leaves an unnamed line in old orders",
        f"order_items name columns: {sorted(named)}; the line's listing after deletion: {item.get('listing')}",
    )

    charged = w.checkout([(stock, 1)], delivery_charge_by_seller={w.uid("farmer"): 999999})
    total = charged.json()[0]["total"] if charged.status_code == 200 else None
    found("F03", total == 1000099 or total == 100 + 999999, "the buyer chooses the delivery charge",
          f"checkout -> {charged.status_code}, total {total} for a 100 item")

    before = w.buyer_orders()
    zero = w.checkout([(stock, 0)])
    orphans = sql(
        f"select count(*) from public.orders o where o.buyer_id = '{w.uid('buyer')}' and not exists "
        "(select 1 from public.order_items i where i.order_id = o.id)"
    )
    found("F04", w.buyer_orders() > before, "quantity 0 is not refused up front and leaves an order with no items",
          f"checkout -> {zero.status_code}; empty orders now: {orphans}")

    other = w.listing("farmer2", 10)
    before = w.buyer_orders()
    codes = [w.checkout([(stock, 1), (other, 0)]).status_code for _ in range(2)]
    created = w.buyer_orders() - before
    found("F05", created >= 2, "a failed two-seller checkout still creates orders, and a retry duplicates them",
          f"two failed checkouts {codes} left {created} new orders")

    shipped = w.order(stock, *TO_DISPATCHED)
    buyer_codes = {to: w.move(shipped, "buyer", to) for to in ("cancelled", "disputed", "completed")}
    found("F06", all(c >= 400 for c in buyer_codes.values()), "after dispatch the buyer has no action at all",
          f"buyer on a dispatched order: {buyer_codes}")

    seller_codes = {to: w.move(shipped, "farmer", to) for to in ("cancelled", "rejected", "payment_failed")}
    found("F07", all(c >= 400 for c in seller_codes.values()), "a failed delivery or return cannot be recorded",
          f"seller on a dispatched order: {seller_codes}; only 'completed' remains")

    last = w.listing("farmer", 1)
    first, second = w.order(last), w.order(last)
    accepted = [w.move(o, "farmer", "confirmed") for o in (first, second)]
    found("F08", accepted == [204, 204], "stock is not reserved: two orders can both take the last unit",
          f"both accepted: {accepted}")
    for order_id in (first, second):
        for step in ("processing", "ready"):
            w.ok("PATCH", f"/orders/{order_id}/status", "farmer", json={"to": step})
    w.ok("PATCH", f"/orders/{first}/status", "farmer", json={"to": "dispatched"})
    stuck = {
        "dispatch": w.move(second, "farmer", "dispatched"),
        "seller cancel": w.move(second, "farmer", "cancelled"),
        "buyer cancel": w.move(second, "buyer", "cancelled"),
    }
    found("F09", all(c >= 400 for c in stuck.values()), "a short order is stuck in 'ready' for both sides", str(stuck))

    unpaid = w.order(stock, *TO_DISPATCHED)
    done = w.move(unpaid, "farmer", "completed")
    status = w.payment(unpaid)["status"]
    found("F10", done == 204 and status == "pending", "a cash order completes with the cash never recorded",
          f"complete -> {done}; payment still '{status}'")

    early = w.order(stock)
    received = w.call("PATCH", f"/payments/{w.payment(early)['id']}/received", "farmer").status_code
    found("F11", received == 200, "cash can be marked received before the order is even accepted",
          f"mark received on a pending order -> {received}")

    refused = w.order(stock, *TO_DISPATCHED)
    failed = w.call("PATCH", f"/payments/{w.payment(refused)['id']}/failed", "farmer", json={"reason": "not paid"})
    again = w.call("POST", "/payments", "buyer", json={"order_id": refused, "method": "cod"}).status_code
    state = w.ok("GET", f"/orders/{refused}", "buyer").json()["status"]
    found("F12", state == "dispatched" and again >= 400, "a failed cash collection leaves no way forward",
          f"mark failed -> {failed.status_code}; order stays '{state}'; new payment -> {again}")

    before = notices(w.uid("farmer"))
    online = w.order(stock, method="jazzcash")
    after_order = notices(w.uid("farmer"))
    found("F13", after_order > before, "the seller is told about an online order before it is paid",
          f"seller notifications {before} -> {after_order} while the payment is unpaid")

    locked = w.call("POST", "/payments", "buyer", json={"order_id": online, "method": "cod"}).status_code
    found("F14", locked >= 400, "an unfinished online payment locks the method", f"switch to cash -> {locked}")

    payment_id = w.payment(online)["id"]
    w.ok("POST", f"/payments/{payment_id}/sandbox/start", "buyer", json={"mobile": "0300 1234500"})
    paid = w.ok("POST", f"/payments/{payment_id}/sandbox/confirm", "buyer", json={"otp": "123456"}).json()["status"]
    after_pay = notices(w.uid("farmer"))
    found("F15", paid == "successful" and after_pay == after_order, "the seller is not told when the buyer pays",
          f"payment '{paid}'; seller notifications {after_order} -> {after_pay}")

    reasons = {
        "buyer cancel": w.move(w.order(stock), "buyer", "cancelled", reason="changed my mind"),
        "seller reject": w.move(w.order(stock), "farmer", "rejected", reason="out of season"),
    }
    found("F16", all(c >= 400 for c in reasons.values()), "nobody can give a reason for cancel or reject", str(reasons))

    finished = w.order(stock, *TO_DISPATCHED, "completed")
    w.ok("PATCH", f"/orders/{finished}/status", "buyer", json={"to": "disputed"})
    admin = sql("select id from public.profiles where role = 'admin' limit 1")
    if admin:
        # Rolled back: proves the guard allows the loop without leaving an audit row behind.
        looped = sql(
            f"begin; set local role authenticated; set local request.jwt.claims = '{claims(admin)}'; "
            f"update public.orders set status='completed', admin_action_reason='repro' where id='{finished}'; "
            f"set local request.jwt.claims = '{claims(w.uid('buyer'))}'; "
            f"update public.orders set status='disputed' where id='{finished}'; "
            f"select status from public.orders where id='{finished}'; rollback;"
        )
        found("F17", looped.endswith("disputed"), "a settled dispute can be opened again, without limit or window",
              f"after admin 'completed' the buyer's new dispute gives '{looped.splitlines()[-1]}'")

    stale = w.order(stock)
    sql(f"update public.orders set created_at = now() - interval '49 hours' where id = '{stale}'")
    time.sleep(3)
    unread = sql(f"select status from public.orders where id = '{stale}'")
    read = w.ok("GET", f"/orders/{stale}", "buyer").json()["status"]
    found("F18", unread == "pending" and read == "expired", "an order expires only when someone reads it",
          f"49 h old, unread: '{unread}'; after one read: '{read}'")

    tables = set(sql("select tablename from pg_tables where schemaname = 'public'").split())
    absent = sorted({"carts", "cart_items", "return_requests", "refunds"} - tables)
    found("F19", len(absent) == 4, "no server cart, no return request and no refund record", f"missing tables: {absent}")


def cleanup() -> None:
    """Removes only what this script made: everything hangs off the o0-*@example.test users."""
    mine = "(select id from auth.users where email like 'o0-%@example.test')"
    sql(
        f"delete from public.orders where buyer_id in {mine} or seller_id in {mine}; "
        f"delete from public.listings where owner_id in {mine}; "
        f"delete from auth.users where email like 'o0-%@example.test';"
    )
    print("cleanup: users left =", sql("select count(*) from auth.users where email like 'o0-%@example.test'"))


def main() -> int:
    stack = stack_env()
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = {
        **os.environ,
        "SUPABASE_URL": stack["API_URL"],
        "SUPABASE_ANON_KEY": stack["ANON_KEY"],
        "SUPABASE_SERVICE_ROLE_KEY": stack["SERVICE_ROLE_KEY"],
        "PAYMENTS_MODE": "sandbox",
        "RATE_LIMIT_DEFAULT": "100000/minute",
        "EMAIL_ENABLED": "false",
        "SMTP_USERNAME": "",
        "SMTP_PASSWORD": "",
    }
    base = f"http://127.0.0.1:{port}"
    with tempfile.TemporaryFile(mode="w+") as log:
        command = [sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port)]
        server = subprocess.Popen(command, cwd=BACKEND, env=env, stdout=log, stderr=subprocess.STDOUT)
        try:
            for _ in range(120):
                try:
                    if httpx.get(f"{base}/health", timeout=1).status_code == 200:
                        break
                except httpx.HTTPError:
                    time.sleep(0.5)
            else:
                log.seek(0)
                raise RuntimeError(f"the API never became healthy:\n{log.read()}")
            world = World(base, stack)
            try:
                for name, role in (("buyer", "buyer"), ("farmer", "farmer"), ("farmer2", "farmer")):
                    world.user(name, role)
                reproduce(world)
            finally:
                cleanup()
        finally:
            server.terminate()
            server.wait(timeout=15)
    print(f"\n{sum(present for _, present, _, _ in RESULTS)} of {len(RESULTS)} findings confirmed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
