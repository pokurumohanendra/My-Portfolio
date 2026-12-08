// WRITING — short technical posts. Add a new object to publish a post.
//
// slug:    used in the URL (/writing/<slug>)
// date:    ISO date (YYYY-MM-DD)
// content: an array of blocks:
//   { type: "p", text }            paragraph
//   { type: "h2", text }           heading
//   { type: "ul", items: [...] }   bullet list
//   { type: "code", lang, text }   code sample

export const posts = [
  {
    slug: "tenant-isolation-in-a-shared-postgres-schema",
    title: "Keeping tenants apart in a shared PostgreSQL schema",
    date: "2026-10-04",
    updatedAt: "2026-12-08",
    summary:
      "Practical layers for protecting tenant data when a single-tenant app becomes multi-tenant SaaS.",
    references: [
      { label: "PostgreSQL row security policies", url: "https://www.postgresql.org/docs/current/ddl-rowsecurity.html" },
      { label: "PostgreSQL configuration functions", url: "https://www.postgresql.org/docs/current/functions-admin.html" },
    ],
    tags: ["PostgreSQL", "Multi-tenancy", "Security"],
    content: [
      {
        type: "p",
        text: "When a single-tenant application becomes a multi-tenant SaaS product, the first question is how to guarantee that one customer can never read or change another customer's data. In a shared schema the answer has three parts: every row carries a tenant id, the tenant is decided on the server, and the safe way to query is also the easy way. I ran into these concerns while contributing to a CRM migration that scoped access across 34 PostgreSQL tables.",
      },
      { type: "h2", text: "Put the tenant on every table" },
      {
        type: "p",
        text: "Add a non-null tenant column to every table that holds customer data, and index it together with the columns you filter and sort by. A tenant column that is missing from even one table is a hole.",
      },
      {
        type: "code",
        lang: "sql",
        text: "-- For an existing table, add the column before enforcing NOT NULL.\nALTER TABLE contacts ADD COLUMN tenant_id uuid REFERENCES tenants (id);\n\n-- Backfill and validate tenant_id for every existing row first.\nALTER TABLE contacts ALTER COLUMN tenant_id SET NOT NULL;\n\nCREATE INDEX contacts_tenant_created_idx\n  ON contacts (tenant_id, created_at DESC);",
      },
      { type: "h2", text: "Never trust the request for the tenant" },
      {
        type: "p",
        text: "The tenant must come from the authenticated session, not from a header, query string or request body that a client can edit. Resolve it once, on the server, and pass it to every query as a parameter.",
      },
      {
        type: "code",
        lang: "js",
        text: "// tenantId comes from the verified session, never from req.body\nconst { tenantId } = req.auth;\n\nconst { rows } = await pool.query(\n  \"SELECT * FROM contacts WHERE tenant_id = $1 AND id = $2\",\n  [tenantId, req.params.id],\n);",
      },
      { type: "h2", text: "Make the safe path the easy path" },
      {
        type: "p",
        text: "If every developer has to remember the tenant filter, someone eventually forgets it. Wrap data access in helpers that require a tenant id and refuse to run without one. PostgreSQL row-level security (RLS) can add a second layer, but it is effective only when the application role is actually subject to the policy.",
      },
      {
        type: "code",
        lang: "sql",
        text: "ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;\n\nCREATE POLICY tenant_isolation ON contacts\n  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)\n  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);",
      },
      {
        type: "p",
        text: "Table owners normally bypass RLS; superusers and roles with BYPASSRLS always do. Use a restricted application role that does not own the table, and test with that role. FORCE ROW LEVEL SECURITY can subject the owner to policies, but it does not restrict superusers or BYPASSRLS roles.",
      },
      {
        type: "p",
        text: "This example assumes a trusted server sets app.tenant_id from the verified session on the same database connection and transaction as the query. Use transaction-local configuration, such as set_config('app.tenant_id', tenantId, true), for every transaction, and ensure pooled connections do not retain session-level tenant settings. Do not allow untrusted clients to choose the value or execute arbitrary SQL with the application role. An unset or empty setting makes this policy deny access; test reads, writes, connection reuse, and every applicable policy.",
      },
      { type: "h2", text: "Test the boundary, not just the happy path" },
      {
        type: "ul",
        items: [
          "Create two tenants and assert that reads, updates and deletes across them return nothing.",
          "Check joins and aggregate queries: a count or a report is a leak if it spans tenants.",
          "Cover background jobs and webhooks, which run outside a normal request and have no session to lean on.",
        ],
      },
      {
        type: "p",
        text: "Isolation bugs are quiet. Nothing crashes; the wrong rows simply appear. That is why the checks above belong in the test suite and in code review, not only in the design.",
      },
    ],
  },

  {
    slug: "handling-webhooks-safely",
    title: "Handling webhooks safely: signatures, idempotency and retries",
    date: "2026-10-04",
    updatedAt: "2026-12-08",
    summary:
      "Verify the sender, handle duplicate deliveries safely, and send replies at a pace the provider accepts.",
    references: [
      { label: "Stripe webhook delivery and best practices", url: "https://docs.stripe.com/webhooks" },
    ],
    tags: ["Node.js", "Webhooks", "Reliability"],
    content: [
      {
        type: "p",
        text: "A webhook endpoint is a public URL that anyone can call. Treating its requests as trustworthy is the most common mistake, followed closely by assuming each event arrives exactly once. Here are the three habits that cover most of the risk. They come from building messaging features on the WhatsApp Business Cloud API, but they apply to any provider.",
      },
      { type: "h2", text: "Verify the signature on the raw body" },
      {
        type: "p",
        text: "Providers such as the WhatsApp Business Cloud API sign each payload with an HMAC-SHA256 of the body and send it in a header (X-Hub-Signature-256). Compute the same HMAC yourself over the raw bytes, not the parsed JSON, and compare in constant time.",
      },
      {
        type: "code",
        lang: "js",
        text: "import crypto from \"node:crypto\";\n\nexport function verifySignature(rawBody, header, secret) {\n  const expected =\n    \"sha256=\" +\n    crypto.createHmac(\"sha256\", secret).update(rawBody).digest(\"hex\");\n\n  const a = Buffer.from(expected);\n  const b = Buffer.from(header ?? \"\");\n  return a.length === b.length && crypto.timingSafeEqual(a, b);\n}\n\n// Keep the body raw for this route so the bytes match what was signed.\napp.post(\n  \"/webhooks/whatsapp\",\n  express.raw({ type: \"application/json\" }),\n  handler,\n);",
      },
      { type: "h2", text: "Make processing idempotent" },
      {
        type: "p",
        text: "Providers can retry deliveries, so the same event may arrive more than once. After verifying the signature, durably save the event and its processing state before returning a success response. A background worker can then process pending events and retry failures. If saving the event fails, return a failure response so the provider can retry according to its delivery rules.",
      },
      {
        type: "code",
        lang: "sql",
        text: "CREATE TABLE webhook_events (\n  event_id text PRIMARY KEY,\n  payload jsonb NOT NULL,\n  status text NOT NULL DEFAULT 'pending'\n    CHECK (status IN ('pending', 'processing', 'completed')),\n  received_at timestamptz NOT NULL DEFAULT now()\n);\n\n-- Save the verified payload before acknowledging delivery.\nINSERT INTO webhook_events (event_id, payload) VALUES ($1, $2)\n  ON CONFLICT (event_id) DO NOTHING;",
      },
      {
        type: "p",
        text: "The unique key prevents duplicate records, not duplicate effects. A duplicate delivery can be acknowledged once the original record is safely stored, even if it is still pending. Workers must claim jobs safely, recover abandoned processing, and mark them completed only after success. Make database changes transactional where possible and use provider-supported idempotency keys for external effects; a crash between an external action and recording completion can otherwise repeat that action. Event identifiers and retry behavior vary by provider.",
      },
      { type: "h2", text: "Pace and retry what you send" },
      {
        type: "p",
        text: "Sending a broadcast is the mirror image of receiving one. Providers rate-limit senders, so send at a steady pace, retry failures with exponential backoff, and honour a Retry-After header when you receive a 429.",
      },
      {
        type: "ul",
        items: [
          "Send in small batches with a short delay between them instead of all at once.",
          "Retry only errors that can succeed later (timeouts, 429, 5xx), not validation failures.",
          "Cap the number of attempts and record permanent failures so they can be reviewed.",
        ],
      },
    ],
  },
];

/** Whole minutes to read, at roughly 200 words per minute. */
export const readingMinutes = (post) => {
  const words = post.content
    .map((b) => (b.type === "ul" ? b.items.join(" ") : b.text))
    .join(" ")
    .split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
};

export const formatPostDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
