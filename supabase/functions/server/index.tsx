import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";
import * as kv from "./kv_store.tsx";

const app = new Hono();
const ADMIN_PASSWORD = Deno.env.get("ADMIN_PASSWORD") ?? "";
const CLOUDINARY_CLOUD_NAME = Deno.env.get("CLOUDINARY_CLOUD_NAME") ?? "";
const CLOUDINARY_UPLOAD_PRESET = Deno.env.get("CLOUDINARY_UPLOAD_PRESET") ?? "mistredelume";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

// Preflight — must be first, before all other routes
app.options("*", (c) => c.text("", 200, CORS));

app.use("*", logger(console.log));

// Attach CORS headers to every response including errors
app.use("*", async (c, next) => {
  await next();
  Object.entries(CORS).forEach(([k, v]) => c.res.headers.set(k, v));
});

app.get("/make-server-ba0a1e7c/health", (c) => c.json({ status: "ok" }));

// ── ADMIN CLIENT (service role — bypasses RLS) ────────────────────────────────
const sb = () => createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

// ── JWT VERIFICATION ────────────────────────────────────────────────────────
async function getUser(c: any) {
  const auth = c.req.header("Authorization") ?? "";
  const token = auth.replace("Bearer ", "").trim();
  if (!token) return null;
  const { data: { user }, error } = await sb().auth.getUser(token);
  if (error) return null;
  return user ?? null;
}

// ── ADMIN VERIFICATION — password OR admin_users table ────────────────────────
async function isAdminUser(userId: string): Promise<boolean> {
  const { data, error } = await sb()
    .from("admin_users")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return !error && !!data;
}

async function verifyAdmin(c: any, body: any): Promise<boolean> {
  // Accept the shared admin password (edge function secret)
  if (body?.adminPassword === ADMIN_PASSWORD) return true;
  // OR accept a signed-in user who is in the admin_users table
  const user = await getUser(c);
  if (user && await isAdminUser(user.id)) return true;
  return false;
}

app.get("/make-server-ba0a1e7c/admin/is-admin", async (c) => {
  const user = await getUser(c);
  if (!user) return c.json({ isAdmin: false });
  const admin = await isAdminUser(user.id);
  return c.json({ isAdmin: admin, userId: user.id });
});

app.post("/make-server-ba0a1e7c/admin/verify", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ success: true });
});

// ── RATE LIMITING (KV-backed, survives across instances) ─────────────────────
async function checkRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = Date.now();
  const stored = await kv.get(`ratelimit:${key}`) as { count: number; resetAt: number } | null;

  if (!stored || now > stored.resetAt) {
    await kv.set(`ratelimit:${key}`, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (stored.count >= limit) return false;
  await kv.set(`ratelimit:${key}`, { ...stored, count: stored.count + 1 });
  return true;
}

// ── CONFIG (frontend reads this to get Cloudinary settings) ──────────────────
app.get("/make-server-ba0a1e7c/config", (c) => c.json({
  cloudinaryCloudName: CLOUDINARY_CLOUD_NAME,
  cloudinaryUploadPreset: CLOUDINARY_UPLOAD_PRESET,
}));

// ── SETUP ──────────────────────────────────────────────────────────────────────
app.post("/make-server-ba0a1e7c/admin/setup", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  // Storage bucket (for any non-Cloudinary uploads)
  const { error } = await sb().storage.createBucket("product-images", { public: true });
  if (error && !error.message.includes("already exists")) return c.json({ error: error.message }, 500);
  return c.json({ success: true });
});

// ── COUNTER ────────────────────────────────────────────────────────────────────
const getNextCode = async (): Promise<string> => {
  const current = await kv.get("settings:counter") as { count: number } ?? { count: 0 };
  const next = current.count + 1;
  await kv.set("settings:counter", { count: next });
  return `M${next}`;
};

// ── CATEGORIES ─────────────────────────────────────────────────────────────────
const DEFAULT_CATEGORIES = ["Hoodies", "Sweatpants", "Dresses"];

const getCategories = async (): Promise<string[]> => {
  const stored: string[] = await kv.get("settings:categories") ?? DEFAULT_CATEGORIES;
  const categories = stored.filter(category => category !== "__probe__");
  if (categories.length !== stored.length) await kv.set("settings:categories", categories);
  return categories;
};

app.get("/make-server-ba0a1e7c/categories", async (c) => c.json(await getCategories()));

app.post("/make-server-ba0a1e7c/categories", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  const stored = await getCategories();
  if (stored.includes(body.name)) return c.json({ error: "Already exists" }, 400);
  const updated = [...stored, body.name];
  await kv.set("settings:categories", updated);
  return c.json(updated);
});

