# Roadmap: from v1.0-core to v3.0

> Last update : 12 - 06 - 2026

This checklist turns the 26 findings of the architecture review ([interactive review page](architecture-interactive.html), issues **DTS-01 … DTS-26**) into GitHub issues and pull requests, grouped into releases. The second half lists enhancements for later versions.

- **Current release:** `v1.0-core` (28 May 2025). The runner's `pom.xml` still says `0.0.1-SNAPSHOT`.
- **Interactive view:** the [Roadmap & GitHub tab](architecture-interactive.html#roadmap) of the review page shows this same checklist, with each issue's live open/closed status and its links to the review findings. GitHub shows HTML files as source code, so open the page in a browser from a local clone.
- **Open GitHub issues already covered here:** #101, #102, #103, #104 and #105. Each one is linked from the item that closes it.

## How to use this checklist

- Every **Issue** line is one GitHub issue to raise, with a title ready to paste. The **PR** lines under it are the pull requests that close it, in the order to open them.
- Tick an issue when it is closed and a PR when it is merged.
- All 27 issues are raised on GitHub (#108–#134), each in its version's milestone; the version names in the table below link to those milestones. The enhancements in Part 2 are not raised yet.
- Suggested labels: `security`, `bug`, `enhancement`, `tech-debt`, `devops`, `observability`, `breaking-change`.
- Each finding has `TODO(DTS-xx)` markers in the code. A PR that fixes a finding removes its markers. To list the ones still open, run `grep -rn "TODO(DTS-" .`
- Versions follow semantic versioning. A change that breaks existing clients is marked **breaking**, and its release notes must explain how to migrate.

## Versions at a glance

| Version | Theme | Review issues | Breaking? |
|---|---|---|---|
| [**v1.1.0**](https://github.com/mrajkishor/Distributed-Task-Scheduler/milestone/1) | Secure and correct: the critical fixes | DTS-01, 02, 03, 09, 10, 11, 15, 16, CI part of 22 | Yes: `/tasks/**` needs a token |
| [**v1.2.0**](https://github.com/mrajkishor/Distributed-Task-Scheduler/milestone/2) | One reliable execution pipeline | DTS-04, 05, 06, 07, 12, 13, 14, 17, 24 | No |
| [**v1.3.0**](https://github.com/mrajkishor/Distributed-Task-Scheduler/milestone/3) | Operable: management API, containers, notifications | DTS-20, 22, 23, 25 | No |
| [**v2.0.0**](https://github.com/mrajkishor/Distributed-Task-Scheduler/milestone/4) | Real workloads: handlers, history, events, cron | DTS-08, 18, 19, 21 | Yes: `202 Accepted`, `type` required |
| v2.1.0 | Tenant controls | DTS-26 + new ideas | No |
| v2.2.0 | Developer experience | new ideas | No |
| v2.3.0 – v2.4.0 | AI/ML: detection, then prediction | from the AI/ML tab | No |
| v3.0.0 | AI-assisted scheduling, high availability | from the AI/ML tab + new ideas | Likely |

---

# Part 1 — Issues and PRs from the review

## v1.1.0 — Secure and correct

**Goal:** no one can mint an ADMIN token or read another tenant's data, and no retry is ever lost.
**Breaking:** every `/tasks/**` call needs a Bearer token. `express-cron-client` is updated in the same release.

Start with the first issue. It makes the tests and CI run, so every fix after it ships with a test.

- [ ] **Issue [#108](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/108):** `[v1.1] Run the test suite in Maven and CI (DTS-10, DTS-22)` · `tech-debt` `devops`
  - [ ] PR: `git mv runner/test runner/src/test` and fix the tests that fail
  - [ ] PR: add Testcontainers (Redis) for the integration tests
  - [ ] PR: add `.github/workflows/ci.yml`, which runs `mvn verify` on every PR and fails on test failures
- [ ] **Issue [#109](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/109):** `[v1.1] Real login: check the password; take the role and tenant from the user store (DTS-01)` · `security`
  - [ ] PR: user store with BCrypt password hashes, a role and a tenant per user (seed users through a dev profile)
  - [ ] PR: `/auth/login` authenticates through `AuthenticationManager` and returns 401 on failure. JWT claims come from the stored user; `role` and `tenantId` in the request body are ignored
  - Done when: a wrong password returns 401, and a role sent in the request body has no effect
- [ ] **Issue [#110](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/110):** `[v1.1] Move secrets out of the source code and config (DTS-09)` · `security`
  - [ ] PR: read `jwt.secret` from `JWT_SECRET`, and the database and basic-auth credentials from environment variables or profiles
  - [ ] PR: rotate the JWT key and the passwords; add secret scanning to CI
- [ ] **Issue [#111](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/111):** `[v1.1] JWT filter: return 401 on bad tokens and register it once (DTS-15)` · `security` `bug`
  - [ ] PR: catch `JwtException` and return 401; inject `JWTUtil` and the user service instead of using `new`; turn off the filter's second (servlet) registration
  - Done when: an expired or tampered token returns 401, not 500
- [ ] **Issue [#112](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/112):** `[v1.1] Require auth on /tasks/** and take the tenant from the token (DTS-02)` · `security` `breaking-change`
  - [ ] PR: `/tasks/**` requires authentication. A `TenantContext` reads the tenant from the JWT claim; a header or body tenant that differs is rejected
  - [ ] PR: `express-cron-client` logs in with real credentials and sends the Bearer token on every call
  - Done when: a request without a token gets 401, and a token for tenant A cannot read or create tasks for tenant B
- [ ] **Issue [#113](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/113):** `[v1.1] Retries are lost because the poller never releases its lock (DTS-03)` · `bug` — closes **#104**
  - [ ] PR: `acquireLock` returns an owner token; `releaseLock(taskId, token)` is a Lua compare-and-delete, called in `finally`
  - [ ] PR: claim due tasks atomically (Lua: `ZRANGEBYSCORE … LIMIT` + `ZREM`); if the lock is busy, put the task back in the ZSET instead of dropping it
  - Done when: a task that fails twice and then succeeds ends COMPLETED, and a task with `maxRetries: 3` that always fails reaches the DLQ
- [ ] **Issue [#114](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/114):** `[v1.1] Make idempotency atomic: reserve the key with SET NX (DTS-16)` · `bug`
  - [ ] PR: reserve the key as `PENDING:{taskId}` before creating the task. A concurrent duplicate gets the same task id back (or 409 while the first is still pending)
  - Done when: parallel identical POSTs create exactly one task
- [ ] **Issue [#115](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/115):** `[v1.1] Poll every tenant, not three hard-coded ones (DTS-11)` · `bug`
  - [ ] PR: `SADD scheduler:tenants` when a task is created; the poller reads `SMEMBERS scheduler:tenants`; add a metric for the number of active tenants
- [ ] **Release v1.1.0**
  - [ ] Set the version to `1.1.0` in `runner/pom.xml`, `express-cron-client/package.json` and `webhook-mock-server/package.json`
  - [ ] Write release notes, including the breaking auth change and how clients get a token
  - [ ] Tag `v1.1.0` and publish the GitHub release

## v1.2.0 — One reliable execution pipeline

**Goal:** every task runs through one pipeline, dependencies are honoured, and several instances can run safely side by side.

- [ ] **Issue [#116](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/116):** `[v1.2] One execution pipeline for queued and DAG tasks (DTS-06)` · `tech-debt` `bug` — closes **#105**
  - [ ] PR: save the RUNNING status when a task starts; `TaskRunner` delegates to `RetryHandler.handle()`; delete the duplicated retry and DLQ code
  - Done when: DAG tasks show up in `task_execution_duration_sec`
- [ ] **Issue [#117](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/117):** `[v1.2] Use the worker pool; stop running tasks on the HTTP thread (DTS-17)` · `enhancement`
  - [ ] PR: save first, then `ZADD` with score = now for immediate tasks. The response stays `201` with status `PENDING`; `202` comes in v2.0
  - [ ] PR: the poller only claims tasks and submits them to `threadPoolTaskExecutor`, with backpressure when the pool is full; add a pool-saturation metric
- [ ] **Issue [#118](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/118):** `[v1.2] Enforce dependencies for every task (DTS-04)` · `bug` `enhancement`
  - [ ] PR: add `dependsOn` to `TaskRequest` and a `WAITING` status; store a pending-parents count and a `task:dependents` reverse index
  - [ ] PR: when a task COMPLETES, release its children whose parents are all done; when a task goes to the DLQ, mark its children `BLOCKED`
  - [ ] PR: `POST /dags` submits a whole graph in one call
  - [ ] PR: `express-cron-client` sends `dependsOn` when it creates tasks
  - Done when: a child never starts before its parents complete, whether the tasks run immediately, on a delay or in a DAG
- [ ] **Issue [#119](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/119):** `[v1.2] DAG executor: keep topological order when sorting by priority (DTS-05)` · `bug`
  - [ ] PR: Kahn's algorithm with a priority queue that holds only ready tasks; keep looping until nothing else can run
  - Done when: a test with a high-priority child and a low-priority parent passes, and an A → B → C chain completes in one call
- [ ] **Issue [#120](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/120):** `[v1.2] Shutdown releases only this instance's locks (DTS-07)` · `bug`
  - [ ] PR: lock values are `instanceId:uuid`; track the locks this instance holds; on shutdown, stop polling, wait for running work (`awaitTermination`), then release only this instance's locks
- [ ] **Issue [#121](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/121):** `[v1.2] Remove Redis KEYS from hot paths (DTS-13)` · `tech-debt`
  - [ ] PR: keep index sets per tenant for tasks and dependencies; replace `KEYS` in the repository, metrics and shutdown code (use `SCAN` anywhere a pattern is unavoidable)
  - [ ] PR: load test with 100,000 tasks and record the results
- [ ] **Issue [#122](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/122):** `[v1.2] Fix the health check and queue metrics (DTS-14)` · `observability` `bug`
  - [ ] PR: the health check reads `delayed_tasks:{tenant}`; add gauges for queue depth, DLQ size and the age of the oldest due task; update the Grafana panels
- [ ] **Issue [#123](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/123):** `[v1.2] Carry correlation ids from request to execution (DTS-24)` · `observability`
  - [ ] PR: read and echo `X-Correlation-ID`, store it on the task and restore it into the MDC when the task runs; replace `System.out.println` with SLF4J
- [ ] **Issue [#124](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/124):** `[v1.2] Verify horizontal scaling with several instances` · `enhancement` — closes **#101**
  - [ ] PR: a compose profile with 2–3 runner instances, plus a test that submits 100 tasks and checks that none runs twice; add a `worker_id` label to the execution metric
- [ ] **Issue [#125](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/125):** `[v1.2] Fix Swagger and dependency versions for Spring Boot 3 (DTS-12)` · `tech-debt`
  - [ ] PR: switch to `springdoc-openapi-starter-webmvc-ui` 2.x, remove the pinned validator and jakarta versions and the duplicate starters; check that `/swagger-ui.html` loads
- [ ] **Release v1.2.0:** bump the versions, write release notes, tag `v1.2.0`

## v1.3.0 — Operable

**Goal:** operators can see and fix tasks without opening Redis, and the whole stack runs from containers.

- [ ] **Issue [#126](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/126):** `[v1.3] API to list, cancel and replay tasks and to manage the DLQ (DTS-20)` · `enhancement`
  - [ ] PR: `GET /tasks?status=&page=`, built on the DTS-13 index sets
  - [ ] PR: `DELETE /tasks/{id}` sets status `CANCELLED` and removes the task from the queue
  - [ ] PR: `GET /dlq`, `POST /dlq/{id}/replay` and `DELETE /dlq/{id}`, all scoped to the caller's tenant; add them to `openapi.yaml`
- [ ] **Issue [#127](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/127):** `[v1.3] Dockerfile, Kubernetes manifests and image publishing (DTS-22)` · `devops`
  - [ ] PR: a multi-stage, non-root `runner/Dockerfile`; add the runner and both Node services to compose, with health checks
  - [ ] PR: `k8s/` manifests (Deployment, Service, ConfigMap, Secret) and an HPA
  - [ ] PR: CI builds the image and pushes it on every tag
- [ ] **Issue [#128](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/128):** `[v1.3] Reliable, signed webhooks and real email (DTS-23)` · `enhancement`
  - [ ] PR: build the client with `RestTemplateBuilder` (2 s connect / 5 s read timeouts); deliver asynchronously with a retry queue
  - [ ] PR: sign payloads with HMAC-SHA256 in `X-Signature`; `webhook-mock-server` verifies the signature
  - [ ] PR: an email adapter (SMTP or a provider)
- [ ] **Issue [#129](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/129):** `[v1.3] Remove dead code and leftovers (DTS-25)` · `tech-debt`
  - [ ] PR: delete `RedisTaskStore` and the root Gradle files; wire up `DAGValidationService` or delete it; fill in `docs/README.md`
- [ ] **Release v1.3.0:** bump the versions, write release notes, tag `v1.3.0`

## v2.0.0 — Real workloads

**Goal:** tasks do real work, every state change is recorded, and recurring jobs exist.
**Breaking:** `POST /tasks` returns `202 Accepted` and requires a `type`. Publish a migration guide.

- [ ] **Issue [#130](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/130):** `[v2.0] Pluggable task handlers chosen by task type (DTS-08)` · `enhancement` `breaking-change`
  - [ ] PR: add `type` to `TaskRequest` and `Task`; add a `TaskHandler` interface and a registry of handler beans
  - [ ] PR: an `HttpTaskHandler` with timeouts as the first handler; enforce a per-task `timeoutSeconds`
  - [ ] PR: `POST /tasks` returns `202 Accepted`; update both Node clients
- [ ] **Issue [#131](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/131):** `[v2.0] Persist task history to PostgreSQL (DTS-18)` · `enhancement` — closes **#102**
  - [ ] PR: datasource settings from environment variables that match compose; Flyway migrations; a `task_history` row on every state change
- [ ] **Issue [#132](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/132):** `[v2.0] Publish task lifecycle events to Kafka (DTS-18)` · `enhancement` — closes **#103**
  - [ ] PR: producer for `TASK_CREATED`, `TASK_STARTED`, `TASK_COMPLETED`, `TASK_FAILED` and `TASK_DLQ` (or exclude the Kafka auto-configuration until this lands)
- [ ] **Issue [#133](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/133):** `[v2.0] Recurring jobs (cron) and per-task retry policy (DTS-21)` · `enhancement`
  - [ ] PR: `POST /jobs` with a cron expression; after each run, schedule the next one; add a misfire policy (skip or catch up)
  - [ ] PR: apply `RetryPolicy` per task: base delay, multiplier, cap, full jitter and max attempts
- [ ] **Issue [#134](https://github.com/mrajkishor/Distributed-Task-Scheduler/issues/134):** `[v2.0] Make priority affect run order (DTS-19)` · `enhancement`
  - [ ] PR: priority bands polled highest first, with aging so low-priority tasks don't starve; add a starvation test
- [ ] **Release v2.0.0:** migration guide from 1.x, bump the versions, tag `v2.0.0`

---

# Part 2 — Enhancements by version

These come after the review issues are closed. Items marked **(new)** are proposals of mine; they were not findings in the code review. The AI/ML items come from the AI/ML tab of the review page, and each lists the fixes it depends on.

## v2.1.0 — Tenant controls

- [ ] Per-tenant rate limits: a token bucket in Redis + Lua, checked at submit and at claim (DTS-26)
- [ ] Pause and resume, for the whole scheduler or per tenant, with an admin endpoint (DTS-26)
- [ ] Labels on tasks, with filtering in `GET /tasks` (DTS-26)
- [ ] Spring profiles for dev, stage and prod (DTS-26)
- [ ] **(new)** Per-tenant quotas and usage metering, for billing B2B customers
- [ ] **(new)** Audit log of admin actions (replay, cancel, pause, DAG runs)

## v2.2.0 — Developer experience

- [ ] **(new)** Web console: task list, DAG view, and the DLQ with replay
- [ ] **(new)** CLI: `dts submit`, `dts status`, `dts replay`
- [ ] **(new)** Java and Node client SDKs generated from `openapi.yaml`
- [ ] **(new)** Helm chart (builds on the v1.3 manifests)
- [ ] OpenTelemetry tracing across the API, the queue and the handlers (completes DTS-24)

## v2.3.0 — AI/ML: detect and triage

Needs the Postgres history and Kafka events from v2.0, plus the correct metrics from v1.2.

- [ ] Anomaly detection on the queue and failure metrics (needs DTS-14)
- [ ] LLM-assisted DLQ triage: a suggested cause and fix for each DLQ entry, applied only after a person approves it (needs DTS-20, DTS-24)

## v2.4.0 — AI/ML: predict

- [ ] Failure prediction and pre-emptive routing (needs DTS-18, DTS-08)
- [ ] Adaptive retry policy learned from history (needs DTS-03, DTS-21, DTS-18)
- [ ] Duration and ETA prediction, with SLA alerts (needs DTS-04, DTS-18)

## v3.0.0 — AI-assisted scheduling and high availability

- [ ] Smart prioritisation and fair-share scheduling between tenants (needs DTS-19, DTS-26)
- [ ] Predictive autoscaling of workers (needs DTS-22, DTS-07, DTS-14)
- [ ] Natural-language workflow authoring, which turns a description into a DAG for review (needs DTS-04, DTS-08, DTS-21)
- [ ] Natural-language ops queries, such as "why is tenant X slow?" (needs DTS-18, DTS-01)
- [ ] **(new)** High availability: Redis Sentinel or Cluster, and deployment across several zones
- [ ] **(new)** An optional Kafka-backed queue for high throughput

---

## Coverage: where each finding lands

| Finding | Version | Finding | Version | Finding | Version |
|---|---|---|---|---|---|
| DTS-01 | v1.1 | DTS-10 | v1.1 | DTS-19 | v2.0 |
| DTS-02 | v1.1 | DTS-11 | v1.1 | DTS-20 | v1.3 |
| DTS-03 | v1.1 (#104) | DTS-12 | v1.2 | DTS-21 | v2.0 |
| DTS-04 | v1.2 | DTS-13 | v1.2 | DTS-22 | v1.1 (CI) + v1.3 |
| DTS-05 | v1.2 | DTS-14 | v1.2 | DTS-23 | v1.3 |
| DTS-06 | v1.2 (#105) | DTS-15 | v1.1 | DTS-24 | v1.2 |
| DTS-07 | v1.2 | DTS-16 | v1.1 | DTS-25 | v1.3 |
| DTS-08 | v2.0 | DTS-17 | v1.2 | DTS-26 | v2.1 |
| DTS-09 | v1.1 | DTS-18 | v2.0 (#102, #103) | | |
