// WRITING — short technical posts. Add a new object to publish a post.
//
// slug:    used in the URL (/writing/<slug>)
// published: display-only month and year
// content: an array of blocks:
//   { type: "p", text }            paragraph
//   { type: "h2", text }           heading
//   { type: "ul", items: [...] }   bullet list
//   { type: "code", lang, text }   code sample

const postEntries = [
  {
    slug: "tenant-isolation-in-a-shared-postgres-schema",
    title: "Keeping tenants apart in a shared PostgreSQL schema",
    published: "May 2026",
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
    published: "July 2026",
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

  {
    slug: "migrating-ne-2-to-ne-3-without-losing-production-data",
    title: "Modernizing NearEstate: migrating NE 2.0 to NE 3.0 while preserving production data",
    published: "March 2026",
    summary:
      "How I contributed to the NearEstate platform rebuild by modernizing the application stack while preserving existing customer data and production workflows.",
    references: [
      { label: "Next.js 16 upgrade guide", url: "https://nextjs.org/docs/app/guides/upgrading/version-16" },
      { label: "PostgreSQL data constraints", url: "https://www.postgresql.org/docs/current/ddl-constraints.html" },
    ],
    tags: ["Data Migration", "Next.js 16", "React 19", "PostgreSQL"],
    content: [
      {
        type: "p",
        text: "Rebuilding a production platform is not the same as starting a new application. NearEstate 3.0 (NE 3.0) could adopt a modern frontend and cleaner backend structure, but it still had to preserve the business data and workflows created in NE 2.0. I contributed across that transition, helping connect the new application model to existing property, account, lead, billing and subscription data instead of treating the upgrade as a blank-slate rewrite.",
      },
      { type: "h2", text: "Treat existing data as an API contract" },
      {
        type: "p",
        text: "The old database contains assumptions that may not appear in a feature specification: nullable fields used by earlier screens, status values created by older workflows, duplicated records and relationships that are valid only because the previous application understood them. Before moving data, the first task is to compare the old schema, the new schema and the code paths that read or write each important entity.",
      },
      {
        type: "ul",
        items: [
          "Inventory source tables, relationships, identifiers and production record counts.",
          "Define an explicit source-to-target mapping for renamed, split or combined fields.",
          "Decide how legacy nulls, obsolete enum values and duplicate records will be handled.",
          "Preserve stable identifiers where integrations or relationships depend on them.",
          "Record every transformation so the migration can be reviewed and repeated.",
        ],
      },
      { type: "h2", text: "Separate stack modernization from data transformation" },
      {
        type: "p",
        text: "NE 3.0 modernized the customer experience with Next.js 16, React 19 and Redux Toolkit while backend workflows used a layered Express.js structure over PostgreSQL. Those application changes and the data migration affected each other, but they were easier to reason about as separate concerns. The application defined the target contract; migration code translated legacy records into that contract; validation proved that the result was usable.",
      },
      {
        type: "p",
        text: "Upgrading framework versions also required checking runtime requirements, rendering behaviour, routing conventions, third-party packages and production builds. A successful dependency installation was only the beginning. Search-visible property pages still needed correct server rendering, while interactive search and 360-degree tours had to keep their client-side behaviour.",
      },
      { type: "h2", text: "Make the migration repeatable" },
      {
        type: "p",
        text: "A one-off collection of manual database edits is difficult to review and almost impossible to rehearse safely. A better migration can run against a controlled copy of production data, produce the same result when restarted, and report which records were migrated, skipped or rejected. Transformations should be deterministic, and writes that must succeed together should be protected by transactions.",
      },
      {
        type: "code",
        lang: "text",
        text: "extract legacy records\n  -> normalize known formats\n  -> map source fields to the NE 3.0 model\n  -> validate required relationships\n  -> write within controlled transactions\n  -> compare counts and business invariants\n  -> generate an exception report",
      },
      { type: "h2", text: "Validate meaning, not only row counts" },
      {
        type: "p",
        text: "Matching totals are useful, but they do not prove that the application will behave correctly. Validation also needs business invariants: properties still belong to the correct account, media points to the expected listing, leads retain their ownership and status, and billing or subscription records remain associated with the right customer. I used the rebuilt workflows as another validation layer by exercising search, authentication, property details and operational screens against migrated data.",
      },
      {
        type: "ul",
        items: [
          "Compare source and target counts by entity and meaningful status groups.",
          "Check foreign-key relationships and look for orphaned target records.",
          "Sample important records and compare them field by field.",
          "Run application-level tests against migrated data, not only an empty database.",
          "Keep backups and a rollback decision point before changing production traffic.",
        ],
      },
      { type: "h2", text: "The main lesson" },
      {
        type: "p",
        text: "The riskiest part of a platform upgrade is rarely the newest framework feature. It is the boundary between old production assumptions and the new system's rules. NE 3.0 reinforced for me that modernization succeeds when data mapping, application compatibility, verification and recovery are designed together—not when the new interface merely looks complete.",
      },
    ],
  },

  {
    slug: "productionizing-django-react-on-one-ec2-instance",
    title: "Productionizing Django, React and PostgreSQL on one EC2 instance",
    published: "October 2026",
    summary:
      "How I turned a multi-service CRM into a low-cost production system with Docker Compose, Caddy, health checks and recoverable data.",
    references: [
      { label: "Docker Compose startup order", url: "https://docs.docker.com/compose/how-tos/startup-order/" },
      { label: "Caddy automatic HTTPS", url: "https://caddyserver.com/docs/automatic-https" },
    ],
    tags: ["AWS", "Docker Compose", "Django", "Operations"],
    content: [
      {
        type: "p",
        text: "A small production application does not need a large cloud architecture on day one, but it still needs clear service boundaries, durable data, HTTPS, health checks and a recovery path. For Leadzz CRM I chose one AWS EC2 instance and kept the application portable with Docker Compose. The goal was not to imitate a large platform. It was to build the smallest deployment I could operate responsibly.",
      },
      { type: "h2", text: "Keep the services separate even when the server is shared" },
      {
        type: "p",
        text: "The production stack runs the React frontend behind Nginx, a Django and Gunicorn API, PostgreSQL, a FastAPI AI service, background worker and scheduler processes, a backup service, and Caddy at the public edge. They share one machine but not one process. Each service has its own command, health check, environment and network role, which makes failures easier to identify and future migration easier than a monolithic server setup.",
      },
      {
        type: "code",
        lang: "yaml",
        text: "services:\n  backend:\n    depends_on:\n      db:\n        condition: service_healthy\n    healthcheck:\n      test: [\"CMD\", \"curl\", \"-f\", \"http://localhost:8000/health/\"]\n\n  caddy:\n    depends_on:\n      backend:\n        condition: service_healthy\n      frontend:\n        condition: service_healthy",
      },
      {
        type: "p",
        text: "Container startup is not the same as application readiness. PostgreSQL may be running before it accepts connections, and a backend process may exist before migrations or health checks succeed. Compose health conditions make dependencies wait for readiness instead of relying on arbitrary sleep commands.",
      },
      { type: "h2", text: "Expose only one controlled edge" },
      {
        type: "p",
        text: "Only ports 80 and 443 are public. Caddy obtains and renews TLS certificates, redirects HTTP to HTTPS, serves as the reverse proxy, and routes requests to the frontend or API. PostgreSQL, Django, FastAPI and worker services remain inside the Compose network. SSH is restricted separately to an administrator address rather than exposed as an application port.",
      },
      { type: "h2", text: "Treat data recovery as part of deployment" },
      {
        type: "p",
        text: "A successful container rebuild means little if it replaces the database or loses uploaded data. PostgreSQL uses a named volume, deployment does not delete volumes, and a scheduled backup service writes timestamped dumps outside the database container. I documented the restore command and tested the workflow instead of treating backup creation as proof that recovery works.",
      },
      {
        type: "ul",
        items: [
          "Keep production secrets in a server-side environment file that is never generated from repository values.",
          "Create a database backup before deployment changes the running stack.",
          "Run migrations through the backend release process and fail the deployment if checks fail.",
          "Verify the public HTTPS endpoint and internal health endpoints after containers restart.",
          "Use swap as a safety margin on a small instance, not as a substitute for memory monitoring.",
        ],
      },
      { type: "h2", text: "Low cost still needs operational boundaries" },
      {
        type: "p",
        text: "A single instance is a deliberate cost and simplicity trade-off, not high availability. If the host fails, every service is unavailable until it is restored. That is acceptable for a showcase with limited traffic only when backups, recovery steps, health checks and spending alerts are in place. The architecture can later separate PostgreSQL, workers or the AI service without rewriting the application boundaries.",
      },
    ],
  },

  {
    slug: "designing-advisory-ai-for-a-multi-tenant-crm",
    title: "Designing advisory AI that cannot silently change CRM data",
    published: "August 2026",
    summary:
      "A practical boundary for tenant-scoped AI context, structured output validation and user-approved actions.",
    references: [
      { label: "FastAPI response models", url: "https://fastapi.tiangolo.com/tutorial/response-model/" },
      { label: "Pydantic models", url: "https://docs.pydantic.dev/latest/concepts/models/" },
    ],
    tags: ["FastAPI", "AI", "Multi-tenancy", "Security"],
    content: [
      {
        type: "p",
        text: "Adding an AI endpoint to a CRM is easy. Deciding what it is allowed to see and do is the real design problem. In Leadzz CRM, AI produces lead insights, customer summaries, deal recommendations and follow-up drafts, but it does not receive unrestricted database access and it cannot mutate CRM records. Django remains the authorization and data-selection boundary.",
      },
      { type: "h2", text: "Authorize before building the prompt" },
      {
        type: "p",
        text: "The browser never sends an organization id and arbitrary customer context directly to the model provider. Django authenticates the user, verifies organization membership and role permissions, loads the allowed records, and constructs a bounded request for the internal AI service. This keeps tenant isolation in the same server-side layer that protects every other CRM endpoint.",
      },
      {
        type: "code",
        lang: "text",
        text: "Browser request\n  -> Django authentication and organization checks\n  -> selected CRM fields only\n  -> internal FastAPI service\n  -> external model provider\n  -> validated structured response\n  -> user review in the CRM",
      },
      { type: "h2", text: "Send the minimum useful context" },
      {
        type: "p",
        text: "More context is not automatically better. Each AI workflow has a typed request containing only the fields needed for that task. A follow-up draft may need the contact name, recent activity and deal stage; it does not need organization credentials, unrelated contacts or full database rows. Reducing context limits accidental disclosure, lowers token use and makes model behaviour easier to test.",
      },
      { type: "h2", text: "Validate output as untrusted input" },
      {
        type: "p",
        text: "A model response is not trusted simply because the request succeeded. The FastAPI boundary asks for structured output, normalizes common formatting variations, and validates the result against Pydantic models. Missing fields, invalid enum values and malformed JSON become controlled errors rather than partially rendered recommendations.",
      },
      {
        type: "code",
        lang: "python",
        text: "class DealRecommendation(BaseModel):\n    action: Literal[\"advance\", \"follow_up\", \"hold\"]\n    reasoning: str\n    confidence: float = Field(ge=0, le=1)\n\n# Invalid provider output is rejected before it reaches the CRM UI.\nresult = DealRecommendation.model_validate(provider_payload)",
      },
      { type: "h2", text: "Keep suggestions separate from mutations" },
      {
        type: "p",
        text: "AI output appears as advice or a draft. The user can review it, edit it, ignore it, or take a normal CRM action through an authorized API endpoint. The AI service has no database credentials and no generic tool that can update leads or deals. This separation prevents a convincing but incorrect response from becoming an automatic business action.",
      },
      {
        type: "ul",
        items: [
          "Authenticate and authorize in Django before any AI request is assembled.",
          "Use a private service key between Django and FastAPI.",
          "Apply timeouts, retry only transient provider failures, and rate-limit expensive endpoints.",
          "Log request identifiers and outcomes without recording secrets or unnecessary customer content.",
          "Test valid responses, malformed JSON, provider timeouts and cross-tenant access attempts.",
        ],
      },
      {
        type: "p",
        text: "This design does not make model output infallible. It makes failure contained: the wrong suggestion can be rejected by validation or by the user, while the CRM's authorization and data integrity rules remain outside the model's control.",
      },
    ],
  },

  {
    slug: "guarded-cicd-with-a-self-hosted-aws-runner",
    title: "Guarded CI/CD with a self-hosted AWS runner",
    published: "December 2026",
    summary:
      "How I verify frontend, backend, AI and migrations before allowing one reviewed main commit to reach production.",
    references: [
      { label: "GitHub Actions workflow syntax", url: "https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax" },
      { label: "GitHub self-hosted runners", url: "https://docs.github.com/en/actions/concepts/runners/self-hosted-runners" },
    ],
    tags: ["GitHub Actions", "CI/CD", "AWS", "Security"],
    content: [
      {
        type: "p",
        text: "A deployment pipeline should prove which commit it is releasing and stop when any required check fails. For Leadzz CRM, task work moves through test and dev before an intended commit is promoted to main. The production job runs only for main and uses a labeled self-hosted runner on the AWS instance.",
      },
      { type: "h2", text: "Verify services independently before deployment" },
      {
        type: "p",
        text: "The workflow separates frontend, backend and AI checks so failures are easy to locate. The frontend job installs locked dependencies, lints, runs Vitest and builds the production bundle. The backend job runs Django system checks, refuses uncommitted model changes with a dry migration check, and executes the regression suite against PostgreSQL. The AI job installs its smaller dependency set and runs pytest.",
      },
      {
        type: "code",
        lang: "yaml",
        text: "deploy:\n  needs: [frontend, backend, ai]\n  if: github.ref == 'refs/heads/main'\n  runs-on: [self-hosted, leadzzcrm-production]\n  steps:\n    - uses: actions/checkout@v4\n    - name: Deploy verified main commit\n      run: ./infrastructure/deploy_ci.sh",
      },
      { type: "h2", text: "Deploy the checked-out commit, not an unrelated server state" },
      {
        type: "p",
        text: "The runner receives the exact commit that passed the workflow. The deployment script verifies the checkout, updates the controlled application directory, creates a pre-deployment database backup, rebuilds changed services, starts the Compose stack, and checks application health. This avoids a manual server pull accidentally deploying local edits or a different branch.",
      },
      { type: "h2", text: "Keep environment values outside GitHub" },
      {
        type: "p",
        text: "Production configuration stays in a server-owned environment file. Deployments update versioned application code but do not overwrite database passwords, OAuth credentials, email secrets or provider keys. Repository secrets are useful when a workflow must contact an external service, but a runner already operating on the production host does not need every application secret copied into workflow configuration.",
      },
      { type: "h2", text: "Treat the runner as production infrastructure" },
      {
        type: "p",
        text: "A self-hosted runner is not an isolated disposable machine. Workflow code can execute commands on the host, so repository access, workflow changes and runner labels are part of the production security boundary. I restrict deployment to the private repository's reviewed main branch and avoid running untrusted pull-request code on the production runner.",
      },
      {
        type: "ul",
        items: [
          "Use a dedicated runner label so ordinary jobs cannot land on the production host.",
          "Give the runner user only the filesystem and Docker access the deployment requires.",
          "Serialize production deployments so two releases cannot modify the same stack concurrently.",
          "Fail on migration, build, container health or public HTTPS verification errors.",
          "Keep a recoverable database backup and a known previous commit for rollback decisions.",
        ],
      },
      {
        type: "p",
        text: "The result is intentionally conservative: a push to main is not automatically trusted. It is a request to verify one commit and deploy it only after every required service check succeeds.",
      },
    ],
  },
];

const publicationOrder = [
  "March 2026",
  "May 2026",
  "July 2026",
  "August 2026",
  "October 2026",
  "December 2026",
];
export const posts = [...postEntries].sort(
  (first, second) => publicationOrder.indexOf(first.published) - publicationOrder.indexOf(second.published),
);

/** Whole minutes to read, at roughly 200 words per minute. */
export const readingMinutes = (post) => {
  const words = post.content
    .map((b) => (b.type === "ul" ? b.items.join(" ") : b.text))
    .join(" ")
    .split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
};