app.delete("/make-server-ba0a1e7c/categories/:name", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  const stored = await getCategories();
  const updated = stored.filter(s => s !== c.req.param("name"));
  await kv.set("settings:categories", updated);
  return c.json(updated);
});

// ── PRODUCTS ───────────────────────────────────────────────────────────────────
app.get("/make-server-ba0a1e7c/products", async (c) => {
  const products = await kv.getByPrefix("product:");
  return c.json(products.sort((a: any, b: any) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  ));
});

app.post("/make-server-ba0a1e7c/products", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  const code = await getNextCode();
  const product = {
    id: crypto.randomUUID(), code,
    name: body.name, category: body.category, price: body.price,
    tag: body.tag ?? "New In", description: body.description ?? "",
    frontImage: body.frontImage, backImage: body.backImage ?? "",
    isSold: false, isNewIn: body.isNewIn ?? true,
    showInSlideshow: body.showInSlideshow ?? false,
    createdAt: new Date().toISOString(),
  };
  await kv.set(`product:${product.id}`, product);
  return c.json(product);
});

app.put("/make-server-ba0a1e7c/products/:id", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  const existing = await kv.get(`product:${c.req.param("id")}`);
  if (!existing) return c.json({ error: "Not found" }, 404);
  const { adminPassword, ...updates } = body;
  await kv.set(`product:${c.req.param("id")}`, { ...existing, ...updates });
  return c.json({ ...existing, ...updates });
});

app.delete("/make-server-ba0a1e7c/products/:id", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  await kv.del(`product:${c.req.param("id")}`);
  return c.json({ success: true });
});

// ── ANNOUNCEMENTS ──────────────────────────────────────────────────────────────
app.get("/make-server-ba0a1e7c/announcements", async (c) => {
  const items = await kv.getByPrefix("announcement:");
  return c.json(items.sort((a: any, b: any) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  ));
});

app.post("/make-server-ba0a1e7c/announcements", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  const item = { id: crypto.randomUUID(), title: body.title, body: body.body ?? "", createdAt: new Date().toISOString() };
  await kv.set(`announcement:${item.id}`, item);
  return c.json(item);
});

app.delete("/make-server-ba0a1e7c/announcements/:id", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  await kv.del(`announcement:${c.req.param("id")}`);
  return c.json({ success: true });
});

// ── SUBSCRIBERS ────────────────────────────────────────────────────────────────
app.post("/make-server-ba0a1e7c/subscribers", async (c) => {
  const ip = c.req.header("CF-Connecting-IP") ?? c.req.header("X-Forwarded-For") ?? "unknown";
  const allowed = await checkRateLimit(`sub:${ip}`, 5, 60 * 60 * 1000); // 5 per hour per IP
  if (!allowed) return c.json({ error: "Too many requests. Try again later." }, 429);

  const body = await c.req.json();
  if (!body.email) return c.json({ error: "Email required" }, 400);
  const exists = await kv.get(`subscriber:${body.email}`);
  if (exists) return c.json({ success: true, alreadySubscribed: true });
  await kv.set(`subscriber:${body.email}`, { email: body.email, subscribedAt: new Date().toISOString() });
  return c.json({ success: true });
});

app.get("/make-server-ba0a1e7c/subscribers", async (c) => {
  const { pw } = c.req.query();
  const user = await getUser(c);
  const isAuthorized = pw === ADMIN_PASSWORD || (user && await isAdminUser(user.id));
  if (!isAuthorized) return c.json({ error: "Unauthorized" }, 401);
  return c.json(await kv.getByPrefix("subscriber:"));
});

// ── ORDERS ─────────────────────────────────────────────────────────────────────
app.post("/make-server-ba0a1e7c/orders", async (c) => {
  const body = await c.req.json();

  // Pull identity from JWT if signed in
  let userEmail = body.userEmail ?? "";
  let userName = body.customerName ?? "";
  let userId = body.userId ?? "";
  const user = await getUser(c);
  if (user) {
    userId = user.id;
    userEmail = user.email ?? userEmail;
    userName = (user.user_metadata as any)?.name ?? userName;
  }

  // Check repeat buyer
  const allOrders = await kv.getByPrefix("order:");
  const isRepeatBuyer = !!userEmail && allOrders.some(
    (o: any) => o.userEmail === userEmail && o.status === "fulfilled"
  );

  const order = {
    id: crypto.randomUUID(),
    productId: body.productId, productCode: body.productCode ?? "",
    productName: body.productName, productPrice: body.productPrice,
    user_id: userId,         // matches RLS policy expectation
    userEmail, customerName: userName,
    customerPhone: body.customerPhone ?? "",
    note: body.note ?? "", status: "pending",
    isRepeatBuyer,
    createdAt: new Date().toISOString(),
  };
  await kv.set(`order:${order.id}`, order);
  return c.json(order);
});

