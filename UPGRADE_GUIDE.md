# ShadowBase — PostgreSQL Lab Upgrade

This extension preserves the original `/api/demo/migrate` fixed migration demo and uses a separate local schema, `shadowbase_lab`, for the new lab. It adds no dependencies and requires no change to your existing database connection configuration.

## What works

- Dashboard statistics from real database audit records.
- Schema explorer: column types, nullable flags, sizes, defaults and sample records.
- Guarded nullable-column additions (three presets plus a custom column/type form), optional prepared-parameter backfill, and transactional validation.
- Persistent audit history for successes, aborted operations, reversals and read tests. Schema revision increases after successful schema changes, including rollback.
- Baseline column and record comparison using PostgreSQL EXCEPT ALL in both directions.
- Latest-active-addition rollback; drops the added shadow column with RESTRICT, discarding its values. No arbitrary database objects are edited.
- Eight bounded source reads on another JDBC connection while a temporary shadow column is added inside an open transaction and subsequently removed.
- Original SQL editor remains a non-executing preview and retains its separate fixed demo.
- Original backend health telemetry.

The lab seeds six sample orders on first use. Its two tables and log persist in the local database. Only the dedicated shadow table is changed by the migration actions. The source table is used as a read baseline after it is seeded.

## Running locally on Windows

Use the existing local PostgreSQL database; the prior setup used port 55432 and database shadowbase. Do not create a new database if the previous one works. Start two terminals from the Git repository:

1. Backend: `cd backend`. Set the real password in that terminal without displaying or committing it:
   ```powershell
   $env:SHADOWBASE_DB_PASSWORD = ([System.Net.NetworkCredential]::new("", (Read-Host "Enter database password" -AsSecureString))).Password
   mvn spring-boot:run
   ```
2. Frontend: `cd frontend`, then `npm.cmd ci` and `npm.cmd run dev`. Visit http://localhost:5173/. Keep both terminals running.
3. Confirm `GET http://localhost:8080/api/lab/state` responds; the lab initializes on first access. If the backend reports a permission error, the configured PostgreSQL development user needs permission to create a schema in its dedicated local database. Do not use a production database.

## Acceptance checklist

1. Open Overview. It shows the actual row counts, initial revision, connected database and audit counters.
2. Open Migration lab; apply Add settlement currency. Six sample records are backfilled with USD; original source does not acquire the currency column.
3. Apply Add order status or Add priority level. In Schema explorer, switch between source and shadow and verify the additional columns only appear on the shadow.
4. Run Validation. Expect matching source and shadow row counts, no mismatches, and all five checks passing.
5. Run Concurrent read test. On the local demo, expect eight source read attempts; the UI displays actual number passed and measured timings. The temporary column is removed.
6. Open Rollback. Reverse only the latest eligible column addition. Verify it disappears from the shadow and the original data remains. The schema revision increments rather than reusing a prior number.
7. Open Migration history and refresh. Confirm the audit survives restarts. The list displays the most recent 100 entries, and summary counters cover all entries.
8. Open SQL workbench and run the original fixed demo, if desired. It uses the old shadowbase_demo schema and does not run SQL editor text.

## Verification and scope

The frontend was built successfully using Vite 5.4.21. The new Java controller was compiled with Java 21 and tested directly with Spring JDBC 6.1.6 and PostgreSQL 16.4 in a disposable local test database: six rows backfilled, source column preserved, duplicate and invalid input rejected, unsafe rollback order rejected, 8/8 concurrent source reads, successful rollback, deliberate row mismatch detected, and history persisted across controller recreation. The full Spring Boot Maven build was not completed in the testing environment because dependency download hit a TLS certificate error. Run the complete application on your own machine before merging.

This is a local proof of concept, not a production-hardened or authenticated service. It does not implement live traffic replay, CDC/Kafka, automatic external database cloning, Testcontainers orchestration, arbitrary SQL execution, switching application traffic, or a destructive contract phase. The source read probe does not establish availability of a high-traffic production system. Keep the lab on localhost and never direct the development application at production credentials or data.
