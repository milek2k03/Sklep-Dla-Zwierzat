import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { pgcrypto } });
const dir = new URL("./supabase/migrations/", import.meta.url);
try {
  await db.exec(`
 create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.user_id',true),'')::uuid $$;
 create function auth.role() returns text language sql stable as $$ select current_user::text $$;
 create table storage.buckets(id text primary key,name text, public boolean,allowed_mime_types text[],file_size_limit bigint);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema auth,storage to anon,authenticated;
 grant select on storage.objects to anon,authenticated;
 `);
  for (const f of readdirSync(dir).sort()) {
    const sql = readFileSync(new URL(f, dir), "utf8");
    try {
      await db.exec(sql);
    } catch (e) {
      console.error(
        f,
        e.message,
        e.detail,
        e.where,
        sql.slice(
          Math.max(0, Number(e.position) - 110),
          Number(e.position) + 130,
        ),
      );
      process.exitCode = 1;
      break;
    }
  }
  if (!process.exitCode) {
    const rows = async (sql) => (await db.query(sql)).rows;
    assert.equal(
      (
        await rows(
          "select * from public.products where not is_active and price=0",
        )
      ).length,
      2,
    );
    assert.equal(
      (await rows("select public from storage.buckets where id='ebooks'"))[0]
        .public,
      false,
    );

    const uid = "891ec15a-2db1-4f85-9861-dc140bbb42fc";
    await db.exec(
      "insert into auth.users values ('" +
        uid +
        "','admin@example.invalid');insert into public.admin_profiles(user_id) values ('" +
        uid +
        "'); insert into public.products(sku,slug,name,price,category,description,is_active) values ('SC-TEST','sample','Test',25,'Test','Test PDF',true),('SC-HIDDEN','hidden','Hidden',25,'Test','Draft',false)",
    );
    const input = {
      order_number: "SC-TEST",
      customer_full_name: "Test Client",
      customer_email: "test@example.invalid",
      customer_phone: "",
      delivery_address: "",
      delivery_method: "pdf",
      delivery_cost: 0,
      subtotal: 25,
      total: 25,
    };
    const items = [
      {
        product_slug: "sample",
        product_name: "Test",
        unit_price: 25,
        quantity: 1,
        line_total: 25,
        purchase_total: 0,
      },
    ];
    const buy = (number) =>
      db.query(
        "select * from public.create_order_with_stock($1::jsonb,$2::jsonb)",
        [
          JSON.stringify({ ...input, order_number: number }),
          JSON.stringify(items),
        ],
      );
    await db.exec("set role service_role");
    await assert.rejects(buy("SC-A"), /ORDER_PDF_UNAVAILABLE/);
    await db.exec(
      "reset role; insert into storage.objects(bucket_id,name) values('ebooks','sample.pdf');set role service_role",
    );
    await buy("SC-A");
    await buy("SC-B");
    await db.exec(
      "insert into public.book_reviews(item_id,stars,body) select id,5,'Recenzja' from public.order_items limit 1",
    );
    const visible = async () =>
      (await rows("select * from public.visible_reviews")).length;
    assert.equal(await visible(), 0);
    await db.exec("update public.book_reviews set state='published'");
    assert.equal(await visible(), 0);
    await db.exec(
      "reset role;update public.orders set paid_at=now(),status='paid',stripe_payment_intent_id='pi_'||id;set role service_role",
    );
    assert.equal(await visible(), 1);
    await db.exec(
      "reset role;update public.orders set refunded_at=now();set role service_role",
    );
    assert.equal(await visible(), 0);
    await db.exec("reset role;set role anon");
    await assert.rejects(
      rows("select * from public.book_reviews"),
      /permission denied/,
    );
    await assert.rejects(
      rows("select * from public.visible_reviews"),
      /permission denied/,
    );
    console.log("PASS: verified reviews, moderation, refund and access");

    await db.exec("reset role;set role anon");
    assert.equal((await rows("select name from public.products")).length, 1);
    await assert.rejects(
      rows("select purchase_price from public.products"),
      /permission denied/,
    );
    assert.equal((await rows("select * from storage.objects")).length, 0);
    await assert.rejects(
      rows("select * from public.orders"),
      /permission denied/,
    );
    await assert.rejects(buy("SC-C"), /permission denied/);
    await db.exec("reset role; set role authenticated");
    assert.equal((await rows("select * from public.orders")).length, 0);
    await assert.rejects(
      rows(
        "insert into public.admin_profiles(user_id) values(gen_random_uuid())",
      ),
      /permission denied/,
    );
    await db.exec("set app.user_id='" + uid + "'");
    assert.equal((await rows("select * from public.orders")).length, 2);
    assert.equal((await rows("select * from public.products")).length, 4);
    assert.equal((await rows("select * from storage.objects")).length, 0);
    console.log(
      "OK: migration, private storage, repeat orders, anonymous/customer/admin roles",
    );
  }
} catch (e) {
  console.error(e.message, e.detail, e.where);
  process.exitCode = 1;
} finally {
  await db.close();
}