app.get("/make-server-ba0a1e7c/orders", async (c) => {
  const { pw } = c.req.query();
  const user = await getUser(c);
  const isAuthorized = pw === ADMIN_PASSWORD || (user && await isAdminUser(user.id));
  if (!isAuthorized) return c.json({ error: "Unauthorized" }, 401);
  const orders = await kv.getByPrefix("order:");
  return c.json(orders.sort((a: any, b: any) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  ));
});

app.get("/make-server-ba0a1e7c/my-orders", async (c) => {
  const user = await getUser(c);
  if (!user) return c.json({ error: "Sign in to view your orders" }, 401);
  const all = await kv.getByPrefix("order:");
  const mine = all.filter((o: any) => o.userEmail === user.email);
  return c.json(mine.sort((a: any, b: any) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  ));
});

app.put("/make-server-ba0a1e7c/orders/:id", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  const existing = await kv.get(`order:${c.req.param("id")}`);
  if (!existing) return c.json({ error: "Not found" }, 404);
  const updated = { ...existing, status: body.status };
  await kv.set(`order:${c.req.param("id")}`, updated);
  return c.json(updated);
});

// ── HERO PHOTOS ────────────────────────────────────────────────────────────────
app.get("/make-server-ba0a1e7c/hero-photos", async (c) => {
  const photos = await kv.getByPrefix("herophoto:");
  return c.json(photos.sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0)));
});

app.post("/make-server-ba0a1e7c/hero-photos", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  const photo = {
    id: crypto.randomUUID(), imageUrl: body.imageUrl,
    caption: body.caption ?? "", order: body.order ?? 0,
    createdAt: new Date().toISOString(),
  };
  await kv.set(`herophoto:${photo.id}`, photo);
  return c.json(photo);
});

app.delete("/make-server-ba0a1e7c/hero-photos/:id", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  await kv.del(`herophoto:${c.req.param("id")}`);
  return c.json({ success: true });
});

// ── REVIEWS — JWT required, rate limited ──────────────────────────────────────
app.get("/make-server-ba0a1e7c/reviews", async (c) => {
  const all = await kv.getByPrefix("review:");
  const { admin, pw } = c.req.query();
  if (admin === "1" && pw === ADMIN_PASSWORD) {
    return c.json(all.sort((a: any, b: any) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ));
  }
  return c.json(
    all.filter((r: any) => r.approved)
      .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  );
});

app.post("/make-server-ba0a1e7c/reviews", async (c) => {
  // Rate limit: 2 attempts per IP per day
  const ip = c.req.header("CF-Connecting-IP") ?? c.req.header("X-Forwarded-For") ?? "anon";
  const allowed = await checkRateLimit(`review:${ip}`, 2, 24 * 60 * 60 * 1000);
  if (!allowed) return c.json({ error: "Too many review attempts. Come back tomorrow." }, 429);

  // JWT required — must be signed in
  const user = await getUser(c);
  if (!user) return c.json({ error: "You must be signed in to leave a review." }, 401);

  const body = await c.req.json();
  if (!body.text?.trim()) return c.json({ error: "Review text is required." }, 400);

  // One review per account
  const existing = await kv.getByPrefix("review:");
  const already = existing.some((r: any) => r.userEmail === user.email);
  if (already) return c.json({ error: "You have already left a review." }, 409);

  // Verified buyer check
  const allOrders = await kv.getByPrefix("order:");
  const isVerifiedBuyer = allOrders.some(
    (o: any) => o.userEmail === user.email && o.status === "fulfilled"
  );

  const review = {
    id: crypto.randomUUID(),
    name: (user.user_metadata as any)?.name ?? body.name ?? "Customer",
    userEmail: user.email,
    text: body.text,
    rating: Math.min(5, Math.max(1, body.rating ?? 5)),
    approved: false,
    verifiedBuyer: isVerifiedBuyer,
    createdAt: new Date().toISOString(),
  };
  await kv.set(`review:${review.id}`, review);
  return c.json({ success: true });
});

app.put("/make-server-ba0a1e7c/reviews/:id", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  const existing = await kv.get(`review:${c.req.param("id")}`);
  if (!existing) return c.json({ error: "Not found" }, 404);
  await kv.set(`review:${c.req.param("id")}`, { ...existing, approved: body.approved });
  return c.json({ ...existing, approved: body.approved });
});

app.delete("/make-server-ba0a1e7c/reviews/:id", async (c) => {
  const body = await c.req.json();
  if (!await verifyAdmin(c, body)) return c.json({ error: "Unauthorized" }, 401);
  await kv.del(`review:${c.req.param("id")}`);
  return c.json({ success: true });
});

Deno.serve(app.fetch);
